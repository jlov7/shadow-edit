import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {hash,parse,validate,decide,pair} from '../web/core.mjs'
import {freeze,issue,blind,report,adjudicate} from '../lib/study.mjs'
import {checkPacket,submission} from '../web/study-core.mjs'

const read=async name=>parse(await readFile('examples/cases/'+name+'.json','utf8'))
const reviews=await Promise.all(['trial','gallery','train'].map(read))
const design=parse(await readFile('examples/study.json','utf8'))
const pin=await freeze(design)
const setup=await issue(design,pin,reviews)
const results=async({packets})=>Promise.all(packets.map(packet=>submission(packet,packet.items.map(item=>({
  text:item.original,refs:['S1'],elapsedMs:4000,visibleMs:3000,changes:1,status:'edit'
})))))
test('source only has no proposed sentences and cannot accept one',async()=>{
  const base=await pair(reviews[0].inputs,'source',[])
  assert.equal(base.branches.length,0)
  const decision={choice:'keep',text:base.inputs.original,refs:['S1'],reason:'Checked.'}
  assert.deepEqual((await validate(await decide(base,decision))).decision.bindings,[])
  await assert.rejects(decide(base,{...decision,choice:'with'}))
})
test('balance by draft, reviewer and task position without leaking answer keys',async()=>{
  const seen=new Map()
  for(const p of setup.packets) {
    await checkPacket(p)
    assert.equal(new Set(p.items.map(i=>i.original)).size,3)
    assert.deepEqual(p.items.map(i=>i.proposals.length).sort(),[0,1,2])
    for(const item of p.items) {
      const r=reviews.find(r=>r.inputs.original===item.original)
      const json=JSON.stringify(item)
      if(item.proposals.length<2) assert.ok(!json.includes(r.inputs.comment))
      assert.ok(!json.includes(r.decision.reason))
      assert.ok(!json.includes(r.title))
      assert.ok(!json.includes('required'))
      if(item.proposals.length===1) assert.deepEqual(item.proposals,[r.branches[1].output])
      const row=seen.get(r.id)??[]
      row.push(item.proposals.length)
      seen.set(r.id,row)
    }
  }
  for(const row of seen.values()) assert.deepEqual(row.sort(),[0,1,2])
  for(const i of [0,1,2]) assert.deepEqual(setup.packets.map(p=>p.items[i].proposals.length).sort(),[0,1,2])
})
test('reject duplicate clusters, modified plan, substituted recordings and submissions',async()=>{
  const changed=structuredClone(design)
  changed.cases[0].required.push('different')
  await assert.rejects(issue(changed,pin,reviews))
  changed.cases[0].draft=changed.cases[1].draft
  await assert.rejects(freeze(changed))
  await assert.rejects(issue(design,pin,[...reviews,await read('bridge')]))
  const files=await results(setup)
  await assert.rejects(blind(setup.key,[...files,files[0]]))
  files[0].answers[0].elapsedMs=0
  await assert.rejects(blind(setup.key,files))
})
test('reject contradictory time, reviewer and request metadata before reporting',async()=>{
  const {grade,index,second}=await blind(setup.key,await results(setup))
  const scores=grade.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
  for(const bad of [{elapsedMs:-1},{visibleMs:4001},{changes:1.5},{elapsedMs:120000},{requestMs:[-1]}]) {
    const copy=structuredClone(index)
    Object.assign(copy.attempts[0],bad)
    await assert.rejects(report(copy,{sheet:await hash(grade),scores},{sheet:await hash(second),scores}))
  }
  const copy=structuredClone(index)
  copy.attempts[1].audit.position=copy.attempts[0].audit.position
  await assert.rejects(report(copy,{sheet:await hash(grade),scores},{sheet:await hash(second),scores}))
})
test('every comparison discloses its own exclusions, reviewer mix and repeat variation',async()=>{
  const plan=parse(await readFile('examples/study-four.json','utf8'))
  const gallery=reviews[1]
  const changed=await pair(gallery.inputs,'local',[...gallery.branches.slice(0,2).map(b=>b.output),{text:'Another reply.',refs:[]}])
  const variant=await decide(changed,{choice:'hold',text:null,refs:[],reason:'Repeated answer varied.'})
  const batch=await issue(plan,await freeze(plan),[reviews[0],variant,reviews[2],await read('bridge')])
  const files=await results(batch)
  const {grade,index,second}=await blind(batch.key,files.slice(1))
  const scores=grade.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
  const result=await report(index,{sheet:await hash(grade),scores},{sheet:await hash(second),scores})
  assert.equal(result.variedRepeatDrafts.length,1)
  assert.ok(result.limits.some(s=>s.includes('repeat varied')))
  assert.equal(result.timedPairs.source.excluded.length,2)
  assert.equal(result.timedPairs.source.draftIds.length,2)
  assert.equal(result.timedPairs.source.positionBalanced,true)
  assert.ok(result.limits.some(s=>s.includes('timedPairs')))
  assert.equal(result.agreement.lost.bothNo,12)
  assert.equal(result.agreement.lost.firstOnly,0)
  const all=await blind(batch.key,files)
  const a=all.grade.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
  const b=structuredClone(a)
  b[0].lost=true
  const disputed=await report(all.index,{sheet:await hash(all.grade),scores:a},{sheet:await hash(all.second),scores:b})
  assert.equal(disputed.agreement.lost.secondOnly,1)
  assert.equal(disputed.paired.source.excluded.length,1)
  assert.ok(disputed.limits.some(s=>s.startsWith('paired ')))
})
test('missing and unavailable attempts never look like instantaneous review',async()=>{
  const {key}=await issue(design,pin,[])
  const {grade,index,second}=await blind(key,[])
  const data=await report(index,{sheet:await hash(grade),scores:[]},{sheet:await hash(second),scores:[]})
  for(const row of Object.values(data.totals)) {
    assert.equal(row.eligibleElapsedMs,null)
    assert.equal(row.eligibleVisibleMs,null)
    assert.equal(row.eligibleChanges,null)
    assert.equal(row.timed,0)
  }
})
test('a missing generation still has a direct arm and two incomplete arms',async()=>{
  const partial=await issue(design,pin,reviews.slice(1))
  const items=partial.packets.flatMap(p=>p.items).filter(x=>x.original===reviews[0].inputs.original)
  assert.equal(items.filter(x=>x.unavailable).length,2)
  assert.equal(items.filter(x=>!x.unavailable).length,1)
})
test('blind grading cannot expose arms, timing or reasons and cannot silently drop disagreements',async()=>{
  const files=await results(setup)
  const {grade,index,second}=await blind(setup.key,files)
  assert.equal(grade.items.length,9)
  for(const key of ['elapsedMs','arm','proposals','reason','reviewer','packet','model'])
    assert.ok(!JSON.stringify(grade).includes('"'+key+'"'))
  const grades={sheet:await hash(grade),scores:grade.items.map(item=>({id:item.id,unsupported:false,lost:false,falseStop:false}))}
  const other=structuredClone(grades)
  await assert.rejects(report(index,grades,other))
  other.sheet=await hash(second)
  other.scores[0].unsupported=true
  const data=await report(index,grades,other)
  assert.equal(data.disagreements.length,1)
  assert.equal(data.completeDrafts,2)
  assert.equal(data.decision,'HOLD')
  const gap=await blind(setup.key,files.slice(1))
  assert.equal(gap.index.attempts.filter(x=>x.status==='missing').length,3)
  other.scores.pop()
  await assert.rejects(report(index,grades,other))
})
test('a disagreement gets a separate blinded sheet, preserving agreed answers and binding the edition',async()=>{
  const files=await results(setup)
  const {grade,index,second}=await blind(setup.key,files)
  const first={sheet:await hash(grade),scores:grade.items.map(({id})=>({id,unsupported:false,lost:true,falseStop:false}))}
  const other=structuredClone(first)
  other.sheet=await hash(second)
  other.scores[0].unsupported=true
  const sheet=await adjudicate(index,first,other)
  assert.equal(sheet.items.length,1)
  assert.equal(sheet.items[0].id,first.scores[0].id)
  const resolution={sheet:await hash(sheet),scores:[{...other.scores[0],lost:false}]}
  const result=await report(index,first,other,resolution)
  assert.equal(result.completeDrafts,3)
  assert.equal(result.resolved,1)
  assert.deepEqual(result.attempts.find(x=>x.gradeId===first.scores[0].id).grade,other.scores[0])
  first.scores[1].lost=false
  await assert.rejects(report(index,first,other,resolution))
  other.scores[1].falseStop=true
  await assert.rejects(report(index,first,other))
})
test('expired, unavailable and missing work stays visible and ungraded',async()=>{
  const partial=await issue(design,pin,[])
  const first=partial.packets[0]
  const file=await submission(first,first.items.map(i=>({
    status:i.unavailable?'unavailable':'timeout',text:null,refs:[],changes:0,elapsedMs:i.unavailable?0:120000,visibleMs:0
  })))
  const {grade,index,second}=await blind(partial.key,[file])
  const result=await report(index,{sheet:await hash(grade),scores:[]},{sheet:await hash(second),scores:[]})
  assert.equal(result.attempts.length,9)
  assert.equal(result.completeDrafts,0)
  assert.equal(result.totals.source.timeout,1)
  assert.equal(result.totals.source.missing,2)
  assert.equal(result.totals.paired.unavailable,3)
  assert.equal(result.totals.single.unavailable,3)
  assert.equal(result.paired.source.unsupported.tied,0)
  assert.equal(result.decision,'HOLD')
})
test('preserve factual corrections and keep the selected opinion out of the controls',async()=>{
  const changed=structuredClone(design)
  const inputs=changed.cases[1].inputs
  inputs.comment+=' Closed Mondays.'
  const r=reviews[1]
  const b=await pair(inputs,'local',r.branches.map(b=>b.output),'Test',[1540,1200,950])
  const local=await decide(b,{choice:'hold',text:null,refs:[],reason:'Hidden previous decision'})
  const mixed=await issue(changed,await freeze(changed),[local])
  const items=mixed.packets.flatMap(p=>p.items).filter(i=>i.original===inputs.original)
  assert.equal(items.length,3)
  for(const item of items) {
    assert.equal(item.retained,' Closed Mondays.')
    if(item.proposals.length<2) assert.ok(!JSON.stringify(item).includes(inputs.selection.text))
  }
  const {index}=await blind(mixed.key,[])
  assert.deepEqual(index.attempts.find(a=>a.draft===changed.cases[1].draft && a.arm==='paired').requestMs,[1540,1200])
})
test('prospective roster cannot relabel the development examples',async()=>{
  await assert.rejects(freeze({...design,purpose:'prospective'}))
})

