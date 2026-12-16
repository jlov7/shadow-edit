import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,mkdtemp,rm} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {hash} from '../web/core.mjs'
import {createServer} from '../server.mjs'

const require=createRequire(import.meta.url)
const engine=process.env.BROWSER || 'chromium'
const browser=await require(process.env.PLAYWRIGHT_MODULE || 'playwright')[engine].launch()
const out=process.env.CAPTURES
if(out) await mkdir(out,{recursive:true})
await mkdir('.scratch',{recursive:true})
const root=await mkdtemp('.scratch/study-')
const server=createServer(async()=>{ throw new Error('Unexpected model call') })
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const dir=root+'/tasks', blinded=root+'/blind'
function cli(args,status=0) {
  const run=spawnSync(process.execPath,args,{encoding:'utf8'})
  assert.equal(run.status,status,run.stderr || args.join(' '))
  return JSON.parse(status?run.stderr:run.stdout)
}

async function visit(width,height,run) {
  const touch=width<1000
  const ctx=await browser.newContext({viewport:{width,height},isMobile:touch && engine!=='firefox',hasTouch:touch,reducedMotion:'reduce',acceptDownloads:true})
  const blocked=[],errors=[]
  ctx.on('request',req=>{
    if(req.method()!=='GET' || ![origin,'blob:'+origin].some(base=>req.url().startsWith(base+'/'))) blocked.push(req.url())
  })
  await ctx.route('**/*',route=>{
    if(!route.request().url().startsWith(origin+'/')) { blocked.push(route.request().url()); return route.abort() }
    return route.continue()
  })
  const page=await ctx.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{ if(msg.type()==='error') errors.push(msg.text()) })
  page.setDefaultTimeout(6000)
  const at=s=>page.locator(s)
  const act=async(s,key='Enter')=>{
    await at(s).waitFor({state:'visible'})
    if(touch) return at(s).tap()
    await at(s).focus()
    await page.keyboard.press(key)
  }
  const state=async name=>{
    const info=await page.evaluate(()=>({
      width:document.documentElement.scrollWidth-innerWidth,
      small:[...document.querySelectorAll('a,button,input,select,textarea,summary')].filter(n=>{
        const r=n.getBoundingClientRect()
        return r.width && r.height && (r.width<44 || r.height<44)
      }).map(n=>n.id || n.tagName),
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
    }))
    assert.ok(info.width<=0,name+' overflow '+info.width)
    assert.ok(info.reduced)
    assert.deepEqual(info.small,[],name)
    if(out) {
      if(['error','grading'].includes(name)) await page.screenshot({path:out+'/'+width+'-'+name+'-viewport.png',scale:'css'})
      await page.evaluate(()=>window.scrollTo(0,0))
      await page.screenshot({path:out+'/'+width+'-'+name+'.png',fullPage:true,scale:'css'})
    }
  }
  const exportFile=async path=>{
    const download=page.waitForEvent('download')
    await act('#download')
    await (await download).saveAs(path)
    return JSON.parse(await readFile(path,'utf8'))
  }
  try {
    await run({at,act,page,state,exportFile})
    assert.deepEqual(errors,[])
    assert.deepEqual(blocked,[])
  } finally { await ctx.close() }
}

async function author({at,act,page,state,exportFile}) {
  await page.goto(origin)
  await at('#trial[aria-pressed=true]').waitFor()
  assert.equal(await at('header a').getAttribute('href'),'/study')
  assert.equal(await at('#toggle').isVisible(),false)
  await state('home')
  await act('#new')
  await at('#draft').fill('The pool opens at dawn.')
  await at('#comment').fill('Check the new opening hours.')
  await at('[name=locator]').fill('Notice 4')
  await at('[name=excerpt]').fill('Doors open daily at 8 am.')
  await at('#evidence').selectOption('available')
  await act('#direct')
  await at('#review').waitFor()
  await state('source')
  assert.equal(await at('[value=with]').isVisible(),false)
  assert.equal(await at('#branches').isVisible(),false)
  assert.match(await at('#words').innerText(),/opening hours/)
  await act('[value=repair]','Space')
  await at('#repair').fill('The pool opens at 8 am.')
  await act('#consulted input','Space')
  await at('#reason').fill('The schedule gives an exact time.')
  await act('#save')
  const path=root+'/author.json'
  const result=await exportFile(path)
  await act('#confirmSaved')
  const [review]=cli(['replay.mjs',path]).reviews
  assert.equal(review.mode,'source')
  assert.deepEqual(review.proposals,[])
  assert.deepEqual(review.decision,result.decision)
  await act('#new')
  await at('#file').setInputFiles(path)
  await at('#saved').waitFor()
  await act('#undo')
  await act('#editInputs')
  assert.equal(await at('#draft').inputValue(),result.inputs.original)
}

