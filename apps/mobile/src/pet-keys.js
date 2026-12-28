// The keyboard in front of the companion: the same 65 % layout and the same corners as in
// apps/desktop/src/renderer/public/kurocat/pet/renderer.js. The web needs only this part of that
// file; tests/pet.test.mjs compares the two.
const rows=[
  ['ESC','1','2','3','4','5','6','7','8','9','0','-','=',['⌫',2]],
  [['⇥',1.5],'Q','W','E','R','T','Y','U','I','O','P','[',']',['\\',1.5]],
  [['⇪',1.75],'A','S','D','F','G','H','J','K','L',';','\'',['↵',2.25]],
  [['⇧',2.25],'Z','X','C','V','B','N','M',',','.','/',['⇧',1.75],'↑'],
  [['⌃',1.25],['⌥',1.25],['⌘',1.25],['space',6.25],'⌘','⌥','←','↓','→']
]
const accents=new Set(['0_0','2_12'])
export const KEYCAPS=rows.flatMap((row,r)=>{
  const keys=row.map(k=>Array.isArray(k)?k:[k,1]),total=keys.reduce((n,[,w])=>n+w,0);let x=0
  return keys.map(([legend,w],c)=>{const id=r+'_'+c,cap={id,row:r,xUnits:x/total,widthUnits:w/total,legend,isSpace:legend==='space',isAccent:accents.has(id)};x+=w;return cap})
})
export function screenQuadPoint(u,v){
  const top={x:109+172*u,y:242},bottom={x:103+184*u,y:287}
  return {x:top.x+(bottom.x-top.x)*v,y:top.y+(bottom.y-top.y)*v}
}
const byCode=new Map([['Escape','0_0'],['Backquote','0_0'],['Minus','0_11'],['Equal','0_12'],['Backspace','0_13'],['Tab','1_0'],['BracketLeft','1_11'],['BracketRight','1_12'],['Backslash','1_13'],['CapsLock','2_0'],['Semicolon','2_10'],['Quote','2_11'],['Enter','2_12'],['NumpadEnter','2_12'],
  ['ShiftLeft','3_0'],['Comma','3_8'],['Period','3_9'],['Slash','3_10'],['ShiftRight','3_11'],['ArrowUp','3_12'],['ControlLeft','4_0'],['ControlRight','4_0'],['AltLeft','4_1'],['MetaLeft','4_2'],['Space','4_3'],['MetaRight','4_4'],['AltRight','4_5'],['ArrowLeft','4_6'],['ArrowDown','4_7'],['ArrowRight','4_8']])
for(const cap of KEYCAPS){if(/^[A-Z]$/.test(cap.legend))byCode.set('Key'+cap.legend,cap.id);if(/^\d$/.test(cap.legend))byCode.set('Digit'+cap.legend,cap.id)}
const byId=new Map(KEYCAPS.map(c=>[c.id,c]))
export const capOf=code=>byId.get(byCode.get(code))
/** Where a paw lands for a key: the companion sits behind the keyboard, so both axes are turned. */
export const pawPoint=cap=>screenQuadPoint(1-(cap.xUnits+cap.widthUnits*.5),1-(cap.row+.5)/5)

globalThis.KuroRenderer??={KEYCAPS,screenQuadPoint}
