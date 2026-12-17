import {randomBytes, randomInt} from 'node:crypto'
import {check, shape, hash, prepare, validate, compare, field, modeOf} from '../web/core.mjs'
import {id as identifier, studyLimit, applicable, rubric, whole, checkPacket, submission, issues, scoreCheck, checkSheet} from '../web/study-core.mjs'
import {load} from './load.mjs'

const normal=s=>s.replace(/\p{Default_Ignorable_Code_Point}/gu,'').normalize('NFC').toLowerCase().trim().replace(/\s+/gu,' ')
async function knownDrafts() {
  const paths=['trial','invalid-stale','cases/trial','cases/gallery','cases/train','cases/bridge','cases/drift']
  const files=await Promise.all(paths.map(name=>load(new URL('../examples/'+name+'.json',import.meta.url))))
  return new Set(['The pool opens at dawn.','All six archives opened.','Six archives opened.',
    'The class starts at noon.','Noon.','Not all sites responded.','The west branch closes at six','The library is not open.',
    'The treatment may help. It did not reduce delays.',...files.map(file=>file.inputs.original)].map(normal))
}

const opaque=()=>randomBytes(32).toString('hex')
const arms=['source','single','paired']
const fourArms=['source','full','single','paired']
function shuffled(values) {
  const result=values.slice()
  for(let i=result.length-1;i>0;i--) {
    const j=randomInt(i+1)
    ;[result[i],result[j]]=[result[j],result[i]]
  }
  return result
}

export async function freeze(design) {
  shape(design,['type','purpose','seconds','cases'])
  const four=design.type==='shadow-design/2'
  check((four || design.type==='shadow-design/1') && ['development','prospective'].includes(design.purpose))
  whole(design.seconds,1800,10)
  check(Array.isArray(design.cases) && (four?[4,8,12]:[3,6,9]).includes(design.cases.length),'Use four, eight or twelve drafts for version 2 or three, six or nine for version 1.')
  const drafts=new Set(), originals=new Set(), exposed=design.purpose==='prospective'?await knownDrafts():new Set()
  const designBytes=Buffer.byteLength(JSON.stringify(design))
  let keyBytes=designBytes+2048
  for(const row of design.cases) {
    shape(row,['draft','inputs','required','unknowns','allowed'])
    field(row.draft,64,'draft ID')
    const {prompts}=await prepare(row.inputs)
    // One prompt-sized copy per reader, five possible outputs in a four-arm
    // block and extra comment fields in the paired view. Reserve space for links.
    if(four) keyBytes+=4*Buffer.byteLength(prompts[0])+5*2048+4096+
      Buffer.byteLength(JSON.stringify(row.inputs.selection))+Buffer.byteLength(JSON.stringify(row.inputs.comment))
    check(!four || row.inputs.evidence!=='available' || row.inputs.selection,'Select the words to withhold for each four-condition draft.')
    rubric(row)
    const original=normal(row.inputs.original)
    const draft=row.draft.trim()
    check(!exposed.has(original),'A prospective draft matches an exposed example.')
    check(!drafts.has(draft) && !originals.has(original),'A draft occurs more than once.')
    drafts.add(draft)
    originals.add(original)
  }
  // Each grader can receive one reference copy per condition. Reserve up to
  // 1,920 UTF-8 bytes for each answer plus IDs, citations and index rows.
  check(keyBytes<=studyLimit,'Shorten the inputs to fit the assignment key.')
  const perCopy=designBytes+4096*design.cases.length
  check((four?4:3)*perCopy+2048<=studyLimit,'Shorten the references to fit the grading files.')
  return hash(design)
}