async function practice({page,act,at,state}) {
  await page.goto(origin+'/study')
  await at('#file').setInputFiles(dir+'/private-key.json')
  await at('#error').waitFor()
  await state('rejected')
  await act('#practice')
  await at('#begin').waitFor()
  await state('ready')
  await act('#begin')
  await act('#save')
  await at('#problem').waitFor()
  assert.match(await at('#problem').innerText(),/Enter wording/)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'sentence')
  await state('error')
  await act('#hold')
  await act('#begin')
  await state('paired')
  const cite=at('#suggestions section button:nth-of-type(2)').first()
  await cite.click()
  await act('#returnSuggestion')
  assert.ok(await cite.evaluate(el=>el===document.activeElement))
  await act('#suggestions section:first-of-type button:first-child')
  await act('#save')
  assert.match(await at('#problem').innerText(),/source/)
  await act('#refs input','Space')
  assert.equal(await at('#problem').textContent(),'')
  await act('#save')
  await act('#begin')
  await page.evaluate(()=>{ document.documentElement.style.fontSize='200%' })
  await state('zoom')
  await act('#hold')
  await at('#done').waitFor()
  assert.match(await at('#finished').innerText(),/practice/i)
  assert.equal(await at('#feedback details').count(),3)
  await page.evaluate(()=>{ document.documentElement.style.fontSize='' })
  await state('feedback')
}

async function matched({at,page,act,state,exportFile},number) {
  await page.goto(origin+'/study')
  await at('#file').setInputFiles(root+'/four/tasks-'+number+'.json')
  const counts=[]
  for(let i=0;i<4;i++) {
    await act('#begin')
    await at('#work').waitFor()
    assert.match(await at('#notes').innerText(),/Full comment/)
    const n=await at('#suggestions section').count()
    counts.push(n)
    if(n===1) {
      assert.equal(await at('#suggestions section h3').innerText(),'Suggestion 1')
      assert.equal(await at('#notes mark').count(),0)
      assert.doesNotMatch(await at('#notes').innerText(),/received no comment/)
    }
    if(n===2) {
      assert.equal(await at('#notes mark').count(),1)
      await at('#repeatCheck').waitFor()
      assert.match(await at('#repeatCheck').innerText(),/comparison only/)
      assert.equal(await at('#notes .verbatim').count(),1)
      const withheld=await at('#suggestions section h3').allTextContents()
      const index=withheld.findIndex(label=>label.includes('Words withheld'))
      assert.ok(index>=0)
      assert.match(await at('#notes').innerText(),new RegExp('Suggestion '+(index+1)+' received no comment'))
      await state('matched')
      const start=await at('#suggestions > button').boundingBox()
      assert.ok(start.y+start.height<=page.viewportSize().height,'First choice below fold on example')
    }
    await act('#hold')
  }
  await at('#done').waitFor()
  assert.deepEqual(counts.sort(),[0,1,1,2])
  const submission=await exportFile(root+'/matched-'+number+'.json')
  assert.equal(submission.answers.length,4)
  await act('#confirmed')
}

