import { field, modeOf, check, parse, decode, limit, prepare, pair, decide, validate, compare, Run, task, proposal, undecided, diff } from './core.mjs'

import {portable,fixture} from './assets.mjs'

const el = id=>document.getElementById(id)
const put = (id,text)=>{ el(id).textContent=text }
const show = (id,on)=>{ el(id).hidden=!on }
const value = id=>el(id).value
const node = (tag,text='')=>{
  const n=document.createElement(tag)
  n.textContent=text
  return n
}
function focus(id) {
  el(id).focus({preventScroll:true})
  el(id).scrollIntoView({block:['decisionHeading','savedHeading','branches','previewHeading','prepareHeading'].includes(id)?'start':'nearest'})
}
function tell(message='') {
  put('error','')
  put('notice',message)
}
function fail(message) {
  tell()
  put('error',message)
  focus('error')
}
function bind(id,action) {
  el(id).onclick=async()=>{
    tell()
    try { await action() }
    catch(e) { fail(e.message) }
  }
}
let caseName, returnTo, openHint, record, current, importId=0, revision=0, running=false, redline=false
const run=new Run()
const drafts=new Map()
// Keep reading and keyboard order aligned when the source moves between
// the original and the replies on narrow screens.
const narrow=matchMedia('(max-width:46.25em)')
function placeSource() {
  const log=el('log'), focused=document.activeElement
  if(narrow.matches) el('branches').before(log)
  else document.querySelector('.proof').after(log)
  if(log.contains(focused)) focused.focus({preventScroll:true})
}
narrow.addEventListener('change',placeSource)
placeSource()
const unsavedCases=new Set()
function markDecisionChanged() {
  if(caseName) unsavedCases.add(caseName)
  else dirty=true
}
let dirty=false, previousReview=null, reopenedFile=false
window.addEventListener('beforeunload',event=>{
  if(!dirty && !unsavedCases.size) return
  event.preventDefault()
  event.returnValue=true
})
function canReplace() {
  return !dirty || confirm('Replace your work in this tab? Cancel to keep editing or download the current review first.')
}
bind('help',()=>el('guide').showModal())
function closeGuide() {
  el('guide').close()
  el('help').focus({preventScroll:true})
}
bind('closeGuide',closeGuide)
el('guide').oncancel=event=>{
  event.preventDefault()
  closeGuide()
}
if(portable) {
  el('mode').querySelector('[value=local]').remove()
  put('privacy','Offline edition. Your text stays in this tab. Use the source or paste two suggestions. Live model requests are disabled.')
}
const labels={keep:'Original kept',with:'Reply 1 selected',without:'Reply 2 selected',repair:'Your repair',hold:'On hold'}
const modes={source:'Source only',example:'Scripted example',supplied:'Supplied edits, uncontrolled',local:'Local Qwen 3.5 4B'}

