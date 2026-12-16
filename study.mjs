import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {check,hash} from './web/core.mjs'
import {studyLimit} from './web/study-core.mjs'
import {load} from './lib/load.mjs'
import {freeze,issue,blind,report,adjudicate} from './lib/study.mjs'

async function save(dir,files) {
  const outputs=Object.entries(files).map(([name,data])=>{
    const json=JSON.stringify(data)+'\n'
    check(Buffer.byteLength(json)<=studyLimit,'Study too large.')
    return [join(dir,name+'.json'),json]
  })
  await mkdir(dir,{mode:0o700})
  for(const [path,text] of outputs) await writeFile(path,text,{flag:'wx',mode:0o600})
}

const read=path=>load(path,studyLimit)
async function main([op,...args]) {
  if(['demo','demo4'].includes(op) && args.length===1) {
    const four=op==='demo4'
    const example=name=>new URL('examples/'+name+'.json',import.meta.url)
    const file=example(four?'study-four':'study')
    return main(['prepare',await freeze(await read(file)),file,args[0],
      ...['trial','gallery','train',...(four?['bridge']:[])].map(name=>example('cases/'+name))])
  }
  if(op==='freeze' && args.length===1) return {pin:await freeze(await read(args[0]))}
  const [pin,path,dir,...files]=args
  check(pin && path && dir && files.length<=12)
  const data=await read(path)
  check(pin===await hash(data),'Wrong study edition.')
  if(op==='prepare') {
    const {packets,key}=await issue(data,pin,await Promise.all(files.map(file=>load(file))))
    await save(dir,{'private-key':key,...Object.fromEntries(packets.map((p,i)=>['tasks-'+(i+1),p]))})
    const forcedHoldDrafts=data.cases.filter(c=>c.inputs.evidence!=='available').length
    return {pin,privateKeyPin:await hash(key),assigned:key.links.length,forcedHoldDrafts,
      mixedBlock:packets.length===4?forcedHoldDrafts%4!==0:null,
      unavailable:packets.flatMap(p=>p.items).filter(i=>i.unavailable).length}
  }
  if(op==='blind' && files.length<=4) {
    const {grade,second,index}=await blind(data,await Promise.all(files.map(read)))
    await save(dir,{'private-index':index,'grade-1':grade,'grade-2':second})
    return {privateIndexPin:await hash(index),assigned:index.attempts.length,readyToGrade:grade.items.length}
  }
  if(op==='adjudicate' && files.length===2) {
    const sheet=await adjudicate(data,await read(files[0]),await read(files[1]))
    if(!sheet.items.length) return {disagreements:0,sheetCreated:false}
    await save(dir,{'grade-resolution':sheet})
    return {disagreements:sheet.items.length,sheetCreated:true}
  }
  if(op==='report' && [1,2].includes(files.length)) {
    return report(data,await read(dir),await read(files[0]),files[1]?await read(files[1]):undefined)
  }
  throw new Error()
}

main(process.argv.slice(2)).then(out=>process.stdout.write(JSON.stringify(out,null,2)+'\n')).catch(e=>{
  const safe=[
    'Frozen inputs or labels changed.','Wrong study edition.','Study too large.',
    'Choose a new output directory.','Expected one local recording per available input.',
    'Recording outside the frozen roster.','Select the words to withhold for each four-condition draft.',
    'Use four, eight or twelve drafts for version 2 or three, six or nine for version 1.',
    'A draft occurs more than once.','A prospective draft matches an exposed example.','Shorten the references to fit the grading files.','Shorten the inputs to fit the assignment key.',
    'Duplicate submission.','Submission is stale, reordered or damaged.','Submission belongs to another study.',
    'Resolve disputed grades with adjudicate before opening the prospective report.',
    'Grade contradicts decision type.','Duplicate or substituted grade.'
  ]
  const error=safe.includes(e.message)?e.message:e.code==='EEXIST'?'Choose a new output directory. Existing files were not replaced.':
    'Study rejected. Check the command, pins, file roles, roster and completeness. See docs/STUDY.md.'
  process.stderr.write(JSON.stringify({error,requestId:randomUUID()})+'\n')
  process.exitCode=1
})