async function unavailable({at,page,act,state}) {
  const {digest,...packet}=JSON.parse(await readFile(root+'/four/tasks-1.json','utf8'))
  const plain=packet.items.filter(i=>!i.roles)
  const rest=packet.items.filter(i=>i.roles)
  packet.items=[...plain,...rest]
  Object.assign(plain[0],{unavailable:true,proposals:[]})
  Object.assign(plain[1],{evidence:'missing',sources:[],comment:'',proposals:[]})
  packet.digest=await hash(packet)
  await page.goto(origin+'/study')
  await at('#file').setInputFiles({name:'missing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))})
  await at('#ready').waitFor({timeout:3000})
  await state('unavailable')
  assert.doesNotMatch(await at('#instructions').innerText(),/seconds|Save a sentence/)
  await act('#begin')
  await act('#begin')
  await at('#hold').waitFor()
  assert.ok(await at('#save').isHidden())
  assert.match(await at('#warning').innerText(),/Insufficient/)
  assert.match(await at('#records').innerText(),/No source material supplied/)
  await state('mandatory')
  await act('#hold')
  await at('#ready').waitFor()
}

async function varied({at,page,act,state}) {
  const {digest,...packet}=JSON.parse(await readFile(root+'/four/tasks-1.json','utf8'))
  const item=packet.items.find(x=>x.roles?.length===2)
  packet.items=[item,...packet.items.filter(x=>x!==item)]
  item.comment+=' Keep the date.'
  item.retained=' Keep the date.'
  item.sources.push({id:'S2',excerpt:'Another source.',date:'',locator:'Log'})
  item.repeat={text:'A different answer.',refs:['S2']}
  packet.digest=await hash(packet)
  await page.goto(origin+'/study')
  await at('#file').setInputFiles({name:'control.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))})
  await act('#begin')
  await at('#repeatCheck').waitFor()
  assert.equal(await at('#notes mark').textContent(),item.selection.text)
  assert.equal(await at('#suggestions > :first-child').getAttribute('id'),'repeatCheck')
  assert.match(await at('#repeatCheck').innerText(),/Inconclusive/)
  assert.match(await at('#repeatCheck').innerText(),/S1.*S2/)
  assert.ok(await at('#repeatCheck del').count())
  await act('#repeatCheck button')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'record-S2')
  await act('#returnSuggestion')
  assert.ok(await at('#repeatCheck button').evaluate(b=>document.activeElement===b))
  await at('#sentence').fill('bad'+String.fromCodePoint(0x202e))
  await act('#save')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'sentence')
  await state('varied')
}

async function deadline({page,at,act,state}) {
  await page.clock.install()
  await page.goto(origin+'/study')
  await act('#practice')
  await act('#begin')
  await at('#sentence').fill('Unfinished text')
  await page.clock.setSystemTime(new Date(Date.now()+150000))
  await page.clock.fastForward(1000)
  assert.equal(await at('#sentence').inputValue(),'Unfinished text')
  assert.ok(await at('#work').isVisible())
  await act('#hold')
  assert.ok(await at('#replace').isVisible())
  assert.match(await at('#remaining').innerText(),/timer keeps running/)
  await page.clock.fastForward(121000)
  assert.ok(await at('#replace').isHidden())
  await at('#ready').waitFor()
  assert.equal(await at('#brief').innerText(),'Draft 1 timed out.')
  assert.match(await at('#instructions').innerText(),/Next up, draft 2/)
  assert.equal(await at('#begin').innerText(),'Begin draft 2')
  await state('timeout')
  for(let i=0;i<2;i++) { await act('#begin'); await act('#hold') }
  await at('#done').waitFor()
  const [answer]=JSON.parse(await at('#json').inputValue()).answers
  assert.equal(answer.status,'timeout')
  assert.equal(answer.text,null)
  assert.ok(answer.elapsedMs>=120000)
}

async function submit({at,act,page,state,exportFile},number) {
  await page.goto(origin+'/study')
  await at('#file').setInputFiles(dir+'/tasks-'+number+'.json')
  for(let i=0;i<3;i++) {
    await act('#begin')
    await at('#work').waitFor()
    const n=await at('#suggestions section').count()
    assert.equal(await at('#grading').isVisible(),false)
    await state('review-'+n)
    if(n===2) {
      await act('#suggestions section:first-of-type .plain')
      assert.equal(await page.evaluate(()=>document.activeElement.id),'record-S1')
    }
    if(number===3 && i===1) { await act('#hold'); continue }
    await act('#suggestions > button')
    await at('#sentence').fill(await at('#records blockquote').innerText())
    await act('#refs input','Space')
    await act('#save')
  }
  await at('#done').waitFor()
  await state('complete')
  assert.equal(await at('#feedback').isVisible(),false)
  const path=root+'/answers-'+number+'.json'
  const {answers}=await exportFile(path)
  assert.equal(answers.length,3)
  assert.ok(answers.every(a=>a.elapsedMs>0 && a.visibleMs<=a.elapsedMs))
  assert.ok(answers.some(a=>a.changes>0))
}

async function score({at,act,page,state,exportFile},number,preview=false) {
  await page.goto(origin+'/study')
  await at('#file').setInputFiles(blinded+'/grade-'+number+'.json')
  await act('#begin')
  for(let i=0;i<9;i++) {
    await at('#position').filter({hasText:'Decision '+(i+1)+' of 9'}).waitFor()
    if(!i) {
      await act('#grade')
      await at('#missing').waitFor()
      await state('grading')
      if(preview) return
    }
    const held=await at('#answer').innerText()==='Claim held.'
    assert.equal(await at('#questions fieldset').count(),2)
    for(const key of held?['lost','falseStop']:['unsupported','lost']) {
      const value=held && key!=='unsupported'?'Yes':'No'
      await act('[name='+key+'][value='+value+']','Space')
      assert.equal(await at('#missing').textContent(),'')
    }
    await act('#grade')
  }
  await at('#done').waitFor()
  await at('#reviseGrade').waitFor()
  page.once('dialog',d=>d.accept())
  await act('#reviseGrade')
  assert.equal(await at('#json').inputValue(),'')
  await act('#previousGrade')
  assert.equal(await at('#questions input:checked').count(),2)
  await act('#grade')
  await act('#grade')
  await at('#done').waitFor()
  const {scores}=await exportFile(root+'/scores-'+number+'.json')
  assert.equal(scores.length,9)
}

try {
  const {privateKeyPin,assigned}=cli(['study.mjs','demo',dir])
  assert.equal(assigned,9)
  const four=cli(['study.mjs','demo4',root+'/four'])
  assert.equal(four.assigned,16)
  cli(['study.mjs','demo',dir],1)
  const widths=[[375,667],[390,844],[820,1180],[1440,900]]
  for(const [i,size] of widths.entries()) {
    await visit(...size,unavailable)
    await visit(...size,author)
    await visit(...size,practice)
    await visit(...size,api=>matched(api,i+1))
    process.stdout.write(JSON.stringify({engine,width:size[0],sourceOnly:true,practice:true,egress:0,modelRequests:0})+'\n')
  }
  const fourFiles=[1,2,3,4].map(n=>root+'/matched-'+n+'.json')
  const fourBlind=cli(['study.mjs','blind',four.privateKeyPin,root+'/four/private-key.json',root+'/four-grades',...fourFiles])
  assert.equal(fourBlind.readyToGrade,16)
  await visit(...widths[0],varied)
  await visit(...widths[0],deadline)
  for(const n of [1,2,3]) await visit(...widths[n===3?3:n-1],api=>submit(api,n))
  const files=[1,2,3].map(n=>root+'/answers-'+n+'.json')
  cli(['study.mjs','blind','bad',dir+'/private-key.json',blinded,...files],1)
  const {privateIndexPin,readyToGrade}=cli(['study.mjs','blind',privateKeyPin,dir+'/private-key.json',blinded,...files])
  assert.equal(readyToGrade,9)
  for(const size of widths.slice(0,2)) await visit(...size,api=>score(api,1,true))
  for(const n of [1,2]) await visit(...widths[n===1?2:3],api=>score(api,n))
  const report=['study.mjs','report',privateIndexPin,blinded+'/private-index.json',root+'/scores-1.json']
  cli([...report,root+'/scores-1.json'],1)
  const result=cli([...report,root+'/scores-2.json'])
  assert.equal(result.completeDrafts,3)
  assert.equal(result.attempts.length,9)
  assert.equal(result.decision,'HOLD')
  assert.equal(result.attempts.filter(a=>a.grade.falseStop).length,1)
  process.stdout.write(JSON.stringify({engine,scripted:true,attempts:result.attempts.length,decision:result.decision,disagreements:result.disagreements.length})+'\n')
} finally {
  server.close()
  await browser.close()
  await rm(root,{recursive:true})
}