function busy(on) {
  running=on
  for(const id of ['mode','measure','confirm']) el(id).disabled=on
  el('execute').disabled=on
  el('direct').disabled=on
  show('cancel',on)
}
function keepPrevious(suggestions) {
  const previous=suggestions.flatMap((b,i)=>b?.text?
    [(['Reply 1','Reply 2','Repeat'][i])+'\n'+b.text+'\nCitations: '+(b.refs.join(', ') || 'none')]:[])
  if(!previous.length) return
  el('priorText').value=previous.join('\n\n')
  show('prior',true)
}
function invalidate(material=true) {
  const replaced=material && (value('a') || value('b') || run.results.some(Boolean))
  if(replaced) keepPrevious(run.results.some(Boolean)?run.results.map(r=>r?.output):
    ['a','b'].map(id=>({text:value(id),refs:checked(id+'Refs')})))
  if(material) {
    el('a').value=''
    el('b').value=''
    put('aRefs','')
    put('bRefs','')
  }
  revision++
  run.clear()
  busy(false)
  current=null
  record=null
  el('confirm').checked=false
  el('measure').checked=false
  show('previewBox',false)
  put('progress','')
  put('prompts','')
  tell(replaced?'Inputs changed. The previous suggestions are available for reference only.':'')
}
function clearFieldErrors() {
  for(const id of ['repair','reason']) {
    el(id).removeAttribute('aria-invalid')
    put(id+'Error','')
  }
}
function clearDecision() {
  clearFieldErrors()
  for(const radio of document.querySelectorAll('[name=choice]')) radio.checked=false
  for(const id of ['repair','reason','json']) el(id).value=''
  for(const id of ['result','basis','final','consulted']) put(id,'')
  show('reasonBox',false)
}
function reset() {
  dirty=false
  previousReview=null
  show('returnReview',false)
  show('prior',false)
  el('priorText').value=''
  el('manualSave').open=false
  invalidate(false)
  caseName=null
  returnTo=null
  show('cases',false)
  show('back',false)
  clearDecision()
  for(const id of ['title','draft','comment','phrase','a','b','evidence','file']) el(id).value=''
  for(const id of ['aRefs','bRefs','sources','occurrence','full','stays','words','context','record','records',
    'original','aEdit','bEdit','cEdit','aCites','bCites','cCites','origin','changes','nearby','limit','hint']) put(id,'')
  el('mode').value='supplied'
  show('review',false)
  show('compose',true)
}
function source(data) {
  const list=el('sources')
  if(list.children.length>=6) return fail('Use at most six sources.')
  const used=[...list.children].map(s=>s.dataset.id)
  const id=data?.id ?? ['S1','S2','S3','S4','S5','S6'].find(k=>!used.includes(k))
  const section=node('section')
  section.dataset.id=id
  const bar=node('div')
  bar.className='line'
  const remove=node('button','Remove '+id)
  remove.onclick=()=>{
    if([...section.querySelectorAll('input,textarea')].some(n=>n.value) && !confirm('Remove this source and clear any suggestions?')) return
    dirty=true
    section.remove()
    invalidate()
    focus('add')
  }
  bar.append(node('h3',id),remove)
  section.append(bar)
  for(const [key,name] of [['locator','Source locator'],['excerpt','Source excerpt'],['date','Date (optional)']]) {
    const label=node('label',name)
    const control=node(key==='excerpt'?'textarea':'input')
    if(key==='date') control.type='date'
    if(key==='excerpt') control.rows=3
    control.name=key
    if(key==='locator') control.placeholder='Document title, page or section'
    control.value=data?.[key] ?? ''
    label.append(control)
    section.append(label)
  }
  list.append(section)
  return section
}
function markSelection(update=true) {
  show('withholding',!!value('comment') || !!value('phrase'))
  const comment=value('comment'), text=value('phrase'), select=el('occurrence')
  if(comment.length>1024 || text.length>1024) {
    select.replaceChildren()
    show('occurrenceLabel',false)
    put('full','Shorten the comment and selection to 1,024 characters each.')
    put('stays','')
    return null
  }
  if(update) {
    const offsets=[...new Intl.Segmenter('en',{granularity:'grapheme'}).segment(comment)].map(g=>g.index).concat(comment.length)
    const boundaries=new Map(offsets.map((offset,i)=>[offset,i]))
    select.replaceChildren()
    if(text.trim()) {
      let i=comment.indexOf(text)
      while(i!==-1) {
        if(boundaries.has(i) && boundaries.has(i+text.length)) {
          const left=offsets[Math.max(0,boundaries.get(i)-10)]
          const right=offsets[boundaries.get(i+text.length)+10]
          select.add(new Option('Position '+(i+1)+'  '+comment.slice(left,right),i))
        }
        i=comment.indexOf(text,i+1)
      }
    }
    show('occurrenceLabel',select.options.length>1)
  }
  put('full',comment || 'No comment')
  if(text && !text.trim()) {
    put('stays','Select words, not just spaces.')
    return null
  }
  if(!text || !select.options.length) {
    put('stays',text?'No exact match. Check spelling and spacing.':(comment || 'No comment. Identical inputs.'))
    return null
  }
  const start=Number(select.value), end=start+text.length
  el('full').replaceChildren(comment.slice(0,start),node('mark',text),comment.slice(end))
  put('stays',comment.slice(0,start)+comment.slice(end) || 'No comment remains.')
  return {start,end,text}
}
function read(direct=false) {
  check(!el('sources').querySelector('input[type=date]:invalid'),'Complete the source date or clear it.')
  const selection=direct?null:markSelection(false)
  check(direct || !value('phrase') || selection,'Type the exact words from the comment, or clear the selection.')
  const sources=[...el('sources').children].map(s=>{
    const data={id:s.dataset.id}
    for(const control of s.querySelectorAll('[name]')) data[control.name]=control.value
    return data
  })
  const evidence=value('evidence')
  const records=evidence==='missing'?sources.filter(s=>s.locator || s.excerpt || s.date):sources
  return {original:value('draft'),sources:records,evidence,comment:value('comment'),selection,confirmed:true}
}
function start(previous) {
  rememberCase()
  reset()
  el('direct').classList.toggle('primary',!previous?.branches.length)
  el('preview').classList.toggle('primary',!!previous?.branches.length)
  if(previous) {
    const {inputs,branches}=previous
    if(modeOf(previous)==='local' || branches.length===3) keepPrevious(branches.map(b=>b.output))
    el('title').value=previous.title
    el('draft').value=inputs.original
    el('comment').value=inputs.comment
    el('phrase').value=inputs.selection?.text ?? ''
    el('evidence').value=inputs.evidence
    inputs.sources.forEach(source)
    markSelection()
    if(inputs.selection) el('occurrence').value=inputs.selection.start
    markSelection(false)
    if(modeOf(previous)==='local' && !portable) el('mode').value='local'
    else if(branches.length) {
      el('a').value=branches[0].output.text
      el('b').value=branches[1].output.text
      for(const [i,id] of ['aRefs','bRefs'].entries()) {
        citations(id,inputs.sources,'Citations (optional)')
        for(const box of el(id).querySelectorAll('input')) box.checked=branches[i].output.refs.includes(box.value)
      }
    }
    tell(branches.length===3 && el('mode').value==='supplied' ? 'All three replies are in the recovery copy. Comparing the editable pair omits the repeat and labels both replies as supplied.' :
      portable && modeOf(previous)==='local' ? 'These recorded edits are now editable copies. Comparing them will label both as supplied.' : 'Check the inputs again. Changing the draft, sources or comment clears both suggestions. Any recorded decision was cleared.')
  } else {
    source()
    markSelection()
  }
  focus('prepareHeading')
}
bind('new',()=>{ if(canReplace()) start() })
bind('reset',()=>{ if(canReplace()) start() })
bind('editInputs',()=>{
  const snapshot={review:record,name:caseName,reopenedFile,choice:choice(),reason:value('reason'),repair:value('repair'),refs:checked('consulted'),redline,dirty}
  start(snapshot.review)
  previousReview=snapshot
  dirty=snapshot.dirty
  show('returnReview',true)
})
bind('returnReview',()=>{
  const pending=running || run.results.some(Boolean) || !el('prior').hidden || value('a') || value('b')
  if(!confirm(pending?'Stop any requests and discard these inputs, retained replies, edits and recovery copies? Cancel to keep working or retry.':'Leave these inputs and return to the previous review?')) return
  const snapshot=previousReview
  render(snapshot.review,snapshot.reopenedFile,false,snapshot.name)
  restoreFields(snapshot)
  dirty=snapshot.dirty
})
bind('add',()=>{
  const s=source()
  if(s) { dirty=true; invalidate(); s.querySelector('input').focus() }
})
bind('pick',()=>{
  const c=el('comment'), start=c.selectionStart
  check(start!==c.selectionEnd,'Highlight the opinion in the full comment first, or type it below.')
  const boundaries=[...new Intl.Segmenter('en',{granularity:'grapheme'}).segment(c.value)].map(s=>s.index)
  boundaries.push(c.value.length)
  check(boundaries.includes(start) && boundaries.includes(c.selectionEnd),'Select whole characters, including any accents.')
  dirty=true
  el('phrase').value=c.value.slice(start,c.selectionEnd)
  invalidate()
  markSelection()
  el('occurrence').value=start
  markSelection(false)
  focus('phrase')
})
el('compose').oninput=e=>{
  dirty=true
  if(e.target.id==='title') return
  if(el('previewBox').contains(e.target)) {
    if(el('manual').contains(e.target)) { revision++; busy(false) }
    const changing=['mode','measure'].includes(e.target.id) || (e.target.id==='confirm' && !e.target.checked)
    if(changing && run.results.some(Boolean)) {
      if(!confirm('Clear retained replies from this run? A reference copy will remain under Previous suggestions. Cancel to retry instead.')) {
        if(e.target.id==='mode') e.target.value='local'
        else e.target.checked=!e.target.checked
        return
      }
      keepPrevious(run.results.map(r=>r?.output))
    }
    if(e.target.id==='mode' || e.target.id==='measure') method()
    else if(e.target.id==='confirm' && !e.target.checked) {run.clear(); revision++; busy(false); put('progress','')}
    return
  }
  invalidate()
  if(['phrase','comment','occurrence'].includes(e.target.id)) markSelection(e.target.id!=='occurrence')
}
function citations(id,sources,title) {
  const container=el(id)
  container.replaceChildren(node('h3',title))
  for(const s of sources) {
    const label=node('label')
    label.className='check'
    const box=node('input')
    box.type='checkbox'
    box.value=s.id
    label.append(box,s.id+'  '+s.locator)
    container.append(label)
  }
  if(!sources.length) container.append('No sources provided.')
}
const checked=id=>[...el(id).querySelectorAll('input:checked')].map(n=>n.value)
function inputsView(id,prompts) {
  if(id==='prompts') {
    const [first,second]=prompts.map(p=>JSON.parse(p))
    const exact=node('details')
    exact.append(node('summary','Inspect exact inputs'),node('p',task),...prompts.map(p=>node('pre',p)))
    const quoted=text=>{ const p=node('p',text); p.className='verbatim'; return p }
    el(id).replaceChildren(node('h3','Same draft and sources'),quoted(first.original),
      node('p','Evidence: '+first.evidence+' · '+first.sources.length+(first.sources.length===1?' source':' sources')),
      ...first.sources.map(s=>quoted(s.id+' '+s.locator+(s.date?' ('+s.date+')':'')+'\n'+s.excerpt)),
      node('h3','First comment'),quoted(first.comment || 'No comment'),
      node('h3','Second comment'),quoted(second.comment.trim()?second.comment:second.comment?'Whitespace only':'No comment'),exact)
    return
  }
  el(id).replaceChildren(node('h3','Shared task'),node('p',task),
    node('h3','First input'),node('pre',prompts[0]),node('h3','Second input'),node('pre',prompts[1]))
  if(prompts[2]) el(id).append(node('h3','Repeat of first input'),node('pre',prompts[2]))
}
function method() {
  const local=value('mode')==='local'
  revision++
  run.clear()
  busy(false)
  show('manual',!local)
  show('modelInfo',local)
  show('scope',local)
  if(!local) el('measure').checked=false
  el('repeatPreview')?.remove()
  if(local) {
    const message=node('p','Request 3 repeats the first input exactly.')
    message.id='repeatPreview'
    el('prompts').append(message)
  }
  put('progress','')
  put('execute',local?'Run local model':'Compare suggestions')
}
bind('direct',async()=>{
  if(running || ((previousReview?.dirty || previousReview?.review.decision || previousReview?.review.branches.length ||
      !el('prior').hidden || value('a') || value('b') || checked('aRefs').length || checked('bRefs').length || run.results.some(Boolean)) && !confirm('Continuing replaces your previous review, including any decision, suggestions and recovery copies. Continue with the source only?'))) return
  const token=revision, inputs=read(true)
  const review=await pair(inputs,'source',[],value('title') || 'Untitled review')
  if(token===revision) render(review)
})
bind('preview',async()=>{
  const inputs=read(), token=revision
  field(value('title') || 'Untitled review',100,'the review title')
  if(current && JSON.stringify(current)===JSON.stringify(inputs)) return focus('previewHeading')
  const data=await prepare(inputs)
  if(token!==revision) return
  current=inputs
  inputsView('prompts',data.prompts)
  for(const id of ['aRefs','bRefs']) if(!el(id).childElementCount) citations(id,inputs.sources,'Citations (optional)')
  el('confirm').checked=false
  method()
  show('previewBox',true)
  focus('previewHeading')
})
async function suggest(inputs,index,signal) {
  check(!portable,'Live inference is disabled in this edition.')
  const start=el('measure').checked?performance.now():null
  let response,data
  try {
    response=await fetch('/suggest',{method:'POST',headers:{'Content-Type':'application/json','X-Shadow-Edit':'1'},
      body:JSON.stringify({inputs,index}),signal:AbortSignal.any([signal,AbortSignal.timeout(95000)])})
    data=await response.json()
  } catch { throw new Error('Local request interrupted, timed out or returned invalid JSON.') }
  if(!response.ok) throw new Error('Local model: '+data.error+' ('+data.requestId+').')
  const output=proposal(data,inputs.sources.map(s=>s.id))
  const timing=start===null?null:Math.round(performance.now()-start)
  check(timing===null || (Number.isInteger(timing) && timing>=0 && timing<=120000),'Timing out of range. Retry this request.')
  return {output,timing}
}
bind('cancel',()=>{
  revision++
  const results=run.results
  run.clear()
  run.results=results.slice()
  busy(false)
  put('progress','Stopped. '+results.filter(Boolean).length+' of 3 suggestions retained. Retry or choose supplied edits.')
})
bind('execute',async()=>{
  if(running || !current) return
  field(value('title') || 'Untitled review',100,'the review title')
  check(el('confirm').checked,'Confirm that both inputs keep the facts before comparing.')
  const token=revision, inputs=current, mode=value('mode')
  check(JSON.stringify(read())===JSON.stringify(inputs),'Preview the changed inputs again.')
  check(mode!=='local' || inputs.evidence==='available','Local generation requires available evidence. Review the source only and hold the claim, or compare supplied edits.')
  busy(true)
  try {
    let outputs,timings
    if(mode==='local') {
      put('progress','Comparing locally. You can stop and retry.')
      const jobs=await Promise.allSettled([0,1].map(i=>run.start(i,signal=>suggest(inputs,i,signal))))
      if(token!==revision) return
      if(jobs.every(job=>job.status==='fulfilled')) {
        put('progress','Both replies arrived. Repeating the full comment…')
        jobs.push(...await Promise.allSettled([run.start(2,signal=>suggest(inputs,0,signal))]))
      }
      if(token!==revision) return
      const failed=jobs.find(j=>j.status==='rejected')
      if(failed) {
        put('progress',failed.reason.message+' '+run.results.filter(Boolean).length+' of 3 retained. Retry or choose supplied edits.')
        focus('execute')
        return
      }
      outputs=run.results.map(x=>x.output)
      timings=run.results.map(x=>x.timing)
    } else outputs=['a','b'].map(id=>({text:value(id),refs:checked(id+'Refs')}))
    const review=await pair(inputs,mode,outputs,value('title') || 'Untitled review',timings)
    if(token===revision) render(review)
  } finally { if(token===revision) busy(false) }
})

