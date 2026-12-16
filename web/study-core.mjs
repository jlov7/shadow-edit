import { check, shape, field, prepare, proposal, citations, hash } from './core.mjs'

export const studyLimit=1048576
export const issues=['unsupported','lost','falseStop']

export function id(value) {
  check(typeof value==='string' && /^[a-f0-9]{64}$/.test(value),'Invalid study identifier.')
}
export function whole(n,max,min=0) {
  check(Number.isSafeInteger(n) && n>=min && n<=max,'Invalid count or duration.')
}
export function rubric(item) {
  for(const key of ['required','unknowns','allowed']) {
    const list=item[key]
    check(Array.isArray(list) && list.length<=12 && (list.length || key==='unknowns'))
    for(const value of list) field(value,640,key)
  }
}
async function context(item) {
  field(item.retained,1024,'retained comment',true)
  const {original,sources,evidence}=item
  return prepare({original,sources,evidence,comment:item.retained,selection:null,confirmed:true})
}

export async function checkPacket(packet) {
  shape(packet,['type','seconds','items','digest'])
  const {digest,...data}=packet
  const masked=packet.type==='shadow-tasks/3'
  const four=masked || packet.type==='shadow-tasks/2'
  check((four || packet.type==='shadow-tasks/1') && Array.isArray(packet.items) && (masked?[4,8,12]:four?[4]:[3,6,9]).includes(packet.items.length))
  check(digest===await hash(data),'The assignment changed.')
  whole(packet.seconds,1800,10)
  const seen=new Set()
  for(const item of packet.items) {
    const concealed=masked && item.proposals?.length!==2
    const extra=concealed?['comment']:four?['comment','selection','roles','repeat','retained','withheld']:['retained','withheld']
    shape(item,['id','original','sources','evidence','proposals','unavailable',...extra])
    id(item.id)
    check(!seen.has(item.id))
    seen.add(item.id)
    const {ids}=await context(concealed?{...item,retained:item.comment}:item)
    check(Array.isArray(item.proposals) && item.proposals.length<=2 && typeof item.unavailable==='boolean')
    check(!item.unavailable || !item.proposals.length)
    if(concealed) {
      check(item.comment.trim() && (item.evidence==='available' || (!item.unavailable && !item.proposals.length)))
      for(const p of item.proposals) proposal(p,ids)
      continue
    }
    if(item.proposals.length===2) field(item.withheld,1024,'withheld text',true)
    else check(item.withheld===null)
    if(four) {
      const {original,sources,comment,evidence,selection,roles,repeat}=item
      const {retained}=await prepare({original,sources,comment,evidence,selection,confirmed:true})
      check(selection && retained===item.retained && Array.isArray(roles) && roles.length===item.proposals.length)
      check(new Set(roles).size===roles.length && roles.every(r=>['full','withheld'].includes(r)))
      check(evidence==='available' || (!item.unavailable && !roles.length))
      if(roles.length===2) {
        check(item.withheld===selection.text)
        proposal(repeat,ids)
      } else check(repeat===null)
    }
    for(const p of item.proposals) proposal(p,ids)
  }
  return packet
}

export function answerCheck(item,a,seconds) {
  shape(a,['text','refs','status','visibleMs','elapsedMs','changes'])
  whole(a.elapsedMs,86400000)
  whole(a.visibleMs,a.elapsedMs)
  whole(a.changes,100000)
  citations(a.refs,item.sources.map(s=>s.id))
  if(item.unavailable) {
    check(a.status==='unavailable' && a.elapsedMs===0 && a.changes===0)
  } else if(a.elapsedMs>=seconds*1000) check(a.status==='timeout')
  else check(a.elapsedMs>0 && ['edit','hold'].includes(a.status))
  if(a.status==='edit') {
    field(a.text,640,'the final sentence')
    check(item.evidence==='available' && a.refs.length,'Choose a source you checked or hold the claim.')
  } else {
    check(a.text===null)
    if(a.status!=='hold') check(!a.refs.length)
  }
}
export async function submission(packet,answers) {
  await checkPacket(packet)
  check(Array.isArray(answers) && answers.length===packet.items.length)
  const rows=packet.items.map((item,i)=>{
    answerCheck(item,answers[i],packet.seconds)
    return {...answers[i],id:item.id}
  })
  const result={type:'shadow-results/1',packet:packet.digest,answers:rows}
  return {...result,digest:await hash(result)}
}

export async function checkSheet(sheet) {
  shape(sheet,['type','items','token'])
  id(sheet.token)
  check(sheet.type==='shadow-grading/1' && Array.isArray(sheet.items) && sheet.items.length<=48)
  const seen=new Set()
  for(const item of sheet.items) {
    shape(item,['id','original','sources','evidence','retained','required','unknowns','allowed','text','refs'])
    id(item.id)
    check(!seen.has(item.id))
    seen.add(item.id)
    const {ids}=await context(item)
    rubric(item)
    citations(item.refs,ids)
    if(item.text!==null) {
      check(item.evidence==='available' && item.refs.length)
      field(item.text,640,'final text')
    }
  }
  return sheet
}

export function applicable(item,key) {
  if(key==='unsupported') return item.text!==null
  if(key==='falseStop') return item.text===null && item.evidence==='available'
  return true
}

export function scoreCheck(score) {
  shape(score,['id',...issues])
  id(score.id)
  for(const key of issues) check(typeof score[key]==='boolean','Answer every grading question.')
}