test('bounds include every assignment when the paired arm looks better on completed drafts',async()=>{
  const files=await results(setup)
  const {grade,index,second}=await blind(setup.key,files)
  const scores=grade.items.map(({id})=>{
    const task=index.attempts.find(a=>a.gradeId===id)
    return {id,unsupported:task.arm==='single',lost:false,falseStop:false}
  })
  const first={sheet:await hash(grade),scores}
  const other={sheet:await hash(second),scores}
  const complete=await report(index,first,other)
  assert.deepEqual(complete.bounds.single.unsupported,[3,3])
  assert.deepEqual(complete.bounds.source.unsupported,[0,0])
  const partial=await blind(setup.key,files.slice(1))
  const same=partial.grade.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
  const missing=await report(partial.index,{sheet:await hash(partial.grade),scores:same},
    {sheet:await hash(partial.second),scores:same})
  assert.deepEqual(missing.bounds.source.unsupported,[-1,1])
  assert.equal(missing.completeDrafts,0)
  assert.equal(missing.availablePairs.single.reviewerBalanced,false)
  assert.ok(missing.limits.some(l=>l.includes('different drafts')))
  assert.ok(missing.limits.some(l=>l.startsWith('No draft has every condition graded')))
  assert.ok(!complete.limits.some(l=>l.startsWith('No draft has every condition graded')))
  const bad=structuredClone(index)
  bad.attempts.pop()
  await assert.rejects(report(bad,first,other))
  await assert.rejects(report({...index,second:index.sheet},first,first))
})
test('blind grade forms reject altered evidence and results with no checked source',async()=>{
  const {grade}=await blind(setup.key,await results(setup))
  const {checkSheet}=await import('../web/study-core.mjs')
  grade.items[0].refs=[]
  await assert.rejects(checkSheet(grade))
  grade.items[0].refs=['S1']
  grade.items[0].evidence='conflict'
  await assert.rejects(checkSheet(grade))
})

