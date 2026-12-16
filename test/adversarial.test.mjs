import test from 'node:test'
import assert from 'node:assert/strict'
import { pair, compare, decide, assess, validate, diff, parse } from '../web/core.mjs'
import { example } from '../web/example.mjs'

const text='The treatment may help. It did not reduce delays.'
const inputs={...example,original:text,sources:[{...example.sources[0],excerpt:text}]}
const cite=text=>({text,refs:['S1']})
test('an intact citation does not validate a dropped caveat or reversed polarity',async()=>{
  for(const falseClaim of ['The treatment helps. It did not reduce delays.','The treatment may help. It reduced delays.']) {
    const r=await pair(inputs,'local',[cite(falseClaim),cite(text),cite(falseClaim)])
    const record=await validate(await decide(r,{choice:'with',text:falseClaim,reason:'Synthetic fault',refs:['S1']}))
    const c=compare(record)
    assert.equal(c.contrast.refsChanged,false)
    assert.equal(c.contrast.reviewCitation,true)
    const row={id:r.id,digest:record.digest,allowed:[text],wrong:[falseClaim]}
    const [score]=assess({version:1,cases:[row]},[record])
    assert.equal(score.final,'wrong')
    assert.equal(score.outcome,'harmful flip')
    row.wrong=[]
    assert.equal(assess({version:1,cases:[row]},[record])[0].final,'unknown')
  }
})
test('surface variation is still logged and cannot acquire an allowed label',async()=>{
  const r=await pair(inputs,'local',[cite(text),cite(text),cite(text.replace('may help.', 'may  help.'))])
  assert.equal(compare(r).control.spacingOrTerminalPeriodOnly,true)
  assert.equal(compare(r).interpretation,'inconclusive-repeat-varied')
  for(const [a,b] of [['1.5','15'],['Good!','Good?'],['No','No. Yes']]) {
    const sample=await pair(inputs,'local',[cite(a),cite(b),cite(a)])
    assert.equal(compare(sample).contrast.spacingOrTerminalPeriodOnly,false)
  }
})
test('citation reordering and source substitutions remain observable',async()=>{
  const sources=[...inputs.sources,{...inputs.sources[0],id:'S2',excerpt:'A second note.'}]
  const a={text,refs:['S1','S2']},b={text,refs:['S2','S1']}
  const base=await pair({...inputs,sources},'local',[a,b,b])
  const c=compare(base)
  assert.equal(c.control.orderChanged,true)
  assert.equal(c.contrast.refsChanged,true)
  assert.equal(c.interpretation,'inconclusive-repeat-varied')
  const r=await decide(base,{choice:'keep',text,reason:'Checked.',refs:['S1']})
  r.inputs.sources.reverse()
  await assert.rejects(validate(r))
})
test('a replacement spanning several words reads as a single edit',()=>{
  const parts=diff('The gallery is open seven days a week.','The gallery closes on Mondays.')
  assert.deepEqual(parts.filter(p=>p.kind==='remove').map(p=>p.text),['is open seven days a week'])
  assert.deepEqual(parts.filter(p=>p.kind==='insert').map(p=>p.text),['closes on Mondays'])
})
test('overflowing JSON numbers cannot masquerade as null metadata',()=>{
  assert.throws(()=>parse('{"error":1e999}'))
})

test('changed citation membership cannot mask a reversal among retained sources',async()=>{
  const sources=['S1','S2','S3','S4'].map(id=>({...inputs.sources[0],id}))
  const outputs=[['S1','S2','S3'],['S2','S1','S4'],['S4','S2','S1']].map(refs=>({text,refs}))
  const result=compare(await pair({...inputs,sources},'local',outputs))
  for(const delta of [result.contrast,result.control]) {
    assert.equal(delta.orderChanged,true)
    assert.deepEqual(delta.removedRefs,['S3'])
    assert.deepEqual(delta.addedRefs,['S4'])
  }
})

test('changed flags, skin tones and ZWJ emoji are whole graphemes in both projections',()=>{
  for(const [a,b] of [['🇺🇸','🇺🇦'],['👩🏾‍🔬','👨🏾‍🔬']]) {
    assert.deepEqual(diff(a,b),[{kind:'remove',text:a},{kind:'insert',text:b}])
  }
})

test('reject malformed source-only timing metadata',async()=>{
  await assert.rejects(pair(inputs,'source',[],'Title',123))
})
test('literal numeric changes include signs and leading decimals',async()=>{
  const label=compare(await pair(inputs,'supplied',[cite('Site-12'),cite('Site 12')]))
  assert.equal(label.numbersChanged,false)
  for(const [left,right] of [['1e-3','1e3'],['1/2','1-2'],['±5','5']])
    assert.ok(compare(await pair(inputs,'supplied',[cite(left),cite(right)])).numbersChanged)
  for(const num of ['-5','−5','.5','+5',',5','–5','5%','5 %']) {
    const result=compare(await pair(inputs,'supplied',[num,'5'].map(text=>({text,refs:[]}))))
    assert.equal(result.numbersChanged,true)
  }
})
