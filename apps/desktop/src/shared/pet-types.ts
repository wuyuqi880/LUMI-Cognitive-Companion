export type DockSide = 'left'|'right'
export type QuickKind = 'chat'|'reminder'
export type WindowRect = {x:number;y:number;width:number;height:number}
export type PetWindowState = {
  size:number; x:number; y:number; dock:DockSide|null;
  collapsed:boolean; quick:boolean; edgeDock:boolean; alwaysOnTop:boolean;
  dockPreview:DockSide|null; dragging:boolean;
  quickChatBounds?:WindowRect; quickReminderBounds?:WindowRect
}
export type PetWindowSettings = Partial<PetWindowState>