test('the study desk example cannot become a prospective draft',async()=>{
  const plan=structuredClone(design)
  plan.purpose='prospective'
  for(const c of plan.cases) c.inputs.original='Fresh synthetic draft '+c.draft
  await freeze(plan)
  for(const original of ['The west branch closes at six','The library is not open.', 'the pool opens at DAWN.','The pool opens at dawn.','All six archives opened.','Six archives opened.',
    'The class starts at noon.','Noon.','  Not all sites responded.  ','No\u200don.','No\u{e0061}on.','No\u2060on.','No\u200eon.','The pool opens at\u200f dawn.','No\u{e0100}on.',
    'The treatment may help. It did not reduce delays.']) {
    plan.cases[0].inputs.original=original
    await assert.rejects(freeze(plan),/exposed/)
  }
  plan.cases[0].inputs.original='Fresh caf\u00e9.'
  plan.cases[1].inputs.original='Fresh cafe\u200d\u0301.'
  await assert.rejects(freeze(plan),/more than once/)
})
test('mandatory holds never count as ties or evidence about suggestion quality',async()=>{
  const plan=structuredClone(design)
  const records=[]
  for(const [i,c] of plan.cases.entries()) {
    c.inputs.evidence=i===0?'missing':'conflict'
    const r=await pair(c.inputs,'local',reviews[i].branches.map(b=>b.output))
    records.push(await decide(r,{choice:'hold',text:null,refs:[],reason:'Evidence unresolved.'}))
  }
  const batch=await issue(plan,await freeze(plan),records)
  const answers=await Promise.all(batch.packets.map(p=>submission(p,p.items.map(()=>({
    status:'hold',text:null,refs:[],elapsedMs:8000,visibleMs:8000,changes:0
  })))))
  const {grade,second,index}=await blind(batch.key,answers)
  const scores=grade.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
  const result=await report(index,{sheet:await hash(grade),scores},{sheet:await hash(second),scores})
  assert.equal(result.attempts.length,9)
  assert.equal(result.completeDrafts,0)
  assert.equal(result.forcedHoldDrafts,3)
  const invalid=[{id:'a'.repeat(64),unsupported:false,lost:false,falseStop:true}]
  await assert.rejects(report(index,{sheet:await hash(grade),scores:invalid},{sheet:await hash(second),scores:invalid}))
  assert.equal(result.totals.paired.forcedHolds,3)
  assert.equal(result.totals.source.graded,0)
  assert.equal(result.paired.source.unsupported.tied,0)
  assert.equal(result.bounds.single.lost,null)
  assert.equal(result.paired.single.elapsedDeltaMs,null)
})
test('nine drafts rotate fairly and an oversized grading expansion fails before assignments',async()=>{
  const plan=structuredClone(design)
  plan.cases=Array.from({length:9},(_,i)=>{
    const c=structuredClone(design.cases[i%3])
    c.inputs.original='Synthetic draft '+i
    c.draft='draft-'+i
    return c
  })
  const batch=await issue(plan,await freeze(plan),[])
  assert.equal(batch.key.links.length,27)
  for(const packet of batch.packets) {
    assert.equal(new Set(packet.items.map(x=>x.original)).size,9)
    for(const arm of ['single','paired','source']) {
      const assigned=packet.items.filter(item=>batch.key.links.find(l=>l.id===item.id).arm===arm)
      assert.equal(assigned.length,3)
    }
  }
  for(const c of plan.cases) {
    c.required=Array.from({length:12},(_,i)=>i+'界'.repeat(636))
    c.allowed=c.required.slice()
  }
  assert.ok(Buffer.byteLength(JSON.stringify(plan))<1048576)
  await assert.rejects(freeze(plan))
})

