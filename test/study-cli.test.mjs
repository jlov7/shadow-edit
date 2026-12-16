import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdir,mkdtemp,rm,readFile,writeFile} from 'node:fs/promises'
import {hash} from '../web/core.mjs'
import {submission} from '../web/study-core.mjs'

test('offline files from freeze through blinded adjudication, with safe failures',async()=>{
  await mkdir('.scratch',{recursive:true})
  const root=await mkdtemp('.scratch/cli-')
  const read=async name=>JSON.parse(await readFile(root+'/'+name+'.json','utf8'))
  const save=async(name,obj)=>{
    const path=root+'/'+name+'.json'
    await writeFile(path,JSON.stringify(obj))
    return path
  }
  function cli(args,status=0,cwd=process.cwd()) {
    const run=spawnSync(process.execPath,[process.cwd()+'/study.mjs',...args],{cwd,encoding:'utf8',timeout:5000})
    assert.equal(run.status,status,run.stderr)
    if(status) {
      assert.equal(run.stdout,'')
      assert.ok(JSON.parse(run.stderr).requestId)
    } else return JSON.parse(run.stdout)
  }
  try {
    const four=cli(['demo4','four'],0,root)
    assert.equal(four.assigned,16)
    assert.equal(four.mixedBlock,false)
    const mixed=JSON.parse(await readFile('examples/study-four.json','utf8'))
    mixed.cases[0].inputs.evidence='conflict'
    const file=await save('mixed',mixed)
    const partial=cli(['prepare',cli(['freeze',file]).pin,file,root+'/partial-block'])
    assert.equal(partial.mixedBlock,true)
    assert.equal(partial.forcedHoldDrafts,1)
    const fourFiles=[]
    for(let i=1;i<=4;i++) {
      const task=await read('four/tasks-'+i)
      const result=await submission(task,task.items.map(()=>({
        status:'hold',refs:[],visibleMs:1,elapsedMs:3,text:null,changes:0
      })))
      fourFiles.push(await save('answer-'+i,result))
    }
    const fourGrade=cli(['blind',four.privateKeyPin,root+'/four/private-key.json',root+'/sheets',...fourFiles])
    const fourScores=[]
    for(const i of [1,2]) {
      const sheet=await read('sheets/grade-'+i)
      const scores=sheet.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:true}))
      fourScores.push(await save('scores-'+i,{scores,sheet:await hash(sheet)}))
    }
    const fourReport=cli(['report',fourGrade.privateIndexPin,root+'/sheets/private-index.json',...fourScores])
    assert.equal(fourReport.completeDrafts,4)
    assert.equal(fourReport.attempts.length,16)
    assert.equal(fourReport.totals.full.falseStop,4)
    assert.equal(fourReport.agreement.falseStop.agreed,16)
    assert.equal(fourReport.decision,'HOLD')
    const design='examples/study.json'
    const {pin}=cli(['freeze',design])
    const files=['trial','train','gallery'].map(n=>'examples/cases/'+n+'.json')
    const prepare=['prepare',pin,design,root+'/batch',...files]
    const {privateKeyPin}=cli(prepare)
    cli(prepare,1)
    const packet=await read('batch/tasks-1')
    const response=await submission(packet,packet.items.map(()=>({
      status:'hold',refs:[],visibleMs:1,elapsedMs:3,text:null,changes:0
    })))
    const answers=await save('response',response)
    const blind=['blind',privateKeyPin,root+'/batch/private-key.json',root+'/blind']
    cli([...blind,answers,answers],1)
    const {privateIndexPin,readyToGrade}=cli([...blind,answers])
    assert.equal(readyToGrade,3)
    const sheet=await read('blind/grade-1')
    const scores=sheet.items.map(({id})=>({id,unsupported:false,lost:false,falseStop:false}))
    const one=await save('one',{sheet:await hash(sheet),scores})
    scores[0].falseStop=true
    const two=await save('two',{sheet:await hash(await read('blind/grade-2')),scores})
    const index=[privateIndexPin,root+'/blind/private-index.json']
    const same=await save('agree',{sheet:await hash(await read('blind/grade-2')),scores:(await read('one')).scores})
    assert.deepEqual(cli(['adjudicate',...index,root+'/none',one,same]),{disagreements:0,sheetCreated:false})
    const report=['report',...index,one,two]
    assert.equal(cli(report).disagreements.length,1)
    const prospective={...await read('blind/private-index'),purpose:'prospective'}
    const privatePin=await hash(prospective)
    const prospectivePath=await save('prospective',prospective)
    cli(['report',privatePin,prospectivePath,one,two],1)
    assert.equal(cli(['report',privatePin,prospectivePath,one,same]).disagreements.length,0)
    cli(['adjudicate',...index,root+'/conflict',one,two])
    const disputed=await read('conflict/grade-resolution')
    assert.deepEqual(disputed.items,[sheet.items[0]])
    const resolution=await save('three',{sheet:await hash(disputed),scores:[scores[0]]})
    const result=cli([...report,resolution])
    assert.equal(result.resolved,1)
    assert.equal(cli(['report',privatePin,prospectivePath,one,two,resolution]).resolved,1)
    assert.equal(result.attempts.filter(a=>a.status==='missing').length,6)
    assert.equal(result.completeDrafts,0)
    assert.equal(result.decision,'HOLD')
    cli(['report',pin,index[1],one,two],1)
    cli(['freeze',await save('oversize','a'.repeat(1048576))],1)
  } finally { await rm(root,{recursive:true}) }
})
