import {spawn,spawnSync} from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import http,{ request } from 'node:http'
import { createServer, generate } from '../server.mjs'
import { example, examples } from '../web/example.mjs'
import { model,revision,format } from '../web/core.mjs'

async function start(t,adapter,timeout) {
  const server=createServer(adapter,timeout)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const {address,port}=server.address()
  assert.equal(address,'127.0.0.1')
  const origin='http://127.0.0.1:'+port
  const headers={origin,'content-type':'application/json','x-shadow-edit':'1'}
  const send=(path,method='GET',extra={},body='')=>new Promise((resolve,reject)=>{
    const req=request({hostname:address,port,path,method,headers:{...headers,...extra}},res=>{
      let text=''
      res.setEncoding('utf8').on('data',piece=>{text+=piece}).on('end',()=>resolve({status:res.statusCode,text,headers:res.headers}))
    })
    req.on('error',reject)
    req.end(body)
  })
  return send
}
const sample=JSON.stringify({inputs:example,index:1})

test('serve only allowlisted assets and same-origin bounded requests, never echo drafts in failures',async t=>{
  let calls=0
  const send=await start(t,async(prompt,ids)=>{
    assert.equal(JSON.parse(prompt).comment,'')
    assert.deepEqual(ids,['S1'])
    calls++
    return examples[1]
  })
  const root=await send('/')
  assert.equal(root.status,200)
  assert.match(root.headers['content-security-policy'],/connect-src 'self'/)
  for(const page of [root,await send('/study')]) {
    assert.match(page.headers['content-security-policy'],/img-src data:;/)
    assert.match(page.text,/<link rel="icon" href="data:image\/svg\+xml,/)
  }
  assert.equal(root.headers['cache-control'],'no-store')
  for(const path of ['/../docs/GUIDE.md','/%2e%2e/server.mjs','//index.html','/app.mjs?query','/.git/config','/suggest'])
    assert.equal((await send(path)).status,404)
  for(const extra of [{host:'example.com'},{origin:'null'},{origin:'http://localhost:4187'},
    {'sec-fetch-site':'cross-site'},{'content-type':'text/plain'},{'x-shadow-edit':'0'}]) {
    assert.equal((await send('/suggest','POST',extra,sample)).status,403)
  }
  for(const body of [sample.slice(0,-1)+',"index":0}',sample.replace('true','false'),'x'.repeat(32769),sample.replace('"index":1','"index":3')]) {
    const r=await send('/suggest','POST',{},body)
    assert.ok([400,413].includes(r.status))
    assert.match(JSON.parse(r.text).requestId,/^[a-f0-9-]{36}$/)
    assert.ok(!r.text.includes(example.original))
  }
  for(const evidence of ['missing','conflict']) {
    const body=JSON.stringify({inputs:{...example,evidence},index:0})
    assert.equal((await send('/suggest','POST',{},body)).status,400)
  }
  assert.equal(calls,0)
  assert.equal((await send('/suggest','POST',{},sample)).status,200)
  assert.equal((await send('/suggest','POST',{'content-type':'application/json; charset=UTF-8'},sample)).status,200)
  assert.equal(calls,2)
})
test('model diagnostics distinguish failures without disclosing the response',async t=>{
  let problem='digest-mismatch'
  const transport=async url=>url.endsWith('tags')?
    Response.json({models:[{name:model,digest:problem==='digest-mismatch'?'wrong':revision}]}):
    Response.json({model,done:true,done_reason:problem==='truncated'?'length':'stop',
      message:{role:'assistant',content:'private synthetic draft'}})
  const send=await start(t,(prompt,ids,signal)=>generate(prompt,ids,signal,transport))
  for(problem of ['digest-mismatch','truncated','invalid-output']) {
    const {status,text}=await send('/suggest','POST',{},sample)
    assert.equal(status,503)
    const body=JSON.parse(text)
    assert.ok(body.requestId)
    assert.deepEqual(body,{error:problem,requestId:body.requestId})
  }
})

test('timeout, bounded concurrency, invalid output and recovery',async t=>{
  let i=0
  const send=await start(t,async(prompt,ids,signal)=>{
    i++
    if(i<=2) await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('timeout'))))
    if(i===3) return {text:'bad',refs:['S9']}
    return examples[1]
  },150)
  const call=async()=> (await send('/suggest','POST',{},sample)).status
  assert.deepEqual((await Promise.all([call(),call(),call()])).sort(),[429,504,504])
  assert.equal(await call(),503)
  assert.equal(await call(),200)
})
test('real adapter socket handles chunking, non-200 status and cancellation without following redirects',async t=>{
  const paths=[]
  let status=200
  const fake=http.createServer((req,res)=>{
    paths.push(req.url)
    req.resume()
    if(req.url==='/api/tags') return res.end(JSON.stringify({models:[{name:model,digest:revision}]}))
    if(status===0) return
    if(status!==200) {
      res.writeHead(status,{Location:'/unexpected'})
      return res.end()
    }
    const answer=JSON.stringify({model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(examples[1])}})
    res.write(answer.slice(0,24))
    res.end(answer.slice(24))
  })
  fake.listen(0,'127.0.0.1')
  await once(fake,'listening')
  t.after(()=>{fake.close();fake.closeAllConnections()})
  const original=http.request
  t.mock.method(http,'request',(url,options,receive)=>{
    const local=new URL(url)
    assert.equal(local.origin,'http://127.0.0.1:11434')
    local.port=String(fake.address().port)
    return original(local,options,receive)
  })
  const run=()=>generate('synthetic',['S1'],AbortSignal.timeout(status===0?120:3000))
  assert.deepEqual(await run(),examples[1])
  assert.deepEqual(paths,['/api/tags','/api/chat','/api/tags'])
  for(status of [302,500]) await assert.rejects(run(),/unavailable/)
  assert.equal(paths.includes('/unexpected'),false)
  status=0
  await assert.rejects(run(),{name:'AbortError'})
  status=200
  assert.deepEqual(await run(),examples[1])
})
test('adapter pins model before and after, refuses redirects and invalid JSON, sends only to loopback',async()=>{
  const urls=[]
  const answer={model,done:true,done_reason:'stop',message:{role:'assistant',content:JSON.stringify(examples[1])}}
  const transport=async(url,options)=>{
    urls.push(url)
    assert.equal(options.redirect,'error')
    if(url.endsWith('tags')) return Response.json({models:[{name:model,digest:revision}]})
    const request=JSON.parse(options.body)
    assert.deepEqual(request.format,format)
    assert.equal(request.model,model)
    assert.equal(request.keep_alive,0)
    assert.equal(request.messages[1].content,'synthetic')
    return Response.json(answer)
  }
  const testCall=fn=>generate('synthetic',['S1'],AbortSignal.timeout(1000),fn)
  assert.deepEqual(await testCall(transport),examples[1])
  assert.deepEqual(urls,['tags','chat','tags'].map(s=>'http://127.0.0.1:11434/api/'+s))
  answer.message.thinking='unexpected output'
  await assert.rejects(testCall(transport),/invalid-output/)
  delete answer.message.thinking
  answer.done_reason='length'
  await assert.rejects(testCall(transport),/truncated/)
  answer.done_reason='stop'
  let count=0
  await assert.rejects(testCall(async()=>{count++;return Response.json({models:[{name:model,digest:'changed'}]})}))
  assert.equal(count,1)
  for(const content of ['{}','{"text":"x","text":"x","refs":[]}',JSON.stringify({text:'x',refs:['S7']}),'x'.repeat(131073)]) {
    answer.message.content=content
    await assert.rejects(testCall(transport))
  }
})

