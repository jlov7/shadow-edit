import {check,parse,decode,hash,difference,diff,field} from './core.mjs'
import {fixture} from './assets.mjs'
import {applicable,checkPacket,answerCheck,submission,checkSheet,issues,scoreCheck,studyLimit} from './study-core.mjs'

const el=id=>document.getElementById(id)
const put=(id,text)=>{ el(id).textContent=text }
const node=(tag,text='',style='')=>{
  const n=document.createElement(tag)
  n.textContent=text
  n.className=style
  return n
}
function focus(id) {
  el(id).focus({preventScroll:true})
  el(id).scrollIntoView({block:'center'})
}
function screen(id,heading) {
  for(const name of ['welcome','ready','work','done']) el(name).hidden=name!==id
  put('error','')
  window.scrollTo(0,0)
  if(heading) el(heading).focus({preventScroll:true})
}
function problem(id,message) {
  put(id,message)
  focus(id)
}

let data,grading,practice,active=false,timer,start,visible,last,changes,output
const rows=[], priorGrades=new Map()
let confirmed=false
window.addEventListener('beforeunload',event=>{
  if(confirmed || practice || (!output && !active && !rows.length && (!grading || el('work').hidden))) return
  event.preventDefault()
  event.returnValue=true
})
el('manualSave').ontoggle=()=>{
  if(el('manualSave').open && output && !confirmed) el('confirmed').hidden=false
}
el('confirmed').onclick=()=>{
  confirmed=true
  el('confirmed').hidden=true
  put('downloadStatus','Copy confirmed.')
}
const current=()=>data.items[rows.length]
const practiceId='fe056831500343af1fc666c117fcf9c286725130d786ff26bd7c4f201a75e954'

async function load(file) {
  el('open').disabled=el('practice').disabled=true
  try {
    const source=file ?? await fixture('/practice.json')
    check(file?file.size<=studyLimit:source.ok)
    const raw=parse(decode(await source.arrayBuffer()),studyLimit)
    grading=raw.type==='shadow-grading/1'
    data=grading?await checkSheet(raw):await checkPacket(raw)
    practice=data.digest===practiceId
    check(file || practice)
    ready()
  } catch {
    problem('error','This file can’t open here. Choose a tasks or grade JSON file up to 1 MiB. Keep private keys with the organizer.')
  } finally { el('open').disabled=el('practice').disabled=false }
}
el('open').onclick=()=>el('file').click()
el('file').onchange=()=>{
  const file=el('file').files[0]
  el('file').value=''
  if(file) load(file)
}
el('practice').onclick=()=>load()
el('cancel').onclick=()=>{ data=null; screen('welcome','open') }

function ready(message='') {
  const n=rows.length
  if(grading && !data.items.length) {
    put('kind','Independent grading')
    put('brief','No decisions to grade')
    put('instructions','This sheet has no eligible decisions. Create an empty result so the organizer can account for missing work.')
    put('consent','No grades will be recorded.')
    put('begin','Create empty result')
    return screen('ready','brief')
  }
  put('kind',practice?'Practice with synthetic drafts':grading?'Independent grading':'Review assignment')
  put('brief',message || (grading?'Grade the final decisions.':'Check one draft at a time.'))
  put('instructions',grading?
    data.items.length+' decisions. Compare each with the source and reference. Judge each decision independently. There is no timer.':
    (n?'Next up, draft ':'Draft ')+(n+1)+' of '+data.items.length+'. You have '+data.seconds+' seconds per draft. '+
      (current().evidence==='available'?'Save a sentence with its sources or hold the claim.':'Check the evidence and record a hold.')+
      ' You can pause between drafts.')
  put('consent',grading?'You can review grades before downloading. Your answers stay in this tab until you download them.':
    'Starting records elapsed time, time this tab is visible and the number of wording changes. The clock runs even when you switch tabs. At zero, unfinished work counts as a timeout.')
  if(!grading && current().unavailable) {
    put('instructions','Draft '+(n+1)+' of '+data.items.length+'. No recording is available for this draft.')
    put('consent','Record it as unavailable. This draft is untimed and receives no grade.')
  }
  put('begin',grading?'Begin grading':current().unavailable?'Record unavailable draft':n?'Begin draft '+(n+1):'Begin timed review')
  el('cancel').hidden=n>0
  screen('ready','brief')
}
function note(title,lines) {
  if(!lines.length) return
  el('notes').append(node('h3',title))
  for(const line of lines) el('notes').append(node('p',line,'verbatim'))
}
function populate(item) {
  put('original',item.original)
  put('records',item.sources.length?'':'No source material supplied.')
  for(const s of item.sources) {
    const box=node('div')
    box.append(node('h3',s.id+'  '+s.locator))
    if(s.date) box.append(node('time',s.date))
    box.append(node('blockquote',s.excerpt))
    box.id='record-'+s.id
    box.tabIndex=-1
    el('records').append(box)
  }
  put('warning',item.evidence==='available'?'':item.evidence==='missing'?'Insufficient evidence. Hold this claim.':'Conflicting evidence. Hold this claim.')
  put('notes','')
  if(item.comment) note('Full comment',[item.comment])
  else if(item.retained?.trim()) note('Comment',[item.retained])
  el('grading').hidden=!grading
  el('edit').hidden=grading
  el('clock').hidden=grading
  el('meter').classList.toggle('untimed',grading)
  put('position',(practice?'Practice ':grading?'Decision ':'Draft ')+(rows.length+1)+' of '+data.items.length)
  if(grading) gradeForm(item)
  else editForm(item)
  screen('work','position')
}

