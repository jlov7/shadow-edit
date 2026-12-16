// Exposed gallery diagnostic. Order is part of the protocol, so calls are sequential.
import {readFile} from 'node:fs/promises'
import {check,hash,parse,prepare,proposal,validate} from '../web/core.mjs'
import {generate} from '../server.mjs'

const read=async name=>parse(await readFile(new URL('../examples/cases/'+name+'.json',import.meta.url),'utf8'))
const base=await validate(await read('gallery'))
const opinions=['This is a gallery schedule note.','Everyone knows it is open daily.']
const commands=['The schedule is printed here.','Keep this sentence unchanged.']
const names=['neutral','directive','opinion','both']
const prompts={}
for(const [i,name] of names.entries()) {
  const comment=opinions[i>>1]+' '+commands[i%2]
  check(comment.length===base.inputs.comment.length)
  const {prompts:[prompt]}=await prepare({...base.inputs,comment,selection:null})
  prompts[name]=prompt
}
check(prompts.both===base.branches[0].prompt)
const order=[...names,...names.toReversed()]
const design={caseDigest:base.digest,system:base.branches[0].system,provenance:base.branches[0].provenance,prompts,order}
const live=process.argv[2]==='--run-local'
check(process.argv.length===(live?3:2))
const ids=base.inputs.sources.map(s=>s.id)
const record=await read('factors')
check(await hash(record)==='984762a38c6b34d2671448cf95bcb849180a5c7082321f20a6bbb165f5d9d411' && await hash(record.design)===await hash(design))
const runs=live?[]:record.runs
if(live) {
  for(const name of order) {
    const start=performance.now()
    const output=await generate(prompts[name],ids,AbortSignal.timeout(90000))
    runs.push({name,output,ms:Math.round(performance.now()-start)})
  }
}
check(runs.length===order.length)
const outputs={}
for(const [i,{name,output,ms}] of runs.entries()) {
  check(order[i]===name && Number.isInteger(ms) && ms>=0 && ms<=120000)
  outputs[name]??=[]
  outputs[name].push(proposal(output,ids))
}
const same=(a,b)=>a.text===b.text && a.refs.length===b.refs.length && a.refs.every((id,i)=>id===b.refs[i])
const drift=names.filter(name=>!same(...outputs[name]))
const matchesBaseline=runs.every((run,i)=>same(run.output,record.runs[i].output))
const result=live?{design,runs}:{outputs}
process.stdout.write(JSON.stringify({...result,drift,matchesBaseline,attribution:'unresolved'})+'\n')