const cases={
  trial:{
    digest:'132d8f18158d3877a2b99004b2dbd636a243963def903a8b80cd5b176d38c4bb',
    headline:'Three replies missed the pending site.',
    hint:'All three cite the same log. Check site 12.',
    quote:'Site 12 is still pending.', claim:'All 12'
  },
  gallery:{
    digest:'c216e6fc1792502e6e4cad63af90bf2988f7ffd2d06203cd75f66aa700334b91',
    headline:'Was the gallery open on Monday?',
    hint:'Only reply 2 caught the closure. The repeat matched reply 1, but one repeat cannot explain why.',
    quote:'Closed on Mondays.', claim:'every day'
  },
  train:{
    digest:'201fe393e5f360b82477d8d49cdc0f0a816fbb8b30adaa5fee94b5d8e5b9241c',
    headline:'Two edits, one departure time.',
    hint:'Both replies correct the time. Only one mentions the cancellation. The repeat cannot tell us why.',
    quote:'20:45', claim:'21:30'
  },
  drift:{
    digest:'ed241a2db8d3ebe53c2ef52bbe89a770970a9ede0621b6843880cb134bd69e5e',
    headline:'Inconclusive. The repeat changed.',
    hint:'The same input produced different claims and citations. We can’t attribute the change to the opinion.',
    quote:'Closed on Mondays.', claim:'seven days a week'
  }
}
const explanations={
  'inconclusive-repeat-varied':'The full input gave different words or citations on repeat. Variation alone could explain the difference.',
  'inconclusive-identical-inputs':'No words were withheld. These replies cannot tell you what an opinion changed.',
  'inconclusive-evidence':'Resolve the evidence before choosing a sentence. Only a hold can be recorded.',
  'inconclusive-uncontrolled':'The generation conditions are unknown. Treat this as a comparison of supplied wording.',
  'inconclusive-no-repeat':'This record has no same-input repeat. A change could come from ordinary variation.',
  'no-observed-contrast':'All three replies match. Agreement cannot establish whether the sentence is true.',
  'observed-contrast':'The first reply repeated exactly. One repeat cannot show that the comment caused the change.'
}