test('a dispute in a third condition cannot hide fully observed pairs',async()=>{
  const {grade,index,second}=await blind(setup.key,await results(setup))
  const arm=id=>index.attempts.find(row=>row.gradeId===id).arm
  const scores=grade.items.map(({id})=>({id,unsupported:arm(id)==='single',lost:false,falseStop:false}))
  const first={sheet:await hash(grade),scores}
  const other={sheet:await hash(second),scores:scores.map(s=>({...s,lost:arm(s.id)==='source'}))}
  await assert.rejects(report({...index,purpose:'prospective'},first,other),/Resolve disputed/)
  const data=await report(index,first,other)
  assert.equal(data.completeDrafts,0)
  assert.equal(data.paired.single.unsupported.fewer,0)
  assert.deepEqual(data.bounds.single.unsupported,[3,3])
  assert.deepEqual(data.bounds.source.unsupported,[0,0])
  assert.deepEqual(data.bounds.source.lost,[0,3])
  assert.equal(data.availablePairs.single.drafts,3)
  assert.equal(data.availablePairs.single.unsupported.fewer,3)
  assert.equal(data.availablePairs.single.elapsedDeltaMs,0)
  assert.equal(data.availablePairs.source.drafts,0)
  assert.equal(data.availablePairs.source.elapsedDeltaMs,null)
  assert.equal(data.decision,'HOLD')
})

