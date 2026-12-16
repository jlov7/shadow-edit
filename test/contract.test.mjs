import assert from 'node:assert/strict'
import test from 'node:test'
import { parse, decode, prepare, compare, validate, pair, decide, hash, prospective, Run, diff } from '../web/core.mjs'
import { example, examples } from '../web/example.mjs'

const accepted={choice:'without',text:examples[1].text,refs:['S1'],reason:'Checked the log.'}
const base=()=>pair(example,'example',examples,'Trial')
const review=async()=>decide(await base(),accepted)

test('freeze before outputs, reject changed labels, duplicate or unrelated cases',async()=>{
  const {id}=await prepare(example)
  const roster={version:1,cases:[{id,allowed:[accepted.text],wrong:[example.original]}]}
  const pin=await hash(roster)
  const result=await review()
  assert.equal((await prospective(roster,pin,[result]))[0].final,'allowed')
  await assert.rejects(prospective(roster,pin,[]))
  await assert.rejects(prospective(roster,pin,[result,result]))
  const other=await pair({...example,comment:'',selection:null},'supplied',examples)
  await assert.rejects(prospective(roster,pin,[await decide(other,accepted)]))
  roster.cases[0].wrong=[]
  await assert.rejects(prospective(roster,pin,[result]))
})

test('portable round trip validates bindings and ignores no extra fields',async()=>{
  const good=await review()
  assert.deepEqual(await validate(parse(JSON.stringify(good))),good)
  assert.equal((await validate({...good,title:'Another title'})).digest,good.digest)
  for(const mutate of [
    r=>r.version++, r=>r.inputs.original+='!', r=>r.inputs.sources[0].date='2025-02-29',
    r=>r.inputs.sources.push(r.inputs.sources[0]), r=>r.inputs.selection.start=1,
    r=>r.branches[0].prompt+='!', r=>r.branches[1].mode='local', r=>r.branches[1].status='pending',
    r=>r.branches[0].output.refs=['S9'], r=>r.branches[0].output.text='Wrong',
    r=>r.branches.reverse(), r=>r.branches.pop(), r=>r.decision.bindings.reverse(),
    r=>r.decision.refs=['S1','S1'], r=>r.decision.choice='keep', r=>r.decision.reason='',
    r=>r.decision.text='Another edition', r=>r.comparison={verified:true}, r=>r.digest=''
  ]) {
    const file=structuredClone(good)
    mutate(file)
    await assert.rejects(validate(file),String(mutate))
  }
})
test('conflicts, unavailable sources and missing citations never allow approval',async()=>{
  for(const evidence of ['missing','conflict']) {
    const r=await pair({...example,evidence},'supplied',examples)
    await assert.rejects(decide(r,accepted))
    const hold=await decide(r,{...accepted,choice:'hold',text:null,refs:[]})
    assert.equal((await validate(hold)).decision.text,null)
  }
  await assert.rejects(decide(await base(),{...accepted,refs:[]}))
  const noSources=await pair({...example,evidence:'missing',sources:[]},'supplied',[examples[0],examples[0]])
  assert.equal(compare(noSources).evidence,'missing')
  await assert.rejects(pair({...example,sources:[]},'supplied',examples))
})
test('offsets preserve exact repeated phrase, emoji, combining marks and non-Latin source',async()=>{
  const text='👩🏾‍🔬e\u0301'
  const prefix='لا '+text+' 明日 '
  const comment=prefix+text
  const selection={start:prefix.length,end:comment.length,text}
  const {prompts,retained}=await prepare({...example,comment,selection})
  assert.equal(retained,prefix)
  assert.equal(parse(prompts[1]).comment,prefix)
  for(const end of [prefix.length,prefix.length+1,prefix.length+2,comment.length-1,comment.length+1,1.3]) {
    await assert.rejects(prepare({...example,comment,selection:{...selection,end,text:comment.slice(prefix.length,end)}}))
  }
  const identical=await prepare({...example,selection:null})
  assert.equal(identical.prompts[0],identical.prompts[1])
})
test('reject over-limit or ambiguous text and invalid encodings',async()=>{
  for(const original of ['a'.repeat(513),'abc\r\n','\udc00','\u202einvalid','\u0000','  '])
    await assert.rejects(prepare({...example,original}))
  assert.throws(()=>decode(new Uint8Array([0xc0,0x80])))
  assert.throws(()=>parse('{"k":{"k":1,"k":2}}'))
  assert.throws(()=>parse('['.repeat(17)+']'.repeat(17)))
  assert.throws(()=>parse(JSON.stringify('a'.repeat(131072))))
  assert.deepEqual(parse('[{"x":"} \\""},{"x":"["}]'),[{x:'} "'},{x:'['}])
})
test('word changes reconstruct both exact strings even with repeated spaces',()=>{
  const strings=['','12  句','one two','One three!','🐈 a 🐈','e\u0301 ',...examples.map(o=>o.text)]
  for(const a of strings) for(const b of strings) {
    const parts=diff(a,b)
    assert.equal(parts.filter(x=>x.kind!=='insert').map(x=>x.text).join(''),a)
    assert.equal(parts.filter(x=>x.kind!=='remove').map(x=>x.text).join(''),b)
  }
})
test('coalesce duplicate requests, preserve success, retry only failure',async()=>{
  let count=0
  const run=new Run()
  const start=()=>run.start(0,async()=>{ count++; return examples[0] })
  await Promise.all([start(),start()])
  await assert.rejects(run.start(1,async()=>{throw new Error('timeout')}))
  await start()
  await run.start(1,async()=>examples[1])
  assert.equal(count,1)
  assert.deepEqual(run.results,examples)
})
test('scoped local timings survive replay and cannot be filled for manual work',async()=>{
  const timed=await pair(example,'local',examples,'Trial',[80,100])
  assert.equal((await validate(await decide(timed,accepted))).branches[1].timing,100)
  await assert.rejects(pair(example,'supplied',examples,'Trial',[1,1]))
})
test('record a decision only once on an intact completed comparison',async()=>{
  const stale=await base()
  stale.inputs.original+='!'
  await assert.rejects(decide(stale,accepted))
  const pending=await base()
  pending.branches[0].status='pending'
  await assert.rejects(decide(pending,accepted))
  await assert.rejects(decide(await review(),accepted))
})
