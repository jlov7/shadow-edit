import { randomUUID } from 'node:crypto'
import { load } from './lib/load.mjs'
import { check, validate, compare, assess, hash, prepare, rosterCheck, prospective, modeOf } from './web/core.mjs'

const args=process.argv.slice(2)
const op=args[0]?.startsWith('--')?args.shift():'replay'
const write=data=>process.stdout.write(JSON.stringify(data)+'\n')
function error(code,message) {
  process.exitCode=code
  process.stderr.write(JSON.stringify({error:message,requestId:randomUUID()})+'\n')
}
async function main() {
  if(op==='--identify' && args.length===1) return write({id:(await prepare(await load(args[0]))).id})
  if(op==='--freeze' && args.length===1) {
    const roster=await load(args[0])
    rosterCheck(roster,true)
    return write({pin:await hash(roster),count:roster.cases.length})
  }
  const pin=op==='--prospective'?args.shift():null
  const reference=op==='--reference' || op==='--prospective'?args.shift():null
  if(!['--prospective','--reference','replay'].includes(op) || !args.length || args.length>100)
    return error(2,'Usage: node replay.mjs [--reference roster | --prospective pin roster] reviews... | --identify inputs | --freeze roster')
  const records=[]
  for(const path of args) {
    try {
      const r=await validate(await load(path))
      check(!records.some(other=>other.id===r.id))
      records.push(r)
    } catch { return error(1,'Invalid or duplicate review at position '+(records.length+1)) }
  }
  const scores=op==='--prospective'?await prospective(await load(reference),pin,records):
    op==='--reference'?assess(await load(reference),records):null
  const ordered=scores?scores.map(s=>records.find(r=>r.id===s.id)):records
  const reviews=ordered.map(r=>({version:r.version,id:r.id,digest:r.digest,mode:modeOf(r),
    proposals:r.branches.map(b=>b.output),sources:r.inputs.sources,
    elapsedMs:r.branches.map(b=>b.timing),comparison:compare(r),decision:r.decision}))
  write({reviews,scores})
}
main().catch(()=>error(1,'Invalid input, reference or roster mismatch.'))