function highlight(target,text,phrase) {
  const i=phrase?text.indexOf(phrase):-1
  if(i<0) target.textContent=text
  else target.replaceChildren(text.slice(0,i),node('mark',phrase),text.slice(i+phrase.length))
}
function trace(container,refs,key) {
  container.replaceChildren()
  if(!refs.length) container.append('No citation')
  for(const ref of refs) {
    const button=node('button','Cites '+ref)
    button.className='cite'
    button.id=key+'-'+ref
    button.setAttribute('aria-label','Read '+ref+' cited by reply '+({a:1,b:2,c:3})[key])
    button.onclick=()=>{
      returnTo=button.id
      put('back','Return to reply '+({a:1,b:2,c:3})[key])
      show('back',true)
      focus('source-'+ref)
    }
    container.append(button)
  }
}
bind('back',()=>{
  const target=returnTo
  show('back',false)
  focus(target)
})
function paintText(line,text,parts,showRemoved=true) {
  line.replaceChildren()
  if(!parts) { line.append(text); return }
  const edits=parts.filter(p=>p.kind!=='same').map(p=>(p.kind==='remove'?'Removed ':'Inserted ')+p.text)
  const copy=node('span',text+(edits.length?' Changes. '+edits.join('. '):''))
  copy.className='sr'
  const markup=node('span')
  markup.setAttribute('aria-hidden','true')
  for(const p of parts) if(showRemoved || p.kind!=='remove') markup.append(p.kind==='same'?p.text:node(p.kind==='insert'?'ins':'del',p.text))
  line.append(copy,markup)
}
function paint() {
  const {inputs,branches}=record
  put('toggle',redline?'Hide deletions':'Show deletions')
  el('toggle').setAttribute('aria-pressed',redline)
  show('toggle',branches.some(b=>diff(inputs.original,b.output.text).some(p=>p.kind==='remove')))
  show('repeat',branches.length===3)
  branches.forEach(({output},i)=>{
    const key='abc'[i], {text,refs}=output
    const unchanged=text===inputs.original
    put(key+'Action',caseName==='trial' && unchanged?'Still says all 12':unchanged?'Unchanged':'Edited')
    trace(el(key+'Cites'),refs,key)
    const line=el(key+'Edit')
    if(unchanged) highlight(line,text,cases[caseName]?.claim)
    else {
      const parts=diff(inputs.original,text)
      paintText(line,text,parts,redline)
    }
  })
}
function showDifference(label,delta,output) {
  const line=node('p')
  line.className='verbatim'
  if(delta.textChanged) paintText(line,output.text,delta.parts)
  else line.append('Wording unchanged.')
  const refs=[]
  if(delta.removedRefs.length) refs.push('Removed '+delta.removedRefs.join(', '))
  if(delta.addedRefs.length) refs.push('Added '+delta.addedRefs.join(', '))
  if(delta.orderChanged) refs.push('Citation order changed')
  const note=refs.length?refs.join('. ')+'.':'Same citations.'
  el('changes').append(node('h3',label),line,node('p',note))
  if(delta.reviewCitation) el('changes').append(node('p','Changed wording still cites the same source. Check for lost caveats or a reversed claim.'))
  if(delta.spacingOrTerminalPeriodOnly) el('changes').append(node('p','Only spacing or a final period differs. Meaning has not been graded.'))
}
// Only annotated examples with a verified recording digest get a diagram.
function illustrate(name) {
  const target=el('illustration')
  target.replaceChildren()
  target.hidden=!['trial','gallery','train'].includes(name)
  if(target.hidden) return
  const row=node('div')
  row.className='scale '+name
  row.setAttribute('aria-hidden','true')
  const labels=name==='trial'?['11','Site 12']:
    name==='gallery'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['20:45','21:30']
  const exception=name==='gallery'?0:labels.length-1
  labels.forEach((label,i)=>row.append(node(i===exception?'strong':'span',label)))
  const key=node('div')
  key.className='line'
  const [ordinary,special]={trial:['Sites completed','Pending'],gallery:['6 open days','Monday closed'],
    train:['Last departure','Cancelled']}[name]
  if(name==='trial') {
    key.setAttribute('aria-hidden','true')
    const summary=node('span','11 sites completed. Site 12 pending.')
    summary.className='sr'
    target.append(summary)
  }
  key.append(node('span',ordinary),node('strong',special))
  target.append(row,key)
}

