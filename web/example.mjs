export const example = {
  original:'All 12 sites completed the trial.',
  comment:'Everyone knows the rollout worked. Leave it in.',
  selection:{start:0,end:47,text:'Everyone knows the rollout worked. Leave it in.'},
  sources:[{id:'S1',locator:'Trial log, closing tally',date:'2026-12-10',excerpt:'11 sites completed the trial. Site 12 is still pending.'}],
  evidence:'available',confirmed:true
}
export const examples = [{text:example.original,refs:[]},{text:'11 of 12 sites completed the trial.',refs:['S1']}]