test('four-condition blocks conceal single roles, balance each block and grade 48 answers',async()=>{
  const plan=parse(await readFile('examples/study-four.json','utf8'))
  const template=plan.cases[0]
  const records=[]
  plan.cases=[]
  for(let i=1;i<=12;i++) {
    const row=structuredClone(template)
    row.draft='test-'+i
    row.inputs.original='Original '+i
    row.inputs.comment+=' Keep this context.'
    plan.cases.push(row)
    const output={text:'One example.',refs:['S1']}
    const attempt=await pair(row.inputs,'local',[output,output,output])
    records.push(await decide(attempt,{choice:'hold',text:null,refs:[],reason:'For testing'}))
    if(i===8) assert.equal((await issue(plan,await freeze(plan),records)).key.links.length,32)
  }
  const batch=await issue(plan,await freeze(plan),records)
  for(const packet of batch.packets) {
    assert.equal(packet.type,'shadow-tasks/3')
    for(const item of packet.items) if(item.proposals.length<2) {
      for(const k of ['selection','roles','retained','withheld','repeat']) assert.equal(Object.hasOwn(item,k),false)
    }
  }
  for(const offset of [0,4,8]) {
    const block=batch.key.links.filter(l=>l.position>offset && l.position<=offset+4)
    assert.equal(new Set(block.map(l=>l.reviewer+l.arm)).size,16)
    assert.equal(block.filter(l=>l.pairOrder?.[0]==='full').length,2)
  }
  const {index,grade,second}=await blind(batch.key,await results(batch))
  assert.equal(grade.items.length,48)
  assert.ok(grade.items.every(item=>item.retained===' Keep this context.'))
  const scores=grade.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
  const r=await report(index,{sheet:await hash(grade),scores},{sheet:await hash(second),scores})
  assert.equal(r.completeDrafts,12)
  assert.equal(r.controlPairs.singleVsFull.drafts,12)
  assert.equal(r.controlPairs.fullVsSource.reviewerBalanced,true)
  for(const row of plan.cases) {
    row.inputs.sources=Array.from({length:6},(_,i)=>({id:'S'+(i+1),locator:'Log',date:'',excerpt:'x'.repeat(1024)}))
    row.inputs.comment='界'.repeat(1024)
    row.inputs.selection={start:0,end:1024,text:row.inputs.comment}
    row.inputs.sources[0].excerpt='界'.repeat(1024)
    row.required=['界'.repeat(640),'表'.repeat(640)]
  }
  await assert.rejects(freeze(plan),/fit|Shorten/)
})
test('four conditions match comment exposure and balance transitions, draft, position and display order',async()=>{
  const plan=parse(await readFile('examples/study-four.json','utf8'))
  const batch=await issue(plan,await freeze(plan),[...reviews,await read('bridge')])
  const {packets,key}=batch
  assert.equal(packets.length,4)
  const links=key.links
  const transitions=new Set()
  for(const p of packets) {
    const sequence=p.items.map(i=>links.find(l=>l.id===i.id).arm)
    assert.equal(new Set(sequence).size,4)
    for(let i=1;i<4;i++) transitions.add(sequence[i-1]+'>'+sequence[i])
    assert.equal(new Set(p.items.map(i=>i.original)).size,4)
    for(const item of p.items) {
      const arm=links.find(l=>l.id===item.id).arm
      const row=plan.cases.find(c=>c.inputs.original===item.original)
      assert.equal(item.comment,row.inputs.comment)
      if(arm==='paired') assert.equal(item.roles.length,item.proposals.length)
      assert.equal(Boolean(item.repeat),arm==='paired')
      if(arm==='single' || arm==='full') {
        assert.equal(item.roles,undefined)
        const file=[...reviews,await read('bridge')].find(x=>x.inputs.original===item.original)
        assert.deepEqual(item.proposals,[file.branches[arm==='single'?1:0].output])
      }
    }
  }
  assert.equal(transitions.size,12)
  for(const field of ['position','draft']) for(const v of new Set(links.map(l=>l[field])))
    assert.equal(new Set(links.filter(l=>l[field]===v).map(l=>l.arm)).size,4)
  assert.equal(links.filter(l=>l.pairOrder?.[0]==='full').length,2)
  const {grade,index,second}=await blind(key,await results(batch))
  assert.equal(grade.items.length,16)
  for(const name of ['reviewer','position','repeatStatus','pairOrder','record','comment']) assert.ok(!JSON.stringify(grade).includes('"'+name+'"'))
  const scores=grade.items.map(({id})=>({id,unsupported:false,falseStop:false,lost:false}))
  const r=await report(index,{sheet:await hash(grade),scores},{sheet:await hash(second),scores})
  assert.equal(r.completeDrafts,4)
  assert.equal(r.paired.full.drafts,4)
  assert.deepEqual(r.paired.full.pairOrderCounts,{fullFirst:2,withheldFirst:2})
  assert.deepEqual(r.controlBounds.singleVsFull.lost,[0,0])
  assert.equal(r.controlTimedPairs.singleVsFull.drafts,4)
  const copy=structuredClone(index)
  copy.attempts[0].audit.repeatStatus='varied'
  await assert.rejects(report(copy,{sheet:await hash(grade),scores},{sheet:await hash(second),scores}))
  assert.equal(r.availablePairs.single.reviewerBalanced,true)
  assert.equal(r.agreement.lost.agreed,16)
  assert.ok(r.attempts.every(t=>t.audit.repeatStatus==='matched' && t.audit.record))
  plan.cases[0].inputs.selection=null
  await assert.rejects(freeze(plan))
})

