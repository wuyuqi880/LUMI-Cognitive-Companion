import * as ort from 'onnxruntime-web/wasm'
import {preparePhoto,originalFile} from '../../desktop/src/renderer/src/components/photo.ts'
import labels from '../../desktop/resources/clip-labels.json'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths='/models/'
let segment,vision
const options={executionProviders:['wasm'],graphOptimizationLevel:'all'}
const modelFiles=name=>name==='clip-vision.onnx'?['clip-vision.0.bin','clip-vision.1.bin','clip-vision.2.bin','clip-vision.3.bin','clip-vision.4.bin']:[name]
const model=async name=>{
 const parts=[]
 for(const file of modelFiles(name)){const response=await fetch('/models/'+file);if(!response.ok)throw Error('Model unavailable');parts.push(new Uint8Array(await response.arrayBuffer()))}
 const data=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;for(const p of parts){data.set(p,offset);offset+=p.length}
 return ort.InferenceSession.create(data,options)
}
window.api={
 lifeSegment:async pixels=>{segment??=model('u2netp.onnx').catch(e=>{segment=undefined;throw e});const s=await segment;const out=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',pixels,[1,3,320,320])});return out[s.outputNames[0]].data},
 lifeDetect:async pixels=>{vision??=model('clip-vision.onnx').catch(e=>{vision=undefined;throw e});const s=await vision;const out=await s.run({pixel_values:new ort.Tensor('float32',pixels,[1,3,224,224])});const v=out.image_embeds.data;const norm=Math.hypot(...v);const scores={food:-1,drink:-1,scenery:-1};for(const {kind,v:embedding} of labels)scores[kind]=Math.max(scores[kind],embedding.reduce((a,x,i)=>a+x*v[i],0)/norm);const best=scores.food>scores.drink?'food':'drink';return scores[best]>scores.scenery+.008?best:'scenery'}
}
export async function capture(file,mode='auto'){const p=await preparePhoto(file,mode);return {...p,original:await originalFile(file)}}
export async function cacheAI(){const cache=await caches.open('lumi-models-v1');const names=[...modelFiles('u2netp.onnx'),...modelFiles('clip-vision.onnx'),'ort-wasm-simd-threaded.wasm','ort-wasm-simd-threaded.mjs'];const missing=[];for(const name of names)if(!await cache.match('/models/'+name))missing.push(name);if(missing.length===names.length&&navigator.storage?.estimate){const {quota,usage}=await navigator.storage.estimate();if(Number.isFinite(quota)&&Number.isFinite(usage)&&quota-usage<125000000)throw Error('Not enough browser storage. Free at least 125 MB and retry.')}if(missing.length&&navigator.storage?.persist)await navigator.storage.persist().catch(()=>false);for(const name of missing){const path='/models/'+name;if(!await cache.match(path)){const res=await fetch(path);if(!res.ok)throw Error('Model download failed');await cache.put(path,res)}}}
