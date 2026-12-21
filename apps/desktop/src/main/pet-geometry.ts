import type {DockSide,WindowRect} from '../shared/pet-types'

export const PET_BASE={width:280,height:285}
export const DOCK_HANDLE={width:16,height:54}
export const clamp=(v:number,lo:number,hi:number)=>Math.min(Math.max(v,lo),Math.max(lo,hi))
export const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
export function fitPetBounds(size:number,x:number,y:number,area:WindowRect):WindowRect{
  const factor=Math.min(clamp(size,50,180)/100,area.width/PET_BASE.width,area.height/PET_BASE.height)
  const width=Math.round(PET_BASE.width*factor),height=Math.round(PET_BASE.height*factor)
  return {x:Math.round(clamp(x,area.x,area.x+area.width-width)),y:Math.round(clamp(y,area.y,area.y+area.height-height)),width,height}
}
/** Reachable even when grabbing at a pet's outer edge. Hysteresis prevents oscillation. */
export function dockCandidate(rawX:number,width:number,cursorX:number,area:WindowRect,previous:DockSide|null):DockSide|null{
  const right=area.x+area.width,enter=clamp(width*.16,20,54)
  const leave=Math.max(enter+22,Math.min(width*.24,78))
  const leftGap=cursorX-area.x,rightGap=right-cursorX
  if(previous==='left'&&leftGap<leave)return 'left'
  if(previous==='right'&&rightGap<leave)return 'right'
  const leftOverlap=area.x-rawX,rightOverlap=rawX+width-right
  if(leftGap<=enter||leftOverlap>=width*.2&&leftGap<=Math.max(enter,width*.4))return 'left'
  if(rightGap<=enter||rightOverlap>=width*.2&&rightGap<=Math.max(enter,width*.4))return 'right'
  return null
}
export function fitQuickBounds(b:WindowRect,area:WindowRect,min:{width:number;height:number}):WindowRect{
  const width=Math.round(clamp(b.width,Math.min(min.width,area.width),area.width))
  const height=Math.round(clamp(b.height,Math.min(min.height,area.height),area.height))
  return {x:Math.round(clamp(b.x,area.x,area.x+area.width-width)),y:Math.round(clamp(b.y,area.y,area.y+area.height-height)),width,height}
}
export function resizeQuickBounds(b:WindowRect,edge:string,dx:number,dy:number,area:WindowRect,min:{width:number;height:number}):WindowRect{
  let l=b.x,r=b.x+b.width,t=b.y,bottom=b.y+b.height
  const minW=Math.min(min.width,area.width),minH=Math.min(min.height,area.height)
  if(edge.includes('w'))l=clamp(l+dx,area.x,r-minW)
  if(edge.includes('e'))r=clamp(r+dx,l+minW,area.x+area.width)
  if(edge.includes('n'))t=clamp(t+dy,area.y,bottom-minH)
  if(edge.includes('s'))bottom=clamp(bottom+dy,t+minH,area.y+area.height)
  return fitQuickBounds({x:l,y:t,width:r-l,height:bottom-t},area,min)
}