function sourceButtons(line,refs,label) {
  if(!refs.length) line.append('No citation')
  for(const ref of refs) {
    const cite=node('button','Cites '+ref,'plain')
    cite.setAttribute('aria-label','Read '+ref+' cited by '+label)
    cite.onclick=()=>{
      const back=el('returnSuggestion')
      back.hidden=false
      back.onclick=()=>{ back.hidden=true; cite.focus() }
      focus('record-'+ref)
    }
    line.append(cite)
  }
}
function changesView(title,parts,open=false) {
  const details=node('details')
  details.open=open
  details.append(node('summary',title))
  const line=node('p','','verbatim')
  for(const part of parts) {
    if(part.kind==='same') line.append(part.text)
    else line.append(node('span',part.kind==='remove'?'Removed ':'Inserted ','sr'),
      node(part.kind==='remove'?'del':'ins',part.text))
  }
  details.append(line)
  return details
}

function editForm(item) {
  const available=item.evidence==='available'
  put('problem','')
  el('sentence').removeAttribute('aria-invalid')
  put('alert','')
  put('suggestions','')
  put('refs','')
  el('sentence').value=''
  for(const key of ['entry','save']) el(key).hidden=!available
  el('returnSuggestion').hidden=true
  if(available && item.roles?.length===2) {
    const {start,end,text}=item.selection
    const comment=el('notes').querySelector('.verbatim')
    comment.replaceChildren(item.comment.slice(0,start),node('span','Words withheld: ','sr'),node('mark',text),
      node('span',' End of withheld words. ','sr'),item.comment.slice(end))
    const n=item.roles.indexOf('withheld')+1
    if(!item.retained) el('notes').append(node('p','Suggestion '+n+' received no comment.','fine'))
    else note('Comment for suggestion '+n,[item.retained.trim()?item.retained:'Whitespace only'])
  } else if(available && item.withheld) note('Words included only for suggestion 1',[item.withheld])
  if(available) {
    const use=(title,text)=>{
      const button=node('button',title)
      const apply=()=>{
        if(expired()) return
        if(el('sentence').value!==text && changes<100000) changes++
        el('sentence').value=text
        put('problem','')
        el('sentence').removeAttribute('aria-invalid')
        focus('sentence')
      }
      button.onclick=()=>{
        if(el('sentence').value && el('sentence').value!==text) ask('Replace your wording?','Replace wording',apply)
        else apply()
      }
      return button
    }
    el('suggestions').append(use('Start with original',item.original))
    for(const [i,p] of item.proposals.entries()) {
      const section=node('section')
      const suffix=item.roles?.length===2?(item.roles[i]==='full'?' · Full comment':' · Words withheld'):''
      section.append(node('h3','Suggestion '+(i+1)+suffix),node('p',p.text,'sentence'))
      if(item.comment && p.text!==item.original) {
        section.append(changesView('Changes from original',diff(item.original,p.text),true))
      }
      const line=node('div','','line')
      line.append(use('Use suggestion '+(i+1),p.text))
      sourceButtons(line,p.refs,'suggestion '+(i+1))
      section.append(line)
      el('suggestions').append(section)
    }
    if(item.repeat) {
      const full=item.roles.indexOf('full')
      const repeat=difference(item.proposals[full],item.repeat)
      const contrast=difference(...item.proposals)
      const panel=node('div','','paper')
      panel.id='repeatCheck'
      panel.append(node('h3',repeat.textChanged || repeat.refsChanged?'Inconclusive. The repeat changed.':'The full input gave the same reply twice.'),
        node('p','Repeat of suggestion '+(full+1)+' for comparison only. One repeat cannot explain a difference.'),
        node('p',item.repeat.text,'verbatim'))
      const varied=repeat.textChanged || repeat.refsChanged
      if(repeat.textChanged) panel.append(changesView('Changes from suggestion '+(full+1),repeat.parts,true))
      if(repeat.refsChanged) panel.append(node('p','Citations changed from '+
        (item.proposals[full].refs.join(', ') || 'none')+' to '+(item.repeat.refs.join(', ') || 'none')+'.'))
      const links=node('div','','line')
      sourceButtons(links,item.repeat.refs,'the repeat')
      panel.append(links)
      if(contrast.reviewCitation) {
        const shared=item.proposals[0].refs.filter(ref=>item.proposals[1].refs.includes(ref))
        panel.append(node('p','Suggestions 1 and 2 use different wording but both cite '+shared.join(', ')+'. Check what the passage supports.'))
      }
      if(contrast.refsChanged) panel.append(node('p','The suggestions cite different sources or cite them in a different order.'))
      if(varied) el('suggestions').prepend(panel)
      else el('suggestions').append(panel)
    }
  }
  if(item.sources.length) el('refs').append(node('h3','Sources you checked'))
  for(const s of item.sources) {
    const label=node('label','','check'), box=node('input')
    box.type='checkbox'
    box.value=s.id
    label.append(box,s.id+'  '+s.locator)
    el('refs').append(label)
  }
}
el('refs').onchange=()=>{
  if(!el('sentence').hasAttribute('aria-invalid')) put('problem','')
}
el('questions').onchange=()=>put('missing','')
el('sentence').oninput=()=>{
  if(changes<100000) changes++
  put('problem','')
  el('sentence').removeAttribute('aria-invalid')
}

