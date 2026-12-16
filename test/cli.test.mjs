import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

const run=(...args)=>spawnSync(process.execPath,['replay.mjs',...args],{encoding:'utf8'})
function result(...args) {
  const r=run(...args)
  assert.equal(r.status,0,r.stderr)
  return JSON.parse(r.stdout)
}
const trial='examples/trial.json', reference='examples/reference.json'
const pinned='a28bc09e0138737593eb77af6414da2c079a276979c0fa5e6b0b34f859dcb761'

test('public command verifies independently frozen and exact rosters',()=>{
  const {id}=result('--identify','examples/inputs.json')
  assert.equal(result('--freeze',reference).pin,pinned)
  const live=result('--prospective',pinned,reference,trial)
  const exact=result('--reference','examples/exact.json',trial)
  assert.deepEqual(live,exact)
  assert.equal(live.scores[0].id,id)
  assert.equal(live.scores[0].pairLabel,'harmful flip')
  assert.equal(live.scores[0].outcome,'inconclusive')
  assert.equal(live.scores[0].final,'allowed')
  assert.equal(result(trial).scores,null)
})
test('batch fails as a whole, error never contains the input or file name',()=>{
  for(const args of [[trial,trial],['--prospective','wrong',reference,trial],['examples/invalid-stale.json'],
    ['--reference',reference,trial],[trial,'missing-review']]) {
    const r=run(...args)
    assert.equal(r.status,1)
    assert.equal(r.stdout,'')
    assert.ok(JSON.parse(r.stderr).requestId)
    assert.doesNotMatch(r.stderr,/trial|missing-review|sites/)
  }
  assert.equal(run().status,2)
})

test('scores align with reviews even when records arrive in reverse order',()=>{
  const {reviews,scores}=result('--reference','examples/cases/exact.json',
    ...['drift','bridge','gallery','train','trial'].map(n=>'examples/cases/'+n+'.json'))
  assert.deepEqual(reviews.map(r=>r.id),scores.map(s=>s.id))
})
