import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'

test('portable pages are deterministic, standalone, content-pinned and never overwrite a directory',async()=>{
  await mkdir('.scratch',{recursive:true})
  const root=await mkdtemp('.scratch/portable-')
  try {
    for(const [dir,expected] of [['one',0],['two',0],['one',1]]) {
      const run=spawnSync(process.execPath,['scripts/portable.mjs',root+'/'+dir],{encoding:'utf8'})
      assert.equal(run.status,expected,run.stderr)
      if(expected) {
        assert.match(run.stderr,/new directory/)
        break
      }
    }
    for(const page of ['Shadow Edit.html','Study.html']) {
      const html=await readFile(root+'/one/'+page,'utf8')
      assert.equal(html,await readFile(root+'/two/'+page,'utf8'))
      assert.ok(html.includes((await readFile('LICENSE','utf8')).trim()),'Missing offline license')
      assert.match(html,/default-src 'none'/)
      assert.match(html,/img-src data:;[^>]*>[\s\S]+<link rel="icon" href="data:image\/svg\+xml,/)
      assert.doesNotMatch(html,/<script[^>]* src=|<link[^>]*stylesheet|^import /m)
      const blocks=[...html.matchAll(/<(style|script)[^>]*>([\s\S]*?)<\/\1>/g)]
      assert.equal(blocks.length,2)
      for(const [,kind,content] of blocks) {
        const digest=createHash('sha256').update(content).digest('base64')
        assert.ok(html.includes(kind+"-src 'sha256-"+digest+"'"))
      }
    }
  } finally { await rm(root,{recursive:true}) }
})