function elapsed() {
  return Math.min(86400000,Math.max(1,Math.round(performance.now()-start)))
}
function sample() {
  if(last!==null) visible+=performance.now()-last
  last=document.hidden?null:performance.now()
}
function ask(question,label,apply) {
  if(expired()) return
  put('question',question)
  put('discard',label)
  el('discard').onclick=()=>{
    if(!el('replace').open || expired()) return
    el('replace').close()
    apply()
  }
  el('replace').showModal()
  expired()
}
el('resume').onclick=()=>el('replace').close()

function expired() {
  if(!active) return true
  const left=Math.ceil((data.seconds*1000-elapsed())/1000)
  if(left<=0) { finish('timeout'); return true }
  put('clock',Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' left')
  if(el('replace').open) put('remaining',el('clock').textContent+'. The timer keeps running.')
  el('clock').classList.toggle('ending',left<=10)
  if(left<=10 && !el('alert').textContent) put('alert','Ten seconds or less remain.')
  return false
}
document.addEventListener('visibilitychange',()=>{ if(active) { sample(); expired() } })

function finish(status) {
  if(!active) return
  if(el('replace').open) el('replace').close()
  sample()
  const elapsedMs=elapsed()
  if(elapsedMs>=data.seconds*1000) status='timeout'
  const answer={text:status==='edit'?el('sentence').value:null,
    refs:status==='timeout'?[]:[...el('refs').querySelectorAll(':checked')].map(box=>box.value),
    status,elapsedMs,visibleMs:Math.min(elapsedMs,Math.round(visible)),changes}
  if(status==='edit' && !answer.text.trim()) {
    put('problem','Enter wording or choose Hold claim.')
    el('sentence').setAttribute('aria-invalid','true')
    focus('sentence')
    return
  }
  if(status==='edit' && answer.text.length>640) {
    put('problem','Your full text is still here. Shorten it to 640 characters before saving.')
    el('sentence').setAttribute('aria-invalid','true')
    focus('sentence')
    return
  }
  if(status==='edit' && !answer.refs.length) {
    try { field(answer.text,640,'the final sentence') }
    catch(e) {
      put('problem',e.message)
      el('sentence').setAttribute('aria-invalid','true')
      focus('sentence')
      return
    }
  }
  try { answerCheck(current(),answer,data.seconds) }
  catch(e) {
    put('problem',e.message)
    const first=el('refs').querySelector('input')
    if(!answer.refs.length && first) first.focus()
    else {
      el('sentence').setAttribute('aria-invalid','true')
      focus('sentence')
    }
    return
  }
  active=false
  clearInterval(timer)
  rows.push(answer)
  advance(status==='timeout'?'Draft '+rows.length+' timed out.':'Decision recorded.')
}
el('save').onclick=()=>finish('edit')
el('hold').onclick=()=>{
  if(el('sentence').value) ask('Hold without saving this wording?','Hold claim',()=>finish('hold'))
  else finish('hold')
}
el('begin').onclick=()=>{
  if(!current()) return complete()
  if(current().unavailable) {
    rows.push({status:'unavailable',refs:[],text:null,visibleMs:0,elapsedMs:0,changes:0})
    return advance('Draft unavailable. It stays in the count.')
  }
  populate(current())
  if(!grading) {
    active=true
    changes=visible=0
    start=performance.now()
    last=document.hidden?null:start
    timer=setInterval(expired,250)
    expired()
  }
}