export async function issue(design,pin,records) {
  check(await freeze(design)===pin,'Frozen inputs or labels changed.')
  const byId=new Map()
  for(const file of records) {
    const r=await validate(file)
    check(r.version===2 && modeOf(r)==='local' && !byId.has(r.id),'Expected one local recording per available input.')
    byId.set(r.id,r)
  }
  const cases=[]
  for(const entry of design.cases) {
    const {id,retained}=await prepare(entry.inputs)
    const record=byId.get(id)
    byId.delete(id)
    cases.push({entry,retained,record})
  }
  check(!byId.size,'Recording outside the frozen roster.')
  const four=design.type==='shadow-design/2'
  const conditions=four?fourArms:arms
  const width=conditions.length
  const packets=conditions.map(()=>({type:four?'shadow-tasks/3':'shadow-tasks/1',seconds:design.seconds,items:[]}))
  const links=[]
  // Keep complete blocks of eligible drafts intact. Only the boundary block
  // can mix mandatory holds with drafts on which suggestions are possible.
  const strata=four?[...shuffled(cases.filter(c=>c.entry.inputs.evidence==='available')),
    ...shuffled(cases.filter(c=>c.entry.inputs.evidence!=='available'))]:shuffled(cases)
  const blocks=[]
  for(let i=0;i<strata.length;i+=width) blocks.push(strata.slice(i,i+width))
  for(const [blockIndex,block] of shuffled(blocks).entries()) {
    const offset=blockIndex*width
    // Alternate within the shuffled strata before randomizing display positions.
    // A coin toss assigns the extra presentation when a stratum has odd size.
    const parity=randomInt(2)
    const withheldFirst=new Set(block.filter((_,i)=>i%2===parity))
    const order=shuffled(block)
    const labels=shuffled(conditions)
    const reviewers=shuffled(conditions.map((_,i)=>i))
    for(let r=0;r<width;r++) for(let p=0;p<width;p++) {
      // Version 2 uses a Williams square. Draft order is shared within the
      // block, so draft and position effects cannot be estimated separately.
      const itemCase=order[four?p:(r+p)%3]
      const {entry,retained,record}=itemCase
      const arm=labels[four?(reviewers[r]+[0,1,3,2][p])%4:(2*r+p)%3]
      const {original,sources,evidence,selection,comment}=entry.inputs
      const needsModel=evidence==='available' && arm!=='source'
      const unavailable=needsModel && !record
      const roles=!needsModel || unavailable?[]:arm==='full'?['full']:arm==='single'?['withheld']:
        four && withheldFirst.has(itemCase)?['withheld','full']:['full','withheld']
      const branches=roles.map(role=>record.branches[role==='full'?0:1])
      const proposals=branches.map(b=>b.output)
      const paired=roles.length===2
      const item={id:opaque(),original,sources,evidence,proposals,unavailable}
      if(four) item.comment=comment
      if(!four || paired) Object.assign(item,{retained,withheld:paired?selection?.text ?? '':null})
      if(four && paired) Object.assign(item,{selection,roles,repeat:record.branches[2].output})
      packets[r].items.push(item)
      links.push({id:item.id,draft:entry.draft,arm,record:record?.digest ?? null,
        requestMs:unavailable?null:branches.map(b=>b.timing),reviewer:r+1,position:offset+p+1,
        pairOrder:paired?roles:null,identicalInputs:!selection,repeatMs:record?.branches[2].timing ?? null,
        repeatStatus:record?compare(record).control.status:'not-run'})
    }
  }
  for(const packet of packets) {
    packet.digest=await hash(packet)
    await checkPacket(packet)
  }
  return {packets,key:{design,pin,links,packets}}
}

export async function blind(key,files) {
  check(await freeze(key.design)===key.pin)
  const pending=new Map()
  for(const file of files) {
    check(!pending.has(file.packet),'Duplicate submission.')
    pending.set(file.packet,file)
  }
  const items=[],attempts=[]
  for(const packet of key.packets) {
    await checkPacket(packet)
    const file=pending.get(packet.digest)
    pending.delete(packet.digest)
    if(file) {
      check(Array.isArray(file.answers))
      const rebuilt=await submission(packet,file.answers.map(({id,...answer})=>answer))
      check(await hash(rebuilt)===await hash(file),'Submission is stale, reordered or damaged.')
    }
    for(const [i,item] of packet.items.entries()) {
      const link=key.links.find(l=>l.id===item.id)
      const answer=file?.answers[i]
      const status=item.unavailable?'unavailable':answer?.status ?? 'missing'
      const attempt={draft:link.draft,arm:link.arm,status,evidence:item.evidence,requestMs:link.requestMs,elapsedMs:answer?.elapsedMs ?? null,
        visibleMs:answer?.visibleMs ?? null,changes:answer?.changes ?? null,gradeId:null}
      if(link.reviewer) {
        const {reviewer,position,record,repeatStatus,repeatMs,identicalInputs,pairOrder}=link
        attempt.audit={reviewer,position,record,repeatStatus,repeatMs,identicalInputs,pairOrder,deadlineMs:packet.seconds*1000}
      }
      attempts.push(attempt)
      if(item.evidence!=='available' || !['edit','hold'].includes(status)) continue
      const {required,unknowns,allowed,inputs}=key.design.cases.find(c=>c.draft===link.draft)
      const {original,sources,evidence}=item
      const {retained}=await prepare(inputs)
      const id=opaque()
      attempt.gradeId=id
      items.push({id,original,sources,evidence,retained,required,unknowns,allowed,text:answer.text,refs:answer.refs})
    }
  }
  check(!pending.size,'Submission belongs to another study.')
  const next=()=>checkSheet({type:'shadow-grading/1',token:opaque(),items:shuffled(items)})
  const grade=await next(), second=await next()
  const index={pin:key.pin,purpose:key.design.purpose,key:await hash(key),submissions:files.map(f=>f.digest),
    attempts,items:grade.items,sheet:await hash(grade),second:await hash(second)}
  return {grade,second,index}
}

