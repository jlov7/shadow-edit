import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { check, decode, parse, shape, prepare, task, model, revision, settings, format, proposal } from './web/core.mjs'

const routes = new Map([['/','index.html'],['/style.css','style.css'],['/app.mjs','app.mjs'],['/example.mjs','example.mjs'],['/core.mjs','core.mjs']])
routes.set('/study','study.html')
routes.set('/practice.json','../examples/practice.json')
for(const name of ['assets.mjs','study.css','study-ui.mjs','study-core.mjs']) routes.set('/'+name,name)
for(const name of ['trial','gallery','train','drift']) routes.set('/cases/'+name+'.json','../examples/cases/'+name+'.json')
const types = {json:'application/json',html:'text/html',css:'text/css',mjs:'text/javascript'}
const loopback = 'http://127.0.0.1:11434'
const maxBody = 32768

async function json(stream,limit) {
  const pieces=[]
  let total=0
  for await(const piece of stream) {
    total+=piece.length
    check(total<=limit)
    pieces.push(piece)
  }
  return parse(decode(Buffer.concat(pieces)))
}

// Use a fresh direct socket. Never inherit a proxy dispatcher or follow a redirect.
function direct(url,{method,headers,signal,body}) {
  return new Promise((resolve,reject)=>{
    const request=http.request(url,{method,headers,signal,agent:false},response=>{
      if(response.statusCode!==200) {
        response.destroy()
        reject(new Error('Local service unavailable.'))
      } else resolve({ok:true,body:response})
    })
    request.on('error',reject)
    request.end(body)
  })
}

class ModelFailure extends Error {}

export async function generate(prompt,ids,signal,transport=direct) {
  async function call(path,body) {
    const reply=await transport(loopback+path,{
      signal,redirect:'error',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    })
    check(reply.ok)
    return json(reply.body,131072)
  }
  async function pinned() {
    const tags=await call('/api/tags')
    const matches=tags.models.filter(m=>m.name===model)
    if(matches.length!==1 || matches[0].digest!==revision) throw new ModelFailure('digest-mismatch')
  }
  await pinned()
  const answer=await call('/api/chat',{
    model,format,options:settings,stream:false,think:false,keep_alive:0,
    messages:[{role:'system',content:task},{role:'user',content:prompt}]
  })
  if(answer?.done_reason==='length') throw new ModelFailure('truncated')
  if(answer?.model!==model || answer.done!==true || answer.done_reason!=='stop' ||
    answer.message?.role!=='assistant' || ![undefined,''].includes(answer.message.thinking)) throw new ModelFailure('invalid-output')
  await pinned()
  try { return proposal(parse(answer.message.content),ids) }
  catch { throw new ModelFailure('invalid-output') }
}

export function createServer(adapter=generate,timeout=90000) {
  let active=0
  const server=http.createServer({maxHeaderSize:8192,requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    const requestId=randomUUID()
    const address=server.address()
    if(!address) return res.destroy()
    const host='127.0.0.1:'+address.port
    const origin='http://'+host
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    function reply(status,value,type='application/json') {
      if(res.destroyed) return
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
      res.end(type==='application/json' && !Buffer.isBuffer(value)?JSON.stringify(value):value)
    }
    function fail(status,error) { reply(status,{error,requestId}) }
    const {headers,method,url}=req
    if(headers.host!==host || req.headersDistinct.host?.length!==1 ||
      (headers.origin!==undefined && headers.origin!==origin) ||
      ![undefined,'none','same-origin'].includes(headers['sec-fetch-site'])) return fail(403,'origin')
    if(method==='GET' && routes.has(url) && !headers['transfer-encoding'] && !Number(headers['content-length'])) {
      const path=routes.get(url)
      try { reply(200,await readFile(new URL('./web/'+path,import.meta.url)),types[path.split('.').at(-1)]) }
      catch { fail(500,'asset') }
      return
    }
    if(url!=='/suggest' || method!=='POST') return fail(404,'route')
    if(headers.origin!==origin || !/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers['content-type'] ?? '') ||
      headers['x-shadow-edit']!=='1') return fail(403,'origin')
    if(!headers['content-length'] || Number(headers['content-length'])>maxBody) return fail(413,'size')
    let prompt,ids
    try {
      const data=await json(req,maxBody)
      shape(data,['inputs','index'])
      check(data.index===0 || data.index===1)
      const prepared=await prepare(data.inputs)
      check(data.inputs.evidence==='available')
      prompt=prepared.prompts[data.index]
      ids=prepared.ids
    } catch { return fail(400,'input') }
    if(active>=2) return fail(429,'busy')
    active++
    const controller=new AbortController()
    res.once('close',()=>controller.abort())
    const timer=setTimeout(()=>controller.abort(),timeout)
    try {
      const result=await adapter(prompt,ids,controller.signal)
      controller.signal.throwIfAborted()
      reply(200,proposal(result,ids))
    } catch(error) {
      if(controller.signal.aborted) fail(504,'timeout')
      else fail(503,error instanceof ModelFailure?error.message:'unavailable')
    } finally { clearTimeout(timer); active-- }
  })
  return server
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const server=createServer()
  const args=process.argv.slice(2)
  const port=args.length?Number(args[1]):4187
  const stop=error=>{
    process.stderr.write(JSON.stringify({error,requestId:randomUUID()})+'\n')
    process.exitCode=1
  }
  if(args.length && (args.length!==2 || args[0]!=='--port' || !/^\d+$/.test(args[1]) || (args[1]!=='0' && port<1024) || port>65535)) {
    stop('Use node server.mjs [--port 0 or 1024-65535].')
  } else {
    server.once('error',e=>stop(e.code==='EADDRINUSE'?'Port in use. Try node server.mjs --port 0.':'Cannot start the local server.'))
    server.listen(port,'127.0.0.1',()=>process.stdout.write('Shadow Edit  http://127.0.0.1:'+server.address().port+'/\n'))
  }
}