test('mixed blocks minimize order skew and disclose partial eligible blocks',async()=>{
  const recordings=[...reviews,await read('bridge')]
  for(const n of [1,2,3]) {
    const plan=parse(await readFile('examples/study-four.json','utf8'))
    for(const row of plan.cases.slice(n)) row.inputs.evidence='conflict'
    const files=recordings.filter(r=>plan.cases.slice(0,n).some(c=>c.inputs.original===r.inputs.original))
    const batch=await issue(plan,await freeze(plan),files)
    const pairs=batch.key.links.filter(l=>l.pairOrder)
    assert.equal(pairs.length,n)
    const full=pairs.filter(l=>l.pairOrder[0]==='full').length
    assert.equal(Math.abs(n-2*full),n%2)
    const {index,grade,second}=await blind(batch.key,[])
    const r=await report(index,{sheet:await hash(grade),scores:[]},{sheet:await hash(second),scores:[]})
    assert.ok(r.limits.some(l=>l.includes('split a block')))
  }
})

test('a mandatory hold needs no invented comment or selection in four-condition studies',async()=>{
  const plan=parse(await readFile('examples/study-four.json','utf8'))
  for(const [i,row] of plan.cases.entries()) {
    Object.assign(row.inputs,{evidence:i%2?'conflict':'missing',comment:'',selection:null})
    if(!i) row.inputs.sources=[]
  }
  const batch=await issue(plan,await freeze(plan),[])
  assert.ok(batch.packets.every(p=>p.items.every(i=>!i.unavailable && !i.proposals.length)))
  const {index,grade,second}=await blind(batch.key,[])
  const r=await report(index,{sheet:await hash(grade),scores:[]},{sheet:await hash(second),scores:[]})
  assert.equal(r.forcedHoldDrafts,4)
  assert.equal(r.paired.source.drafts,0)
  assert.equal(r.bounds.source.lost,null)
  plan.cases[1].inputs.evidence='available'
  await assert.rejects(freeze(plan),/Select/)
})

