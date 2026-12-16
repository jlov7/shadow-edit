import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {check} from '../web/core.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n')
const pin=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'"

// Only the fixed local modules below belong in this edition. Keep the UI
// in its own scope so its local names cannot shadow declarations in core.
function source(name) {
  const js=read('web/'+name+'.mjs')
    .replace(/^import \{ *\w+(?: *, *\w+)* *\} from '\.\/(core|study-core|assets)\.mjs'$/gm,'')
    .replace(/^export (?=(?:async )?(?:const|function|class) )/gm,'')
  check(!/^(?:export|import)\b|<\/script/i.test(js) && !/^(?:export|import)\b/m.test(js))
  return js
}

function build(study) {
  const license=read('LICENSE').trim()
  check(license && !license.includes('--'))
  const paths=study?['practice']:['cases/trial','cases/gallery','cases/train','cases/drift']
  const assets=Object.fromEntries(paths.map(name=>['/'+name+'.json',read('examples/'+name+'.json')]))
  const data=JSON.stringify(assets).replaceAll('<','\\u003c')
  const js=[
    source('core'),study?source('study-core'):'',
    'const portable=true, embedded='+data,
    'async function fixture(path) { check(Object.hasOwn(embedded,path)); return new Response(embedded[path]) }',
    '{',source(study?'study-ui':'app'),'}'
  ].join('\n')
  const css=read('web/style.css')+(study?read('web/study.css'):'')
  check(!/<\/style/i.test(css))
  const policy="default-src 'none'; img-src data:; base-uri 'none'; form-action 'none'; style-src "+pin(css)+"; script-src "+pin(js)
  return read('web/'+(study?'study':'index')+'.html')
    .replace('</html>',()=>'<!--\n'+license+'\n-->\n</html>')
    .replaceAll('href="/study"','href="Study.html"')
    .replaceAll('href="/"','href="Shadow%20Edit.html"')
    .replace(/  <link rel="stylesheet".*\n/g,'')
    .replace('<meta charset="utf-8">','<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="'+policy+'">')
    .replace(/  <script type="module".*<\/script>/,()=>[
      '  <style>'+css+'</style>',
      '  <script type="module">'+js+'</script>'
    ].join('\n'))
}

try {
  const dir=process.argv[2]
  check(dir && process.argv.length===3)
  const pages={'Shadow Edit.html':build(false),'Study.html':build(true)}
  mkdirSync(dir,{mode:0o700})
  for(const [name,html] of Object.entries(pages)) writeFileSync(join(dir,name),html,{flag:'wx',mode:0o600})
  process.stdout.write('Open Shadow Edit.html in a browser. Keep Study.html beside it.\n')
} catch(e) {
  const error=e.code==='EEXIST'?'Choose a new directory.':'Cannot build the offline edition. Use node scripts/portable.mjs NEW_DIRECTORY.'
  process.stderr.write(JSON.stringify({error,requestId:randomUUID()})+'\n')
  process.exitCode=1
}