function gradeMap(file,expected,identifiers) {
  shape(file,['sheet','scores'])
  check(file.sheet===expected && Array.isArray(file.scores) && file.scores.length===identifiers.length)
  const result=new Map()
  for(const score of file.scores) {
    scoreCheck(score)
    check(identifiers.includes(score.id) && !result.has(score.id),'Duplicate or substituted grade.')
    result.set(score.id,score)
  }
  return result
}

function checkTiming(row) {
  const {elapsedMs,visibleMs,changes,status,requestMs,audit}=row
  if(status==='missing' || (status==='unavailable' && elapsedMs===null)) {
    check(elapsedMs===null && visibleMs===null && changes===null)
  } else {
    whole(elapsedMs,86400000,status==='unavailable'?0:1)
    whole(visibleMs,elapsedMs)
    whole(changes,100000)
    if(status==='unavailable') check(!elapsedMs && !changes)
    if(audit) check((elapsedMs>=audit.deadlineMs)===(status==='timeout'))
  }
  if(status==='unavailable') check(requestMs===null)
  else {
    const expected=row.arm==='source' || row.evidence!=='available'?0:row.arm==='paired'?2:1
    check(Array.isArray(requestMs) && (requestMs.length===expected || (!audit && row.evidence!=='available')))
    for(const ms of requestMs) if(ms!==null) whole(ms,120000)
  }
}

