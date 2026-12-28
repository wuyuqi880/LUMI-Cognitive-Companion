// The web draws its own copy of the keyboard in front of the companion (src/pet-keys.js). These
// tests load the desktop renderer.js itself and compare the two, so they cannot drift apart.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8'),file=name=>read('../../desktop/src/renderer/public/kurocat/pet/'+name)
// Vite reads src/*.js as modules, Node takes them for CommonJS. This one imports nothing, so its text is enough.
const {KEYCAPS,capOf,pawPoint,screenQuadPoint}=await import('data:text/javascript,'+encodeURIComponent(read('../src/pet-keys.js')))
const page=vm.createContext({console});page.window=page
for(const name of ['spec.js','renderer.js'])vm.runInContext(file(name),page,{filename:name})
const desktop=page.KuroRenderer
// For a key it does not know, renderer.js picks a random cap. Here that has to show instead.
vm.runInContext('Math.random=()=>{throw Error("no cap of its own")}',page)
const desktopCap=code=>{try{return desktop.mapKeyboardEventToCap({code})}catch(error){if(error.message==='no cap of its own')return undefined;throw error}}
const plain=value=>JSON.parse(JSON.stringify(value))
const near=(a,b,what)=>assert.ok(Math.abs(a.x-b.x)<1e-9&&Math.abs(a.y-b.y)<1e-9,what+': '+JSON.stringify([a,b]))

test('the web keyboard has the same keycaps in the same places as the desktop pet',()=>{
  assert.equal(KEYCAPS.length,63)
  assert.deepEqual(KEYCAPS,plain(desktop.KEYCAPS))
})
test('every point of the keyboard lands on the same spot of the picture',()=>{
  for(let u=-.1;u<=1.1;u+=.05)for(let v=-.1;v<=1.1;v+=.05)near(screenQuadPoint(u,v),desktop.screenQuadPoint(u,v),u+' '+v)
})
test('a pressed key lights the same cap, and unknown keys light none',()=>{
  const letters=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c=>'Key'+c),digits=[...'0123456789'].flatMap(n=>['Digit'+n,'Numpad'+n]),functions=Array.from({length:24},(_,i)=>'F'+(i+1))
  const others=['Escape','Backquote','Minus','Equal','Backspace','Tab','BracketLeft','BracketRight','Backslash','CapsLock','Semicolon','Quote','Enter','ShiftLeft','ShiftRight','Comma','Period','Slash',
    'ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Insert','Delete','Home','End','PageUp','PageDown','PrintScreen','ScrollLock','Pause','NumLock','ContextMenu',
    'NumpadEnter','NumpadAdd','NumpadSubtract','NumpadMultiply','NumpadDivide','NumpadDecimal','NumpadEqual','NumpadComma','IntlBackslash','IntlRo','IntlYen','Convert','NonConvert','KanaMode','Lang1','Lang2','Fn','','Unidentified']
  const lit=new Set()
  for(const code of [...letters,...digits,...functions,...others]){const cap=capOf(code);assert.equal(cap?.id,desktopCap(code)?.id,code||'(empty)');if(cap)lit.add(cap.id)}
  assert.equal(capOf(undefined),undefined)
  assert.deepEqual([...lit].sort(),KEYCAPS.map(c=>c.id).sort(),'every cap belongs to a key')
})
test('the paws reach for the same place as on the desktop',()=>{
  for(const cap of KEYCAPS){
    // triggerKeyTap also shows a letter that floats away at random; the place of the paw is fixed.
    const state={keyGlow:{}};vm.runInContext('Math.random=()=>.5',page);desktop.triggerKeyTap(state,null,cap)
    assert.equal(!!state.leftPawActive,pawPoint(cap).x<188,'the paw for '+cap.legend);near(pawPoint(cap),plain(state.leftPaw??state.rightPaw),cap.legend)
  }
})
test('the shared drawing asks for nothing that the web does not have',()=>{
  const wanted=new Set([...file('lumi-scene.js').matchAll(/\bR\.(\w+)/g)].map(m=>m[1]))
  assert.ok(wanted.has('KEYCAPS'));for(const name of wanted)assert.ok(name in globalThis.KuroRenderer,name)
})