test('launcher rejects invalid and occupied ports without exposing filesystem details',async t=>{
  const server=createServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  for(const port of ['80','65536','bad',String(server.address().port)]) {
    const r=spawnSync(process.execPath,['server.mjs','--port',port],{encoding:'utf8',timeout:4500})
    assert.equal(r.status,1)
    assert.equal(r.stdout,'')
    const {error,requestId}=JSON.parse(r.stderr)
    assert.match(error,/--port/)
    assert.ok(requestId)
    assert.ok(!r.stderr.includes(process.cwd()))
  }
})

test('the launcher prints a usable loopback address for an automatically assigned port',{timeout:10000},async t=>{
  const child=spawn(process.execPath,['server.mjs','--port','0'],{stdio:['ignore','pipe','pipe']})
  t.after(()=>{ child.kill() })
  const [line]=await Promise.race([once(child.stdout,'data'),once(child.stderr,'data')])
  const match=/^Shadow Edit  (http:\/\/127\.0\.0\.1:[1-9]\d+\/)\n$/.exec(line.toString())
  assert.ok(match)
  const response=await fetch(match[1],{redirect:'error',signal:AbortSignal.timeout(4000)})
  assert.equal(response.status,200)
  assert.match(await response.text(),/<title>Shadow Edit<\/title>/)
})