function compareGrades(index,first,second) {
  shape(index,['pin','purpose','key','submissions','attempts','items','sheet','second'])
  for(const value of [index.pin,index.key,index.sheet,index.second]) identifier(value)
  check(index.sheet!==index.second && ['development','prospective'].includes(index.purpose))
  check(Array.isArray(index.attempts) && [9,16,18,27,32,48].includes(index.attempts.length))
  const conditions=[16,32,48].includes(index.attempts.length)?fourArms:arms
  const byDraft=new Map(),slots=new Set()
  const audited=Object.hasOwn(index.attempts[0],'audit')
  check(audited || conditions===arms)
  for(const row of index.attempts) {
    check(Object.hasOwn(row,'audit')===audited && (!audited || row.audit))
    field(row.draft,64,'draft ID')
    shape(row,[...('audit' in row?['audit']:[]),'draft','arm','status','evidence','requestMs','elapsedMs','visibleMs','changes','gradeId'])
    if(row.audit) {
      const audit=row.audit
      shape(audit,['reviewer','position','record','repeatStatus','repeatMs','identicalInputs','pairOrder','deadlineMs'])
      whole(audit.deadlineMs,1800000,10000)
      whole(audit.reviewer,conditions.length,1)
      whole(audit.position,index.attempts.length/conditions.length,1)
      const slot=audit.reviewer+'-'+audit.position
      check(!slots.has(slot) && audit.deadlineMs===index.attempts[0].audit.deadlineMs)
      slots.add(slot)
      const first=index.attempts.find(t=>t.draft===row.draft).audit
      for(const key of ['record','identicalInputs','repeatMs','repeatStatus']) check(audit[key]===first[key])
      const needsPair=row.arm==='paired' && row.evidence==='available' && row.status!=='unavailable'
      check((audit.pairOrder!==null)===needsPair)
      check((audit.record===null)===(audit.repeatStatus==='not-run'))
      if(row.arm!=='source' && row.evidence==='available') check((row.status==='unavailable')===(audit.record===null))
      if(audit.record!==null) identifier(audit.record)
      if(audit.repeatMs!==null) {
        check(audit.record!==null)
        whole(audit.repeatMs,120000)
      }
      check(['not-run','matched','varied'].includes(audit.repeatStatus) && typeof audit.identicalInputs==='boolean')
      check(audit.pairOrder===null || (Array.isArray(audit.pairOrder) && audit.pairOrder.length===2 &&
        audit.pairOrder.includes('full') && audit.pairOrder.includes('withheld')))
    }
    check(['edit','hold','missing','timeout','unavailable'].includes(row.status))
    check(conditions.includes(row.arm) && ['available','missing','conflict'].includes(row.evidence))
    check(row.evidence==='available' || row.status!=='edit')
    checkTiming(row)
    check(index.attempts.every(t=>t.draft!==row.draft || t.evidence===row.evidence))
    const seen=byDraft.get(row.draft) ?? new Set()
    check(!seen.has(row.arm))
    seen.add(row.arm)
    byDraft.set(row.draft,seen)
    if(['edit','hold'].includes(row.status) && (row.evidence==='available' || !row.audit)) identifier(row.gradeId)
    else check(row.gradeId===null)
  }
  check(byDraft.size*conditions.length===index.attempts.length)
  const ids=index.attempts.map(t=>t.gradeId).filter(Boolean)
  check(new Set(ids).size===ids.length && ids.length===index.items.length)
  check(ids.every(id=>index.items.some(item=>item.id===id)))
  const a=gradeMap(first,index.sheet,ids), b=gradeMap(second,index.second,ids)
  for(const row of index.attempts) {
    if(!row.gradeId) continue
    const item=index.items.find(i=>i.id===row.gradeId)
    check(item.evidence===row.evidence && (item.text===null)===(row.status==='hold'))
    for(const key of issues) if(!applicable(item,key)) {
      check(!a.get(row.gradeId)[key] && !b.get(row.gradeId)[key],'Grade contradicts decision type.')
    }
  }
  const disagreements=ids.filter(id=>issues.some(k=>a.get(id)[k]!==b.get(id)[k]))
  return {a,b,disagreements,conditions}
}

async function resolutionSheet(index,first,second,disagreements) {
  const token=await hash({first,second})
  const items=index.items.filter(item=>disagreements.includes(item.id))
  return checkSheet({type:'shadow-grading/1',token,items})
}

export async function adjudicate(index,first,second) {
  const {disagreements}=compareGrades(index,first,second)
  return resolutionSheet(index,first,second,disagreements)
}

