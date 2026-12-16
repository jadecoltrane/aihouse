// Pure UI policy; no scene, network or state-machine dependencies.
export type SceneAction = "journal" | "projects" | "f1" | "f2" | "f3" | "restore";
export type SheetKind = "member" | "drawer" | "detail";
export type DrawerTab = "journal" | "projects" | "workbench";
export type SheetHeight = 45 | 65 | 70 | 88;
export const TAP_SLOP = 9;
export const TAP_MS = 300;
export const HOLD_MS = 600;
/** 统一抽屉（手账/议事/工作台）默认约 70dvh，切页签不跳高度；
 *  成员卡和全员详情保持 65，长文/详情展开时才升到 88。 */
export function defaultSheetHeight(kind: SheetKind): SheetHeight { return kind==="drawer"?70:65; }
export function dragSheet(height: SheetHeight, delta: number): SheetHeight | null {
  if(delta>64)return null;
  if(delta< -48)return 88;
  return height;
}
type Sample = {id:number;x:number;y:number;time:number};
export function createTapTracker(){
  const pointers=new Set<number>();
  let start:Sample|null=null,blocked=false;
  return {
    down(s:Sample){pointers.add(s.id);if(pointers.size===1){start=s;blocked=false;}else blocked=true;},
    move(s:Sample){if(start&&s.id===start.id&&Math.hypot(s.x-start.x,s.y-start.y)>TAP_SLOP)blocked=true;},
    up(s:Sample):"tap"|"hold"|null{
      const first=start;const valid=!!first&&first.id===s.id&&!blocked&&pointers.size===1&&Math.hypot(s.x-first.x,s.y-first.y)<=TAP_SLOP;
      pointers.delete(s.id);if(!pointers.size){start=null;blocked=false;}
      if(!valid||!first)return null;
      const elapsed=s.time-first.time;
      return elapsed>=HOLD_MS?"hold":elapsed>=0&&elapsed<=TAP_MS?"tap":null;
    },
    cancel(id:number){if(!pointers.delete(id))return false;blocked=true;if(!pointers.size)start=null;return true;},
    reset(){pointers.clear();start=null;blocked=false;}
  };
}
export function createFloorDoubleTap(){
  let last:{floor:string;x:number;y:number;time:number}|null=null;
  return (floor:string|null,x:number,y:number,time:number)=>{
    if(!floor){last=null;return false;}
    const hit=!!last&&last.floor===floor&&time-last.time>=0&&time-last.time<=340&&Math.hypot(x-last.x,y-last.y)<=28;
    last=hit?null:{floor,x,y,time};return hit;
  };
}
export type DayMode = "auto" | "morning" | "day" | "dusk" | "night";
export function nextDayMode(mode:DayMode):DayMode {return ({auto:"morning",morning:"day",day:"dusk",dusk:"night",night:"auto"} as const)[mode];}
export function dockRing(status:"working"|"idle",reviewPending=false){return status==="working"?"working":reviewPending?"review":"idle";}
export function newActivity(previous:number|null, next:number|null){return previous!==null&&next!==null&&next>previous;}
