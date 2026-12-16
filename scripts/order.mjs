// Development diagnostic only. Sequential calls are the intervention.
import { readFile } from 'node:fs/promises'
import { generate } from '../server.mjs'
import { check, parse, prepare, validate, hash, proposal } from '../web/core.mjs'

const read=async name=>parse(await readFile(new URL('../examples/cases/'+name+'.json',import.meta.url),'utf8'))
const record=await validate(await read('gallery'))
const neutral='This is the gallery schedule section of the new visitor guide.'
check(neutral.length===record.inputs.comment.length)
const {prompts,ids}=await prepare(record.inputs)
const placebo=await prepare({...record.inputs,comment:neutral,selection:null})
const conditions={full:prompts[0],empty:prompts[1],neutral:placebo.prompts[0]}
const order=['full','empty','neutral','empty','full','neutral']
const design={caseDigest:record.digest,conditions,order,task:record.branches[0].system,provenance:record.branches[0].provenance}
const live=process.argv[2]==='--run-local'
check(process.argv.length===(live?3:2),'Run with no flags to replay, or --run-local for six synthetic calls.')
if(live) {
  const runs=[]
  for(const key of order) {
    const start=performance.now()
    const output=await generate(conditions[key],ids,AbortSignal.timeout(90000))
    runs.push({key,output,ms:Math.round(performance.now()-start)})
  }
  process.stdout.write(JSON.stringify({design,runs},null,2)+'\n')
} else {
  const log=await read('order')
  check(await hash(log)==='9c7e75f5f3b927046f705c0a9be6df0324edbf41405414da05879d5b32afbab3','Recorded order diagnostic changed.')
  check(await hash(log.design)===await hash(design) && log.runs.length===order.length)
  const byCondition={full:[],empty:[],neutral:[]}
  for(const [i,{key,output,ms}] of log.runs.entries()) {
    check(key===order[i] && Number.isInteger(ms) && ms>=0 && ms<=120000)
    byCondition[key].push(await hash(proposal(output,ids)))
  }
  const drift=Object.keys(byCondition).filter(key=>byCondition[key][0]!==byCondition[key][1])
  const placeboDiffers=byCondition.neutral.some((v,i)=>v!==byCondition.empty[i])
  const fullDiffers=byCondition.full.map((v,i)=>v!==byCondition.empty[i])
  process.stdout.write(JSON.stringify({digest:await hash(log),drift,placeboDiffers,fullDiffers,attribution:'unresolved'})+'\n')
}