export async function report(index,first,second,resolutions) {
  const {a,b,disagreements,conditions}=compareGrades(index,first,second)
  const sheet=await resolutionSheet(index,first,second,disagreements)
  check(index.purpose!=='prospective' || !disagreements.length || resolutions!==undefined,
    'Resolve disputed grades with adjudicate before opening the prospective report.')
  const resolved=resolutions===undefined?new Map():gradeMap(resolutions,await hash(sheet),disagreements)
  for(const item of sheet.items) if(resolved.has(item.id)) {
    for(const key of issues) check(applicable(item,key) || !resolved.get(item.id)[key])
  }
  const grades=new Map()
  for(const [id,initial] of a) {
    if(disagreements.includes(id) && !resolved.has(id)) continue
    const grade={...initial}
    for(const key of issues) {
      if(initial[key]!==b.get(id)[key]) grade[key]=resolved.get(id)[key]
    }
    grades.set(id,grade)
  }
  const rows=index.attempts.map(t=>({...t,grade:grades.get(t.gradeId) ?? null}))
  const drafts=[...new Set(rows.map(t=>t.draft))]
  const eligible=rows.filter(t=>t.evidence==='available')
  const forcedHoldDrafts=drafts.length-eligible.length/conditions.length
  const groups=drafts.map(d=>eligible.filter(t=>t.draft===d)).filter(group=>group.length===conditions.length)
  const complete=groups.filter(group=>group.every(t=>t.grade))
  const totals={}
  const count=(arr,fn)=>arr.filter(fn).length
  const sum=(arr,key)=>arr.reduce((n,x)=>n+(x[key] ?? 0),0)
  for(const arm of conditions) {
    const set=rows.filter(t=>t.arm===arm)
    const usable=set.filter(t=>t.evidence==='available')
    totals[arm]={assigned:set.length,eligible:usable.length,graded:count(usable,t=>t.grade),
      forcedHolds:count(set,t=>t.status==='hold' && t.evidence!=='available'),elapsedMs:sum(set,'elapsedMs'),
      visibleMs:sum(set,'visibleMs'),changes:sum(set,'changes')}
    const timed=usable.filter(t=>t.audit && ['edit','hold','timeout'].includes(t.status))
    totals[arm].timed=timed.length
    totals[arm].eligibleTimeout=count(usable,t=>t.status==='timeout')
    totals[arm].eligibleMissing=count(usable,t=>t.status==='missing')
    totals[arm].eligibleVisibleMs=timed.length?
      timed.reduce((n,t)=>n+Math.min(t.visibleMs,t.audit.deadlineMs),0):null
    totals[arm].eligibleChanges=timed.length?sum(timed,'changes'):null
    totals[arm].eligibleElapsedMs=timed.length?
      timed.reduce((n,t)=>n+Math.min(t.elapsedMs,t.audit.deadlineMs),0):null
    for(const status of ['edit','hold','timeout','missing','unavailable']) totals[arm][status]=count(set,t=>t.status===status)
    for(const issue of issues) totals[arm][issue]=count(usable,t=>t.grade?.[issue])
  }
  const agreement={}
  function known(t,issue) {
    if(t.grade) return t.grade[issue]
    if(!t.gradeId) return null
    const x=a.get(t.gradeId)[issue]
    return x===b.get(t.gradeId)[issue]?x:null
  }
  for(const issue of issues) {
    const applicableRows=eligible.filter(t=>t.gradeId && (issue==='lost' ||
      (issue==='unsupported'?t.status==='edit':t.status==='hold')))
    const agreed=count(applicableRows,t=>a.get(t.gradeId)[issue]===b.get(t.gradeId)[issue])
    const votes=(x,y)=>count(applicableRows,t=>a.get(t.gradeId)[issue]===x && b.get(t.gradeId)[issue]===y)
    agreement[issue]={applicable:applicableRows.length,agreed,disagreed:applicableRows.length-agreed,
      bothYes:votes(true,true),bothNo:votes(false,false),firstOnly:votes(true,false),secondOnly:votes(false,true)}
  }
  const timed=t=>t.audit && ['edit','hold','timeout'].includes(t.status)
  const capped=t=>Math.min(t.elapsedMs,t.audit.deadlineMs)
  function comparePairs(target,control,kind) {
    const pairs=[],excluded=[]
    for(const group of groups) {
      const pair=[target,control].map(arm=>group.find(t=>t.arm===arm))
      const required=kind==='complete'?group:pair
      const reasons=required.filter(t=>kind==='time'?!timed(t):!t.grade).map(t=>({
        arm:t.arm,reason:kind==='time'?(t.audit?t.status:'no timing audit'):t.gradeId?'dispute':t.status
      }))
      if(reasons.length) excluded.push({draft:group[0].draft,reasons})
      else pairs.push(pair)
    }
    const balance=key=>pairs.length && pairs.every(([p,c])=>p.audit?.[key] && c.audit?.[key])?
      pairs.map(([p])=>p.audit[key]).sort().join()===pairs.map(([,c])=>c.audit[key]).sort().join():null
    const metrics={eligibleDrafts:groups.length,drafts:pairs.length,draftIds:pairs.map(([p])=>p.draft),excluded,
      reviewerBalanced:balance('reviewer'),positionBalanced:balance('position')}
    if(target==='paired' && conditions===fourArms) metrics.pairOrderCounts={
      fullFirst:count(pairs,([p])=>p.audit.pairOrder[0]==='full'),
      withheldFirst:count(pairs,([p])=>p.audit.pairOrder[0]==='withheld')
    }
    if(kind==='time') return {...metrics,
      [target==='paired'?'pairedTimeouts':'targetTimeouts']:count(pairs,([p])=>p.status==='timeout'),controlTimeouts:count(pairs,([,c])=>c.status==='timeout'),
      elapsedDeltaMs:pairs.length?pairs.reduce((sum,[p,c])=>sum+capped(p)-capped(c),0):null}
    for(const issue of issues) {
      const fewer=count(pairs,([p,c])=>!p.grade[issue] && c.grade[issue])
      const more=count(pairs,([p,c])=>p.grade[issue] && !c.grade[issue])
      metrics[issue]={fewer,more,tied:pairs.length-fewer-more}
    }
    metrics.elapsedDeltaMs=pairs.length?pairs.reduce((sum,[p,c])=>sum+p.elapsedMs-c.elapsedMs,0):null
    return metrics
  }
  const paired={}, availablePairs={}, bounds={}, timedPairs={}, controlPairs={}
  const controls=conditions.filter(arm=>arm!=='paired')
  function errorBounds(target,control) {
    const result={eligibleDrafts:groups.length}
    for(const issue of issues) {
      const range=arm=>{
        const values=eligible.filter(t=>t.arm===arm).map(t=>known(t,issue))
        return [count(values,v=>v===true),count(values,v=>v!==false)]
      }
      const [cMin,cMax]=range(control), [pMin,pMax]=range(target)
      result[issue]=groups.length?[cMin-pMax,cMax-pMin]:null
    }
    return result
  }
  const controlBounds={},controlTimedPairs={},controlAvailablePairs={}
  for(const [i,target] of controls.entries()) for(const control of controls.slice(0,i)) {
    const key=target+'Vs'+control[0].toUpperCase()+control.slice(1)
    controlPairs[key]=comparePairs(target,control,'complete')
    controlAvailablePairs[key]=comparePairs(target,control,'available')
    controlTimedPairs[key]=comparePairs(target,control,'time')
    controlBounds[key]=errorBounds(target,control)
  }
  for(const control of controls) {
    timedPairs[control]=comparePairs('paired',control,'time')
    paired[control]=comparePairs('paired',control,'complete')
    availablePairs[control]=comparePairs('paired',control,'available')
    bounds[control]=errorBounds('paired',control)
  }
  const limits=['Preparation, generation wall time and owner identity are not observed.','A small block does not qualify the method.']
  if(index.purpose==='development') limits.push('Development examples are excluded from qualification.')
  if(conditions.length===4 && forcedHoldDrafts%4) limits.push('Mandatory holds split a block. Eligible positions and reviewer assignments may be imbalanced.')
  if(forcedHoldDrafts) limits.push('Drafts requiring a hold are excluded from comparisons and bounds.')
  if(eligible.some(t=>t.status==='timeout')) limits.push('Graded timing excludes timeouts. Check timedPairs for deadline-capped comparisons.')
  if(conditions===arms) limits.push('Three-condition rehearsal. Comment exposure differs by condition.')
  if(eligible.some(t=>t.audit?.identicalInputs)) limits.push('At least one comparison has identical prompts.')
  const variedRepeatDrafts=[...new Set(eligible.filter(t=>t.audit?.repeatStatus==='varied').map(t=>t.draft))]
  if(variedRepeatDrafts.length) limits.push('The full-input repeat varied. Do not attribute the differences to the comment.')
  for(const [name,table] of Object.entries({paired,availablePairs,timedPairs,controlPairs,controlAvailablePairs,controlTimedPairs})) {
    const orderSkew=Object.keys(table).filter(k=>{
      const order=table[k].pairOrderCounts
      return order && order.fullFirst!==order.withheldFirst
    })
    if(orderSkew.length) limits.push(name+' has display order imbalance for '+orderSkew.join(', ')+'.')
    const skew=Object.keys(table).filter(k=>table[k].reviewerBalanced===false || table[k].positionBalanced===false)
    if(skew.length) limits.push(name+' has reviewer or position imbalance for '+skew.join(', ')+'.')
  }
  if(new Set(Object.values(availablePairs).map(m=>JSON.stringify(m.draftIds))).size>1)
    limits.push('Observed pairs cover different drafts across controls.')
  if(groups.length && !complete.length) limits.push('No draft has every condition graded, so paired and controlPairs are empty. Use availablePairs and bounds.')
  if(eligible.some(t=>!t.grade)) limits.push('Incomplete drafts or unresolved grades.')
  const gradePins=await Promise.all([first,second,...(resolutions?[resolutions]:[])].map(hash))
  return {decision:'HOLD',pin:index.pin,indexPin:await hash(index),gradePins,
    purpose:index.purpose,drafts:drafts.length,forcedHoldDrafts,completeDrafts:complete.length,
    totals,paired,availablePairs,timedPairs,controlPairs,controlBounds,controlTimedPairs,controlAvailablePairs,variedRepeatDrafts,bounds,agreement,disagreements,resolved:resolved.size,limits,attempts:rows}
}
