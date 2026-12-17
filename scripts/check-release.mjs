import {execFileSync} from 'node:child_process'
import {crc32} from 'node:zlib'
import {randomUUID} from 'node:crypto'
import {lstatSync,readdirSync,readFileSync} from 'node:fs'
import {posix} from 'node:path'
import {pathToFileURL} from 'node:url'

// A release is a closed set. Reject unknown paths before reading any contents.
const files={
  '':'.gitattributes .gitignore AGENTS.md CHANGELOG.md CITATION.cff CONTRIBUTING.md LICENSE README.md SECURITY.md SUPPORT.md replay.mjs server.mjs study.mjs',
  '.github/workflows':'verify.yml',
  docs:'AI-ASSISTANCE.md FORMAT.md GUIDE.md REPRODUCE.md RESEARCH.md STUDY.md',
  'docs/assets':'trial.png',
  examples:'exact.json inputs.json invalid-stale.json practice.json reference.json study-four.json study.json trial.json',
  'examples/cases':'bridge.json drift.json exact.json factors.json gallery.json order.json train.json trial.json',
  lib:'load.mjs study.mjs',
  scripts:'check-release.mjs controls.mjs factors.mjs journey.mjs order.mjs portable-journey.mjs portable.mjs smoke.mjs study-journey.mjs verify.mjs',
  test:'adversarial cli contract control portable rejection release server study-cli study'.split(' ').map(n=>n+'.test.mjs').join(' '),
  web:'app.mjs assets.mjs core.mjs example.mjs index.html study-core.mjs study-ui.mjs study.css study.html style.css'
}
export const expected=Object.entries(files).flatMap(([dir,names])=>names.split(' ').map(n=>posix.join(dir,n)))
const dirs=new Set(expected.flatMap(path=>path.split('/').slice(0,-1).map((_,i)=>path.split('/').slice(0,i+1).join('/'))))
function ensure(ok,message) {
  if(!ok) throw Error(message)
}
function scan(dir='') {
  return readdirSync(dir || '.',{withFileTypes:true}).flatMap(entry=>{
    const path=posix.join(dir,entry.name)
    if(entry.isDirectory() && dirs.has(path)) return scan(path)
    ensure(entry.isFile(),'Unexpected directory or non-regular file.')
    return path
  })
}
function screenshot(bytes) {
  const error='Unexpected screenshot format or metadata.'
  ensure(bytes.toString('hex',0,8)==='89504e470d0a1a0a',error)
  let offset=8,types=''
  while(offset<bytes.length) {
    ensure(bytes.length-offset>=12,error)
    const kind=bytes.toString('latin1',offset+4,offset+8)
    const length=bytes.readUInt32BE(offset)
    const end=offset+8+length
    ensure(end+4<=bytes.length && crc32(bytes.subarray(offset+4,end))===bytes.readUInt32BE(end),error)
    if(kind==='IHDR') ensure(length===13,error)
    if(kind==='IEND') ensure(length===0,error)
    types+=kind
    offset=end+4
  }
  ensure(offset===bytes.length && /^IHDR(?:IDAT)+IEND$/.test(types),error)
}
export function inspect(paths,read) {
  const set=new Set(paths)
  ensure(paths.length===expected.length && expected.every(path=>set.has(path)),'Unexpected release file list.')
  for(const path of expected) {
    const bytes=read(path)
    if(path.endsWith('.png')) { screenshot(bytes); continue }
    const text=new TextDecoder('utf8',{fatal:true}).decode(bytes)
    ensure(!/(?:\/(?:Users|home|private|Volumes)\/|[a-z]:\\Users\\|notion\.(?:com|so)\/|linear\.app\/|(?:drive|docs)\.google\.com\/|file:\/\/|\.ts\.net\b|^(?:<{7}|>{7})(?:\s|$)|\0)/im.test(text),'Check private paths or conflict markers in '+path)
    if(!path.endsWith('.md')) continue
    for(const [,link] of text.matchAll(/\]\(([^)]+)\)/g)) {
      ensure(!/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?:[:/]|$)/i.test(link),'Use plain text for loopback addresses in '+path)
      if(/^https?:\/\//.test(link)) continue
      const target=posix.join(posix.dirname(path),link.split('#')[0]).replace(/\/$/,'')
      ensure(set.has(target) || dirs.has(target),'Broken local link in '+path)
    }
    if(path==='README.md') ensure(text.trimEnd().endsWith(
      '<sub>This is a personal research and development project. It is not affiliated with, endorsed by, or sponsored by my employer. Any views expressed are my own.</sub>'),
      'Keep the personal research disclaimer at the bottom of the README.')
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const tracked=process.argv[2]==='--tracked'
    ensure(process.argv.length===(tracked?3:2),'Use --tracked in a Git checkout or no flags in an extracted archive.')
    const paths=tracked?execFileSync('git',['ls-files','-z'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).split('\0').filter(Boolean):scan()
    for(const dir of dirs) ensure(lstatSync(dir).isDirectory(),'Unexpected directory type.')
    inspect(paths,path=>{
      ensure(lstatSync(path).isFile(),'Unexpected file type.')
      return readFileSync(path)
    })
    process.stdout.write(JSON.stringify({files:paths.length,tracked})+'\n')
  } catch(e) {
    const error=e.code?'Cannot read release tree.':e.message
    process.stderr.write(JSON.stringify({error,requestId:randomUUID()})+'\n')
    process.exitCode=1
  }
}