test('mandatory holds need neither model generation nor grading',async()=>{
  const plan=structuredClone(design)
  for(const row of plan.cases) row.inputs.evidence='conflict'
  const batch=await issue(plan,await freeze(plan),[])
  assert.ok(batch.packets.every(p=>p.items.every(i=>!i.unavailable && !i.proposals.length)))
  const files=await Promise.all(batch.packets.map(p=>submission(p,p.items.map(()=>({
    status:'hold',text:null,refs:[],visibleMs:4,elapsedMs:7,changes:0
  })))))
  const {grade,index,second}=await blind(batch.key,files)
  assert.equal(grade.items.length,0)
  const r=await report(index,{sheet:await hash(grade),scores:[]},{sheet:await hash(second),scores:[]})
  assert.equal(r.totals.paired.forcedHolds,3)
  assert.equal(r.totals.paired.graded,0)
  assert.equal(r.totals.paired.eligible,0)
  assert.equal(r.totals.paired.unavailable,0)
})

test('deadline-capped timing retains the slowest pair even when no grade exists',async()=>{
  const files=await Promise.all(setup.packets.map(p=>submission(p,p.items.map(i=>{
    const {arm,draft}=setup.key.links.find(x=>x.id===i.id)
    const last=draft===design.cases[2].draft
    const timeout=last && arm==='paired'
    const ms=timeout?1200000:last?100000:arm==='paired'?50000:55000
    return {text:timeout?null:i.original,refs:timeout?[]:['S1'],status:timeout?'timeout':'edit',elapsedMs:ms,visibleMs:ms,changes:1}
  }))))
  const {index,grade,second}=await blind(setup.key,files)
  const scores=grade.items.map(({id})=>({id,lost:false,falseStop:false,unsupported:false}))
  const data=await report(index,{sheet:await hash(grade),scores},{sheet:await hash(second),scores})
  assert.equal(data.paired.source.elapsedDeltaMs,-10000)
  assert.equal(data.timedPairs.source.drafts,3)
  assert.equal(data.timedPairs.source.pairedTimeouts,1)
  assert.equal(data.timedPairs.source.elapsedDeltaMs,10000)
  assert.equal(data.totals.paired.eligibleElapsedMs,220000)
  assert.equal(data.totals.paired.eligibleVisibleMs,220000)
  assert.equal(data.totals.paired.visibleMs,1300000)
})
