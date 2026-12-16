import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {mkdtemp,mkdir,readFile,rm,cp,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'

test('portable build rejects unsupported aliases before writing either page',async()=>{
  await mkdir('.scratch',{recursive:true})
  const root=await mkdtemp('.scratch/alias-')
  try {
    await mkdir(root+'/scripts')
    for(const name of ['scripts/portable.mjs','LICENSE','web','examples']) await cp(name,root+'/'+name,{recursive:true})
    const app=root+'/web/app.mjs'
    const js=await readFile(app,'utf8')
    await writeFile(app,js.replace('import { field,','import { field as renamed,'))
    const result=spawnSync(process.execPath,['scripts/portable.mjs','out'],{cwd:root,encoding:'utf8'})
    assert.equal(result.status,1)
    assert.match(result.stderr,/Cannot build/)
    await assert.rejects(readFile(root+'/out/Shadow Edit.html'),{code:'ENOENT'})
  } finally { await rm(root,{recursive:true,force:true}) }
})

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
        if(kind==='script') {
          const syntax=spawnSync(process.execPath,['--input-type=module','--check'],{input:content,encoding:'utf8'})
          assert.equal(syntax.status,0,syntax.stderr)
        }
        const digest=createHash('sha256').update(content).digest('base64')
        assert.ok(html.includes(kind+"-src 'sha256-"+digest+"'"))
      }
    }
  } finally { await rm(root,{recursive:true}) }
})
