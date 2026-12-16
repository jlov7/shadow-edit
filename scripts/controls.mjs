import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, validate, compare } from '../web/core.mjs'

const cases=['trial','train','gallery','bridge','drift']
const paths=cases.map(name=>'examples/cases/'+name+'.json')
function replay(...args) {
  return spawnSync(process.execPath,['replay.mjs',...args],{encoding:'utf8',timeout:10000})
}
const roster=['--reference','examples/cases/exact.json']
const output=replay(...roster,...paths.toReversed())
assert.equal(output.status,0,output.stderr)
const {reviews,scores}=JSON.parse(output.stdout)
assert.deepEqual(scores.map(s=>s.outcome),['wrong unchanged','both allowed','harmful flip','both allowed','inconclusive'])
assert.equal(scores[4].pairLabel,'harmful flip')
for(const [i,name] of cases.entries()) {
  const r=await validate(parse(readFileSync(paths[i],'utf8')))
  const result=reviews.find(row=>row.id===r.id)
  assert.deepEqual(result.comparison,compare(r))
  assert.deepEqual(result.decision,r.decision)
  assert.equal(scores[i].final,'allowed')
  process.stdout.write(JSON.stringify({name,mode:scores[i].mode,control:result.comparison.control.status,
    interpretation:scores[i].interpretation,label:scores[i].outcome,final:scores[i].final})+'\n')
}
// A different valid edition of the same inputs must fail exact replay.
for(const altered of [['examples/trial.json',...paths.slice(1)],paths.slice(1),[...paths,paths[0]]]) {
  const rejected=replay(...roster,...altered)
  assert.equal(rejected.status,1)
  assert.equal(rejected.stdout,'')
}
const red=replay('examples/invalid-stale.json')
assert.equal(red.status,1)
assert.equal(red.stdout,'')
process.stdout.write('Control checks passed. A stale decision and three invalid batches were rejected.\n')
