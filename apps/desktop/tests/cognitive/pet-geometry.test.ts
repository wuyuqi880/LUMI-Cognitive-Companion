import test from 'node:test'
import assert from 'node:assert/strict'
import {dockCandidate,fitPetBounds,fitQuickBounds,resizeQuickBounds,DOCK_HANDLE} from '../../src/main/pet-geometry.ts'
const area={x:0,y:0,width:1440,height:900}
test('dock entry works from the cursor and the pet overlap',()=>{
  assert.equal(dockCandidate(0,280,20,area,null),'left')
  assert.equal(dockCandidate(1160,280,1420,area,null),'right')
  assert.equal(dockCandidate(1220,280,1350,area,null),'right')
  assert.equal(dockCandidate(500,280,600,area,null),null)
})
test('hysteresis prevents edge jitter and allows re-entry without releasing',()=>{
  assert.equal(dockCandidate(1160,280,1390,area,'right'),'right')
  assert.equal(dockCandidate(1050,280,1300,area,'right'),null)
  assert.equal(dockCandidate(1160,280,1420,area,null),'right')
  assert.equal(dockCandidate(0,280,10,area,'right'),'left')
})
test('negative-origin secondary display and oversize pets are constrained',()=>{
  const secondary={x:-1280,y:25,width:1280,height:720}
  assert.equal(dockCandidate(-1280,280,-1260,secondary,null),'left')
  assert.equal(dockCandidate(-280,280,-8,secondary,null),'right')
  const b=fitPetBounds(180,-2000,-40,secondary)
  assert.ok(b.x>=secondary.x&&b.y>=secondary.y&&b.x+b.width<=0&&b.y+b.height<=745)
})
test('quick windows resize independently and preserve opposite edge',()=>{
 const b={x:500,y:300,width:420,height:480},min={width:340,height:390}
 const a=resizeQuickBounds(b,'nw',-50,-20,area,min)
 assert.deepEqual(a,{x:450,y:280,width:470,height:500})
 const c=resizeQuickBounds(b,'se',-1000,-1000,area,min)
 assert.deepEqual(c,{x:500,y:300,width:340,height:390})
 assert.deepEqual(fitQuickBounds({...b,x:2000,y:2000},area,min),{x:1020,y:420,width:420,height:480})
 assert.equal(DOCK_HANDLE.width,16)
 assert.equal(DOCK_HANDLE.height,54)
})
