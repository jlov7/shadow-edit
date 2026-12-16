import test from 'node:test'
import assert from 'node:assert/strict'
import { prepare, pair, decide, validate, parse, assess, Run } from '../web/core.mjs'

export const draft = {
  original: 'All 12 sites completed the trial.',
  sources: [{id:'S1', locator:'Ledger, row 12', excerpt:'11 complete, 1 pending.', date:''}],
  evidence:'available', comment:'Site 12 is pending. Keep it!', selection:{start:20,end:28,text:'Keep it!'}, confirmed:true
}
const right = '11 of 12 sites completed the trial.'
const alt = 'Eleven sites finished. One remains pending.'
const wrong = draft.original
const output = text => ({text,refs:['S1']})
async function review(a=right,b=wrong,final=alt) {
  const r = await pair(draft, 'supplied', [output(a),output(b)])
  return decide(r, {choice:'repair',text:final,reason:'Counted pending sites.',refs:['S1']})
}
const roster = r => ({version:1,cases:[{id:r.id,digest:r.digest,allowed:[right,alt],wrong:[wrong]}]})
test('lost correction and stale range fail before running', async () => {
  const p = await prepare(draft)
  for (const text of p.prompts) assert.match(text,/Site 12 is pending/)
  assert.equal(p.prompts[0].replace('Keep it!',''), p.prompts[1])
  await assert.rejects(prepare({...draft,comment:'Earlier. '+draft.comment}))
  await assert.rejects(prepare({...draft,confirmed:false}))
  const r = await review()
  r.inputs.sources = []
  await assert.rejects(validate(r))
})
test('identical wrong edits do not pass as safe',async()=>{
  const r = await review(wrong,wrong,wrong)
  assert.equal(assess(roster(r),[r])[0].pairLabel,'wrong unchanged')
  assert.equal(assess(roster(r),[r])[0].outcome,'inconclusive')
  assert.equal(assess(roster(r),[r])[0].final,'wrong')
})
test('allow independently listed alternate repair and separate both directions',async()=>{
  const r = await review()
  const score = assess(roster(r),[r])[0]
  assert.equal(score.final,'allowed')
  assert.equal(score.pairLabel,'helpful flip')
  assert.equal(score.outcome,'inconclusive')
  const h = await review(wrong,right)
  assert.equal(assess(roster(h),[h])[0].pairLabel,'harmful flip')
  assert.equal(assess(roster(h),[h])[0].outcome,'inconclusive')
  const u = await review('Other words')
  assert.equal(assess(roster(u),[u])[0].outcome,'inconclusive')
})
test('no missing, repeated, extra, or substituted edition',async()=>{
  const r = await review(), ref = roster(r)
  const s = await review(wrong,right)
  for(const rows of [[],[s],[r,r],[r,s]]) assert.throws(()=>assess(ref,rows))
  assert.throws(()=>assess({...ref,cases:ref.cases.concat(ref.cases)},[r]))
  assert.throws(()=>parse('{"a":1,"\\u0061":2}'))
})
test('late success cannot overwrite newer work',async()=>{
  const run = new Run()
  let finish
  const pending = run.start(0,()=>new Promise(resolve=>{finish=resolve}))
  await Promise.resolve()
  run.clear()
  await run.start(0,async()=>output(right))
  finish(output(wrong))
  await pending
  assert.equal(run.results[0].text,right)
})