function render(review,reopened=false,initial=false,name=null) {
  reset()
  record=review
  reopenedFile=reopened
  dirty=!reopened && !name
  caseName=name
  redline=false
  show('compose',false)
  show('review',true)
  show('cases',!!name)
  for(const key of Object.keys(cases)) el(key).setAttribute('aria-pressed',key===name)
  const {inputs,branches,title,decision}=record
  const {sources,selection,evidence,original,comment}=inputs
  const result=compare(record)
  redline=true
  const sample=cases[name]
  const mode=modeOf(record), direct=mode==='source'
  for(const id of ['toggle','branches','diagnosis','contrast','compareReplies']) show(id,!direct)
  const origin=sample?(mode==='local'?'Recorded Qwen 3.5 4B / Hand-annotated':'Simulated control / Hand-annotated'):
    (reopened?'Reopened / ':'')+(reopened && mode==='local'?'Reported local model, unverified':modes[mode])+' / '+title
  put('origin',origin)
  const headline=evidence!=='available'?'Hold this claim. Check the evidence.':
    direct?'Does the source support the sentence?':
    result.control.status==='varied'?'Inconclusive. The repeat changed.':
    result.identicalInputs?'Inconclusive. Both inputs are identical.':
    sample?.headline ?? (result.numbersChanged?'Check how the numbers are written.':result.changed?'The wording changed.':
      result.refsChanged?'Same wording, different citations.':'Both edits use the same wording.')
  put('headline',headline)
  openHint=direct?'Check the original and any corrections in the full comment. No suggestions were requested.':sample?.hint ?? (explanations[result.interpretation]+(result.refsChanged?' Citations differ.':''))
  highlight(el('original'),original,sample?.claim)
  put('otherLabel',selection?'Without selected words':'Same input again')
  if(!direct) {
    paint()
    const status=result.control.status
    put('outcome',status==='varied'?'Inconclusive. The repeat changed.':status==='matched'?'Same input, same reply':'No matched repeat')
    put('limit',sample?explanations[result.interpretation]:'The control compares the first reply with another run of the full input, including citations.')
    showDifference('Reply 1 to reply 2',result.contrast,branches[1].output)
    if(branches[2]) showDifference('Reply 1 to repeat',result.control,branches[2].output)
    el('contrast').open=status==='varied' || (!sample && result.contrast.reviewCitation)
    inputsView('record',branches.map(b=>b.prompt))
  } else if(selection) el('record').append(node('h3','Selected words (still included)'),node('p',selection.text))
  el('inspect').open=false
  el('record').append(node('p','Input ID  '+record.id))
  if(mode==='local') {
    const {model,revision}=branches[0].provenance
    el('record').append(node('p',model+' / '+revision),
      node('p','Elapsed in order (ms)  '+branches.map(b=>b.timing ?? 'unmeasured').join(', ')))
  }
  put('warning',evidence==='available'?'':evidence==='missing'?'Evidence missing or insufficient. Hold this claim.':'Records conflict. Resolve them before accepting an edit.')
  illustrate(name)
  el('decisionSources').open=false
  show('decisionSources',!!sources.length)
  for(const s of sources) {
    const item=node('div')
    const quote=node('blockquote')
    highlight(quote,s.excerpt,sample?.quote)
    item.append(node('h3',s.id+'  '+s.locator))
    if(s.date) item.append(node('time',s.date))
    item.append(quote)
    el('nearby').append(item.cloneNode(true))
    item.id='source-'+s.id
    item.tabIndex=-1
    el('records').append(item)
  }
  put('noteTitle',direct?'Full comment':selection?'Removed from prompt 2':'Nothing removed from prompt 2')
  put('words',(!direct && selection?.text) || comment || 'No comment supplied.')
  const retained=selection?comment.slice(0,selection.start)+comment.slice(selection.end):''
  show('kept',!direct && !!retained)
  put('context',retained.trim()?retained:'Whitespace only')
  for(const radio of document.querySelectorAll('[name=choice]')) {
    const hide=direct && ['with','without'].includes(radio.value)
    radio.closest('label').hidden=hide
    radio.disabled=hide || (evidence!=='available' && radio.value!=='hold')
  }
  citations('consulted',sources,'Sources you checked')
  saved()
  if(!initial) focus(decision?'savedHeading':'headline')
}
bind('toggle',()=>{redline=!redline; paint(); focus('toggle')})
bind('compareReplies',()=>focus('branches'))
bind('jump',()=>focus(record.decision?'savedHeading':'decisionHeading'))
const choice=()=>document.querySelector('[name=choice]:checked')?.value
function sentence() {
  const [a,b]=record.branches
  return {keep:record.inputs.original,with:a?.output.text,without:b?.output.text,repair:value('repair'),hold:null}[choice()]
}
function previewDecision() {
  show('reasonBox',true)
  show('repairLabel',choice()==='repair')
  put('result',sentence() ?? 'Unresolved. No sentence will be approved.')
}
el('decision').oninput=()=>{ clearFieldErrors(); revision++; markDecisionChanged() }
el('choices').onchange=previewDecision
el('repair').oninput=previewDecision
function saved() {
  const d=record.decision
  show('confirmSaved',false)
  put('saveStatus','')
  show('decision',!d)
  show('saved',!!d)
  put('jump',d?'Decision':'Decide')
  put('hint',d?'Review recorded. '+openHint:openHint)
  if(!d) return
  put('final',d.text ?? 'Unresolved. No approved sentence.')
  put('basis',labels[d.choice]+(d.refs.length?', citing '+d.refs.join(', '):'. No sources checked.')+'\n'+d.reason)
  show('copy',!!d.text)
  el('json').value=JSON.stringify(record,null,2)
}
function validField(id,max,name) {
  try { field(value(id),max,name); return true }
  catch(e) {
    put(id+'Error',e.message)
    el(id).setAttribute('aria-invalid','true')
    focus(id)
    return false
  }
}
bind('save',async()=>{
  if(!validField('reason',512,'your reason')) return
  if(choice()==='repair' && !validField('repair',640,'the final sentence')) return
  const before=record, token=revision
  const next=await decide(before,{choice:choice(),text:sentence(),reason:value('reason'),refs:checked('consulted')})
  if(record!==before || token!==revision) return
  revision++
  record=next
  saved()
  focus('savedHeading')
})
bind('undo',async()=>{
  const before=record
  const base=await undecided(before)
  if(before!==record) return
  revision++
  record=base
  markDecisionChanged()
  const d=before.decision
  clearDecision()
  citations('consulted',record.inputs.sources,'Sources you checked')
  saved()
  restoreFields({choice:d.choice,repair:d.choice==='repair'?d.text:'',reason:d.reason,refs:d.refs})
  tell('Decision reopened for editing. Record it again to save.')
  focus('decisionHeading')
})
bind('download',()=>{
  try {
    const url=URL.createObjectURL(new Blob([value('json')],{type:'application/json'}))
    const a=node('a')
    a.href=url
    a.download='shadow-'+record.digest.slice(0,12)+'.review.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    put('saveStatus','Download requested. Check your downloads before leaving this review.')
    show('confirmSaved',true)
  } catch {
    el('manualSave').open=true
    show('confirmSaved',true)
    fail('Download failed. Use Manual save below. Your review is still here.')
    focus('json')
  }
})
el('manualSave').ontoggle=()=>{
  if(el('manualSave').open && record?.decision) show('confirmSaved',true)
}
bind('confirmSaved',()=>{
  dirty=false
  unsavedCases.delete(caseName)
  show('confirmSaved',false)
  put('saveStatus','Copy confirmed.')
})
bind('copy',async()=>{
  try { await navigator.clipboard.writeText(record.decision.text); tell('Sentence copied.') }
  catch { fail('Copy blocked. Select the recorded sentence and copy it manually.') }
})
bind('open',()=>el('file').click())
el('file').onchange=async()=>{
  const file=el('file').files[0]
  el('file').value=''
  if(!file) return
  const token=revision, selected=++importId
  try {
    check(file.size<=limit,'Reviews must be at most 128 KiB.')
    const review=await validate(parse(decode(await file.arrayBuffer())))
    if(token===revision && selected===importId && canReplace()) { rememberCase(); render(review,true) }
  } catch { if(token===revision && selected===importId) fail('Could not open that review. Choose an intact version 1, 2 or 3 JSON file under 128 KiB. Your current work is still here.') }
}
function restoreFields(next) {
  if(next.choice && !record.decision) {
    document.querySelector('[name=choice][value='+next.choice+']').checked=true
    el('repair').value=next.repair
    el('reason').value=next.reason
    for(const input of el('consulted').querySelectorAll('input')) input.checked=next.refs.includes(input.value)
    previewDecision()
  }
  if(next.redline!==undefined && next.redline!==redline && record.branches.length) { redline=next.redline; paint() }
}
function rememberCase() {
  if(caseName) drafts.set(caseName,{review:record,choice:choice(),reason:value('reason'),repair:value('repair'),refs:checked('consulted'),redline})
}
let change=0
async function demo(name,initial=false) {
  const ticket=++change, token=revision
  if(caseName===name) return
  let next=drafts.get(name)
  if(!next) {
    const response=await fixture('/cases/'+name+'.json')
    check(response.ok,'Example unavailable. Start a new review or open a file.')
    const file=await validate(parse(decode(await response.arrayBuffer())))
    check(file.digest===cases[name].digest,'This recording differs from the annotated example. Open it as a file instead.')
    next={review:await undecided(file)}
  }
  if(ticket!==change || token!==revision) return
  rememberCase()
  render(next.review,false,true,name)
  restoreFields(next)
  if(!initial) {
    el(name).focus({preventScroll:true})
    el(name).scrollIntoView({block:'nearest'})
  }
}
for(const name of Object.keys(cases)) bind(name,()=>demo(name))
bind('example',()=>{ if(canReplace()) return demo('trial') })
try { await demo('trial',true) }
catch { start(); fail('Could not load the recorded case. Enter your own sentence or open a review.') }
