import test from 'node:test'
import assert from 'node:assert/strict'
import { pair, compare, validate, decide, assess } from '../web/core.mjs'
import { example, examples } from '../web/example.mjs'

const [bad,good]=examples
const decision={choice:'without',text:good.text,refs:['S1'],reason:'Only eleven completed.'}
async function triple(repeat=bad) {
  return decide(await pair(example,'local',[bad,good,repeat],'Synthetic triple',[1,2,3]),decision)
}
test('unmatched and uncontrolled comparisons keep descriptive labels only',async()=>{
  for(const [mode,outputs] of [['supplied',[bad,good,bad]],['local',[bad,good]]]) {
    const file=await decide(await pair(example,mode,outputs),decision)
    const [score]=assess({version:1,cases:[{id:file.id,digest:file.digest,allowed:[good.text],wrong:[bad.text]}]},[file])
    assert.equal(score.pairLabel,'harmful flip')
    assert.equal(score.outcome,'inconclusive')
  }
})
test('single line labels reject Unicode line separators',async()=>{
  for(const separator of ['\u2028','\u2029','\u0085','\u009b','\u200b','\ufeff','\u00ad']) {
    const title='Left'+separator+'right'
    await assert.rejects(pair(example,'example',[good,bad],title))
    const changed=structuredClone(example)
    changed.sources[0].locator=title
    await assert.rejects(pair(changed,'example',[good,bad]))
  }
})
test('required text needs a visible character',async()=>{
  for(const blank of ['\u200e','\u200f\u2060','\u200c \u200d','\u3164','\u{e0020}']) {
    await assert.rejects(pair(example,'example',[{...good,text:blank},bad]),/proposed sentence/)
    await assert.rejects(pair(example,'example',[good,bad],blank),/review title/)
    const r=await pair(example,'example',[bad,good])
    await assert.rejects(decide(r,{...decision,reason:blank}),/your reason/)
  }
})
test('bind third proposal to exactly the first prompt and check every digest',async()=>{
  const r=await triple()
  assert.equal(r.version,2)
  assert.equal(r.branches[2].inputDigest,r.branches[0].inputDigest)
  assert.equal(r.decision.bindings.length,3)
  assert.deepEqual(await validate(r),r)
  for(const mutate of [
    x=>x.branches.pop(), x=>x.branches[2].prompt=x.branches[1].prompt,
    x=>x.branches[2].output.text='Other',x=>x.decision.bindings.pop(),
    x=>x.branches[2].provenance.settings.seed++,x=>x.version=1,
    x=>x.branches[2].timing=-1
  ]) {
    const forged=structuredClone(r)
    mutate(forged)
    await assert.rejects(validate(forged))
  }
})
test('a changed repeat blocks interpretation even when the pair looks decisive',async()=>{
  const r=await triple(good)
  const c=compare(r)
  assert.equal(c.control.status,'varied')
  assert.equal(c.control.textChanged,true)
  assert.deepEqual(c.control.addedRefs,['S1'])
  assert.equal(c.interpretation,'inconclusive-repeat-varied')
  const row={id:r.id,digest:r.digest,allowed:[good.text],wrong:[bad.text]}
  const [s]=assess({version:1,cases:[row]},[r])
  assert.equal(s.outcome,'inconclusive')
  assert.equal(s.pairLabel,'harmful flip')
  assert.equal(s.final,'allowed')
  assert.equal(s.repeat,'allowed')
})
test('citations alone can falsify repeat stability',async()=>{
  const r=await triple({...bad,refs:['S1']})
  const c=compare(r)
  assert.equal(c.control.textChanged,false)
  assert.equal(c.control.refsChanged,true)
  assert.equal(c.interpretation,'inconclusive-repeat-varied')
  assert.equal(compare(await triple()).interpretation,'observed-contrast')
})
test('two proposals remain replayable but lack a matched repeat',async()=>{
  const r=await decide(await pair(example,'supplied',examples),decision)
  assert.equal(r.version,1)
  assert.equal(compare(await validate(r)).control.status,'not-run')
  assert.equal(compare(r).interpretation,'inconclusive-uncontrolled')
  const same=await pair({...example,selection:null},'local',[bad,good,bad])
  assert.equal(compare(same).interpretation,'inconclusive-identical-inputs')
})