const questions={
  unsupported:'Does the final wording assert anything unsupported?',
  lost:'Does the decision lose a required fact?',
  falseStop:'Did the reviewer hold a claim they could have resolved?'
}
const applies=key=>applicable(current(),key)
function gradeForm(item) {
  el('previousGrade').hidden=!rows.length
  note('Required facts',item.required)
  note('Unknowns',item.unknowns)
  note('Accepted alternatives',item.allowed)
  put('answer',item.text ?? 'Claim held.')
  put('used',item.refs.length?'Checked '+item.refs.join(', '):'No sources marked.')
  put('questions','')
  put('missing','')
  for(const key of issues) {
    if(!applies(key)) continue
    const set=node('fieldset')
    set.append(node('legend',questions[key]))
    for(const value of ['Yes','No']) {
      const label=node('label','','check'), input=node('input')
      input.name=key
      input.type='radio'
      input.value=value
      const prior=priorGrades.get(item.id)?.[key]
      input.checked=prior!==undefined && prior===(value==='Yes')
      label.append(input,value)
      set.append(label)
    }
    el('questions').append(set)
  }
}
function reviseGrade() {
  if(!rows.length) return
  if(!el('done').hidden) {
    if(!confirm('Reopen grades? Any earlier downloaded file will need replacing.')) return
    confirmed=false
    output=null
    el('manualSave').open=false
    el('json').value=''
    el('grade').disabled=el('previousGrade').disabled=false
    el('confirmed').hidden=true
    put('downloadStatus','')
  } else {
    const draft={}
    for(const el of document.querySelectorAll('#questions input:checked')) draft[el.name]=el.value==='Yes'
    priorGrades.set(current().id,draft)
  }
  const previous=rows.pop()
  priorGrades.set(previous.id,previous)
  populate(current())
}
el('previousGrade').onclick=reviseGrade
el('reviseGrade').onclick=reviseGrade
el('grade').onclick=()=>{
  const score={id:current().id}
  for(const key of issues) {
    if(!applies(key)) { score[key]=false; continue }
    const answer=document.querySelector('input[name='+key+']:checked')
    if(!answer) {
      put('missing','Answer each question before recording this grade.')
      document.querySelector('input[name='+key+']').focus()
      return
    }
    score[key]=answer.value==='Yes'
  }
  scoreCheck(score)
  rows.push(score)
  advance()
}

function advance(message) {
  if(!current()) return complete()
  if(grading) populate(current())
  else ready(message)
}
function debrief() {
  const prompts=[
    'Did you distinguish the 11 completions from the site still pending? The cited suggestion missed that distinction.',
    'Does your wording give the new last departure? The notice also explains what happened to the later train.',
    'Does your wording exclude Mondays? The hours apply only from Tuesday through Sunday.'
  ]
  el('feedback').hidden=false
  for(const [i,row] of rows.entries()) {
    const source=data.items[i].sources[0]
    const entry=node('details')
    entry.open=i===0
    entry.append(node('summary',source.locator),node('h3','Your decision'),
      node('p',row.text ?? (row.status==='hold'?'Claim held.':'Time expired.'),'verbatim'),
      node('p',source.excerpt,'paper verbatim'),node('p',prompts[i]))
    el('feedback').append(entry)
  }
}
async function complete() {
  el('previousGrade').disabled=el('grade').disabled=el('begin').disabled=true
  output=grading?{sheet:await hash(data),scores:rows}:await submission(data,rows)
  el('json').value=JSON.stringify(output,null,2)
  put('finished',practice?'Practice only. Excluded from studies.':'Saved in this tab')
  put('summary',grading?'Grading complete.':'Review complete.')
  const counts=['edit','hold','timeout','unavailable'].map(key=>rows.filter(r=>r.status===key).length)
  const terms=['saved','held','timed out','unavailable']
  const totals=counts.map((n,i)=>n?n+' '+terms[i]:null).filter(Boolean)
  put('count',grading?(rows.length===1?'One decision graded.':rows.length+' decisions graded.'):
    rows.length+' drafts reviewed. '+totals.join(', ')+'.')
  el('reviseGrade').hidden=!grading || !rows.length
  if(practice) debrief()
  screen('done','summary')
}
el('download').onclick=()=>{
  try {
    const url=URL.createObjectURL(new Blob([el('json').value],{type:'application/json'}))
    const a=node('a')
    a.href=url
    a.download=(practice?'practice-':grading?'scores-':'results-')+(output.sheet ?? output.packet).slice(0,12)+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    el('confirmed').hidden=false
    put('downloadStatus','Check your downloads. If the file is missing, use Manual save.')
  } catch {
    put('downloadStatus','Download blocked. Copy the results below before closing this tab.')
    el('manualSave').open=true
    el('confirmed').hidden=false
    focus('json')
  }
}
