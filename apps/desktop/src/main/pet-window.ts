import { BrowserWindow, screen } from 'electron'
import type { DockSide, PetWindowState, QuickKind, WindowRect } from '../shared/pet-types'
import {PET_BASE as BASE,DOCK_HANDLE,clamp,finite,fitPetBounds,dockCandidate,fitQuickBounds,resizeQuickBounds} from './pet-geometry'
export {fitPetBounds} from './pet-geometry'
export type {PetWindowState} from '../shared/pet-types'
type Drag={kind:'move'|'resize';edge:string;x:number;y:number;bounds:WindowRect;native:boolean;fromDock:DockSide|null}
const quickMin=(kind:QuickKind)=>kind==='chat'?{width:320,height:310}:{width:340,height:390}
const quickDefault=(kind:QuickKind)=>kind==='chat'?{width:400,height:445}:{width:420,height:480}
const validRect=(v:unknown):v is WindowRect=>!!v&&typeof v==='object'&&['x','y','width','height'].every(k=>finite((v as Record<string,unknown>)[k]))&&(v as WindowRect).width>0&&(v as WindowRect).height>0
export function normalizePetSettings(raw:unknown):PetWindowState{
  const v=(raw&&typeof raw==='object'?raw:{}) as Partial<PetWindowState>
  return {size:finite(v.size)?clamp(v.size,50,180):100,x:finite(v.x)?v.x:NaN,y:finite(v.y)?v.y:NaN,
    dock:v.dock==='left'||v.dock==='right'?v.dock:null,collapsed:false,quick:false,edgeDock:v.edgeDock!==false,alwaysOnTop:v.alwaysOnTop!==false,
    dockPreview:null,dragging:false,quickChatBounds:validRect(v.quickChatBounds)?v.quickChatBounds:undefined,quickReminderBounds:validRect(v.quickReminderBounds)?v.quickReminderBounds:undefined}
}
export class PetWindow{
  state:PetWindowState
  private full:WindowRect
  private drag?:Drag
  private quickKind:QuickKind='chat'
  private quickBounds?:WindowRect
  private lastBounds?:WindowRect
  constructor(private win:BrowserWindow,raw:unknown,private notify:(state:PetWindowState)=>void,drop?:Electron.Point){
    this.state=normalizePetSettings(raw)
    const old=win.getBounds(),area=screen.getDisplayMatching(old).workArea,saved=finite(this.state.x)&&finite(this.state.y)
    let x=saved?this.state.x:old.x+old.width-BASE.width,y=saved?this.state.y:old.y+old.height-BASE.height
    if(drop){x=drop.x-BASE.width*this.state.size/200;y=drop.y-BASE.height*this.state.size/300;this.state.dock=null}
    const work=drop||saved?screen.getDisplayNearestPoint({x:drop?.x??x,y:drop?.y??y}).workArea:area
    this.full=fitPetBounds(this.state.size,x,y,work)
    if(!this.state.edgeDock)this.state.dock=null
    this.win.setAlwaysOnTop(this.state.alwaysOnTop,'floating')
    if(this.state.dock){this.full.x=this.state.dock==='left'?work.x:work.x+work.width-this.full.width;this.collapse()}
    else this.applyFull()
  }
  private emit():void{if(this.win.isDestroyed())return;this.state.x=this.full.x;this.state.y=this.full.y;this.notify({...this.state})}
  private bounds(b:WindowRect):void{
    if(this.win.isDestroyed())return
    const last=this.lastBounds
    if(last&&last.x===b.x&&last.y===b.y&&last.width===b.width&&last.height===b.height)return
    this.lastBounds={...b};this.win.setBounds(b,false)
  }
  private applyFull():void{this.bounds(this.full);this.emit()}
  private work():Electron.Rectangle{return screen.getDisplayMatching(this.full).workArea}
  dispose():void{this.drag=undefined}
  preferences(edgeDock:unknown,alwaysOnTop:unknown):void{
    if(typeof alwaysOnTop==='boolean'){this.state.alwaysOnTop=alwaysOnTop;this.win.setAlwaysOnTop(alwaysOnTop,'floating')}
    if(typeof edgeDock==='boolean'){this.state.edgeDock=edgeDock;if(!edgeDock){this.state.dock=null;this.state.dockPreview=null;this.expand()}}
    this.emit()
  }
  resize(size:unknown):void{
    if(!finite(size)||this.state.quick||this.state.dragging)return
    this.expand();this.state.size=clamp(Math.round(size/5)*5,50,180)
    this.full=fitPetBounds(this.state.size,this.full.x,this.full.y,this.work());this.applyFull()
  }
  start(kind:unknown,edge:unknown,x:unknown,y:unknown,native:unknown=false):void{
    if(this.drag||!finite(x)||!finite(y)||(kind!=='move'&&kind!=='resize')||this.win.isDestroyed())return
    if(kind==='resize'&&(typeof edge!=='string'||!['n','s','e','w','ne','nw','se','sw'].includes(edge)))return
    if(this.state.collapsed&&kind==='resize')return
    const point=native===true?screen.getCursorScreenPoint():{x,y}
    const fromDock=this.state.collapsed?this.state.dock:null
    let b={...(this.state.quick?this.quickBounds??this.win.getBounds():this.full)}
    if(fromDock){
      const a=this.work()
      b=fitPetBounds(this.state.size,fromDock==='left'?a.x:a.x+a.width-b.width,point.y-b.height/2,a)
      this.full=b;this.state.collapsed=false;this.state.dockPreview=fromDock
      this.bounds(b)
    }
    this.drag={kind,edge:typeof edge==='string'?edge:'',x:point.x,y:point.y,bounds:b,native:native===true,fromDock}
    this.state.dock=null;this.state.dragging=true;this.emit()
    // Motion is driven only by captured pointermove events with the primary button held.
    // Never poll the cursor after a renderer misses pointerup.
  }
  move(x:unknown,y:unknown):void{
    if(!this.drag||!finite(x)||!finite(y))return
    if(this.drag.native){const p=screen.getCursorScreenPoint();this.moveAt(p.x,p.y)}else this.moveAt(x,y)
  }
  private moveAt(x:number,y:number):void{
    const d=this.drag;if(!d)return
    const dx=x-d.x,dy=y-d.y,b=d.bounds
    const work=d.kind==='resize'?screen.getDisplayMatching(b).workArea:screen.getDisplayNearestPoint({x:Math.round(x),y:Math.round(y)}).workArea
    if(this.state.quick){
      const min=quickMin(this.quickKind)
      this.quickBounds=d.kind==='move'?fitQuickBounds({...b,x:b.x+dx,y:b.y+dy},work,min):resizeQuickBounds(b,d.edge,dx,dy,work,min)
      this.bounds(this.quickBounds);return
    }
    if(d.kind==='move'){
      let rawX=b.x+dx,rawY=b.y+dy
      const previous=this.state.dockPreview
      const next=this.state.edgeDock?dockCandidate(rawX,b.width,x,work,previous):null
      // Anchor a pet pulled from the collapsed strip under the pointer without a jump.
      if(d.fromDock&&previous&&!next){
        rawX=x-b.width/2;rawY=y-b.height/2
        d.bounds={...b,x:rawX,y:rawY};d.x=x;d.y=y;d.fromDock=null
      }
      this.full=fitPetBounds(this.state.size,rawX,rawY,work)
      if(next)this.full.x=next==='left'?work.x:work.x+work.width-this.full.width
      this.bounds(this.full)
      if(next!==previous){this.state.dockPreview=next;this.emit()}
      return
    }
    const horizontal=d.edge.includes('w')?-dx:d.edge.includes('e')?dx:0
    const vertical=d.edge.includes('n')?-dy:d.edge.includes('s')?dy:0
    const delta=Math.abs(horizontal/BASE.width)>Math.abs(vertical/BASE.height)?horizontal/BASE.width:vertical/BASE.height
    const size=clamp((b.width/BASE.width+delta)*100,50,180)
    const target=fitPetBounds(size,b.x,b.y,work)
    const nx=d.edge.includes('w')?b.x+b.width-target.width:b.x
    const ny=d.edge.includes('n')?b.y+b.height-target.height:b.y
    this.state.size=Math.round(size);this.full=fitPetBounds(size,nx,ny,work);this.bounds(this.full)
  }
  end():void{
    const d=this.drag;if(!d)return
    // Commit the last verified held-button motion, not a later hovering cursor position.
    this.dispose();this.state.dragging=false
    if(this.state.quick){this.saveQuick();this.emit();return}
    this.state.dock=d.kind==='move'?this.state.dockPreview:null
    this.state.dockPreview=null
    if(this.state.dock)this.collapse();else this.applyFull()
  }
  expand():void{
    if(!this.state.collapsed)return
    this.state.collapsed=false;this.state.dock=null;this.state.dockPreview=null;this.applyFull()
  }
  collapse():void{
    if(!this.state.dock||this.state.quick)return
    // Windows clamps very narrow frameless windows to ~32 DIP. Render a 16 DIP tab within the minimum native width.
    const a=this.work(),w=Math.min(Math.max(32,DOCK_HANDLE.width),a.width),h=Math.min(DOCK_HANDLE.height,a.height)
    this.state.collapsed=true
    this.full.x=this.state.dock==='left'?a.x:a.x+a.width-this.full.width
    this.bounds({x:this.state.dock==='left'?a.x:a.x+a.width-w,y:Math.round(clamp(this.full.y+(this.full.height-h)/2,a.y,a.y+a.height-h)),width:w,height:h})
    this.emit()
  }
  keepOpen(_hold:unknown):void{/* Docking is gesture-only; hovering/leaving never changes the window. */}
  private saveQuick():void{if(!this.quickBounds)return;if(this.quickKind==='chat')this.state.quickChatBounds={...this.quickBounds};else this.state.quickReminderBounds={...this.quickBounds}}
  quick(open:unknown,kind:unknown='chat'):void{
    if(open===true&&!this.state.quick){
      this.expand();this.dispose();this.state.quick=true;this.state.dragging=false;this.quickKind=kind==='reminder'?'reminder':'chat'
      const saved=this.quickKind==='chat'?this.state.quickChatBounds:this.state.quickReminderBounds
      const a=saved?screen.getDisplayNearestPoint({x:saved.x,y:saved.y}).workArea:this.work()
      const def=quickDefault(this.quickKind)
      this.quickBounds=fitQuickBounds(saved??{x:this.full.x+this.full.width-def.width,y:this.full.y+this.full.height-def.height,...def},a,quickMin(this.quickKind))
      this.bounds(this.quickBounds);this.win.focus();this.emit()
    }else if(open===false&&this.state.quick){this.saveQuick();this.dispose();this.state.quick=false;this.state.dragging=false;this.quickBounds=undefined;this.applyFull()}
  }
}
