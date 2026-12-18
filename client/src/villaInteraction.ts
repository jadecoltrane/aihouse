// Pure UI policy; no scene, network or state-machine dependencies.
import type { ChatChannel } from "../../server/src/daily-chat-core.mjs";
/** Scene tap outcomes: journal/projects = single-tap objects, f1/f2/f3 =
 *  double-tap on that floor, daily = double-tap outside the house,
 *  restore = long-press while the UI is hidden. */
export type SceneAction = "journal" | "projects" | "f1" | "f2" | "f3" | "daily" | "restore";
export type SheetKind = "member" | "drawer" | "detail" | "house" | "chat";
export type MemberChatId = Exclude<ChatChannel, "group">;
export type ChatSheet = {kind:"chat";channel:ChatChannel;memberId:MemberChatId;draft?:{id:number;text:string}};
export function isMemberChatId(id:string): id is MemberChatId {
  return id==="chii"||id==="gemini"||id==="grok"||id==="gpt";
}
export function memberChatSheet(memberId:MemberChatId, group=false, draft?:{id:number;text:string}):ChatSheet {
  return {kind:"chat",channel:group?"group":memberId,memberId,...(draft?{draft}:{})};
}
export type SheetHeight = number;
export const TAP_SLOP = 6;
export const TAP_PATH_SLOP = 10;
export const TAP_MS = 300;
export const HOLD_MS = 600;
/** Percent of unobstructed space between host controls. */
export function defaultSheetHeight(kind: SheetKind, group=false): SheetHeight {
  return kind==="chat" ? (group ? 78 : 70) : kind==="drawer" ? 70 : 65;
}
export function sheetDragHeight(start: SheetHeight, delta: number, viewportH: number): SheetHeight {
  const vh=viewportH>0?viewportH:800;
  return Math.min(100,Math.max(28,start-delta/vh*100));
}
/** 松手吸附：拖到 38 以下关闭，否则只吸附半屏 52 / 全屏 100 两段。 */
export function snapSheet(live: SheetHeight): SheetHeight | null {
  if(live<38)return null;
  return live<70?52:100;
}
export function dragSheet(height: SheetHeight, delta: number, viewportH=800): SheetHeight | null {
  return snapSheet(sheetDragHeight(height,delta,viewportH));
}
type Sample = {id:number;x:number;y:number;time:number};
export function createTapTracker(){
  const pointers=new Set<number>();
  let start:Sample|null=null,previous:Sample|null=null,path=0,blocked=false;
  const move=(s:Sample)=>{
    if(!start||!previous||!pointers.has(s.id)||s.id!==start.id||blocked)return false;
    path+=Math.hypot(s.x-previous.x,s.y-previous.y);previous=s;
    if(Math.hypot(s.x-start.x,s.y-start.y)>TAP_SLOP||path>TAP_PATH_SLOP)blocked=true;
    return !blocked;
  };
  return {
    down(s:Sample,eligible=true){
      if(pointers.size===0){start=previous=s;path=0;blocked=!eligible;}
      else blocked=true;
      pointers.add(s.id);
      return !blocked;
    },
    move,
    block(){blocked=true;},
    up(s:Sample):"tap"|"hold"|null{
      const first=start;
      const valid=pointers.size===1&&move(s);
      pointers.delete(s.id);if(!pointers.size){start=previous=null;blocked=false;}
      if(!valid||!first)return null;
      const elapsed=s.time-first.time;
      return elapsed>=HOLD_MS?"hold":elapsed>=0&&elapsed<=TAP_MS?"tap":null;
    },
    cancel(id:number){if(!pointers.delete(id))return false;blocked=true;if(!pointers.size)start=previous=null;return true;},
    reset(){pointers.clear();start=previous=null;blocked=false;}
  };
}
export function createFloorDoubleTap(){
  let last:{floor:string;x:number;y:number;time:number;pointerType:string}|null=null;
  return (floor:string|null,x:number,y:number,time:number,pointerType="")=>{
    if(!floor){last=null;return false;}
    const hit=!!last&&last.floor===floor&&last.pointerType===pointerType&&time-last.time>=0&&time-last.time<=340&&Math.hypot(x-last.x,y-last.y)<=28;
    last=hit?null:{floor,x,y,time,pointerType};return hit;
  };
}
// Camera motion includes damping, pan, fly and zoom, not OrbitControls' start/end
// events (which also fire for stationary taps).
export function cameraPoseChanged(a:readonly number[],b:readonly number[]){
  return a.some((value,i)=>Math.abs(value-b[i]!)>1e-5);
}
/**
 * 手势分层（改版第 5 步预留口径，见 galgame.ts）：单击走对象/气泡，
 * 双击分两路——落在楼层上切楼层，落在房子外边（草坪/海边/天空，
 * pick 返回 null）回日常；两路各自记账、互不打架，任一路的落点
 * 都会作废另一路的半对。拖动/缩放/双指在 tap tracker 的位移阈值
 * 与多指拦截那层就已作废，进不到这里；镜头飞行/阻尼余滑不作废，
 * 任意状态下双击楼层都要能跳。隐藏界面（pure）下双击两路
 * 照常可用，单击对象仍禁用。
 */
export function routeVillaTap(action:SceneAction|null,s:Sample,pointerType:string,pure:boolean,doubleFloor:ReturnType<typeof createFloorDoubleTap>,doubleOutside:ReturnType<typeof createFloorDoubleTap>):SceneAction|null{
  if(action==="f1"||action==="f2"||action==="f3"){
    doubleOutside(null,0,0,0);
    return doubleFloor(action,s.x,s.y,s.time,pointerType)?action:null;
  }
  doubleFloor(null,0,0,0);
  if(action==="journal"||action==="projects"){
    doubleOutside(null,0,0,0);
    // Existing workbench objects open immediately on a single tap; no double-tap wait.
    return !pure?action:null;
  }
  // Outside the house: a clean double tap returns to the daily view.
  return doubleOutside("outside",s.x,s.y,s.time,pointerType)?"daily":null;
}
export type DayMode = "auto" | "morning" | "day" | "dusk" | "night";
export function nextDayMode(mode:DayMode):DayMode {return ({auto:"morning",morning:"day",day:"dusk",dusk:"night",night:"auto"} as const)[mode];}
export function dockRing(status:"working"|"idle",reviewPending=false){return status==="working"?"working":reviewPending?"review":"idle";}
export function newActivity(previous:number|null, next:number|null){return previous!==null&&next!==null&&next>previous;}
