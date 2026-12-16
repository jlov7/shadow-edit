import { createServer } from '../server.mjs'
import { pair, compare, check, proposal } from '../web/core.mjs'
import { example } from '../web/example.mjs'

const server=createServer()
server.listen(0,'127.0.0.1',async()=>{
  const origin='http://127.0.0.1:'+server.address().port
  async function run(index) {
    const start=performance.now()
    const res=await fetch(origin+'/suggest',{method:'POST',headers:{origin,'content-type':'application/json','x-shadow-edit':'1'},
      body:JSON.stringify({inputs:example,index}),signal:AbortSignal.timeout(95000)})
    const body=await res.json()
    check(res.ok,body.error+' '+body.requestId)
    return {output:proposal(body,['S1']),ms:Math.round(performance.now()-start)}
  }
  try {
    const timed=await Promise.all([run(0),run(1)])
    const repeat=await run(0)
    timed.push(repeat)
    const review=await pair(example,'local',timed.map(x=>x.output),'Synthetic trial',timed.map(x=>x.ms))
    process.stdout.write(JSON.stringify({synthetic:true,review,comparison:compare(review),repeat})+'\n')
  } catch(e) { process.stderr.write(e.message+'\n'); process.exitCode=1 }
  finally {server.close()}
})
