import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspect,expected} from '../scripts/check-release.mjs'

test('reject unlisted material before reading files, including extra exports and alternate readmes',()=>{
  for(const name of ['results-example.json','docs/README.md','notes.md','.git/config']) {
    let reads=0
    assert.throws(()=>inspect([...expected,name],()=>reads++),/file list/)
    assert.equal(reads,0)
  }
})

test('release checks local links, private paths and screenshot metadata',()=>{
  inspect(expected,path=>readFileSync(path))
  for(const [payload,reason] of [
    ['[ref](docs/missing.md)',/Broken/],
    ['[editor](http://127.0.0.1:4187/)',/loopback/],
    [['https://drive','google','com/file/d/example'].join('.'),/private paths/],
    [['https://docs','google','com/document/d/example'].join('.'),/private paths/],
    [['file:', '', '', 'workspace', 'notes'].join('/'),/private paths/],
    ['>'.repeat(7)+' feature',/conflict markers/],
    [['notes','example','ts','net'].join('.'),/private paths/],
    [['','Users','someone','draft'].join('/'),/private paths/]
  ]) assert.throws(()=>inspect(expected,p=>p==='README.md'?Buffer.from(payload):readFileSync(p)),reason)
  const corrupt=readFileSync('docs/assets/trial.png')
  corrupt[45]^=1
  assert.throws(()=>inspect(expected,p=>p.endsWith('.png')?corrupt:readFileSync(p)),/metadata/)
  assert.throws(()=>inspect(expected,p=>p.endsWith('.png')?Buffer.concat([readFileSync(p),Buffer.alloc(12)]):readFileSync(p)),/metadata/)
})

test('the personal research disclaimer must close the README',()=>{
  const readme=readFileSync('README.md','utf8')
  for(const text of [readme.split('<sub>')[0],readme+'\nMore text.']) {
    assert.throws(()=>inspect(expected,p=>p==='README.md'?Buffer.from(text):readFileSync(p)),/disclaimer/)
  }
})
