// Pure UI policy; no scene, network or state-machine dependencies.
import type { ChatChannel } from "../../server/src/daily-chat-core.mjs";
import type { FloorView } from "./houseConfig";
/** Scene tap outcomes: enter-house = double tap on the house in the far
 *  layer, journal/projects = single-tap objects in the mid layer,
 *  f1/f2/f3 = double-tap on that floor in the mid layer, retreat =
 *  double-tap blank/outside or pinch-shrink (one layer back),
 *  restore = long-press while the UI is hidden. */
export type SceneAction = "enter-house" | "journal" | "projects" | "f1" | "f2" | "f3" | "retreat" | "restore" | MemberChatId;
export type MemberChatId = Exclude<ChatChannel, "group">;
export function isMemberChatId(id:string): id is MemberChatId {
  return id==="chii"||id==="gemini"||id==="grok"||id==="gpt";
}
/**
 * 分层视角（方案 A，Jade 2026-12-21 拍板）：远景是完整外壳
 * （show 观赏 / coast 海滨全景，不显示也不加载住户模型），
 * 中景是剖面看小人活动（daily 日常为整栋，f1/f2/f3 双击只看
 * 该层，open/living/studio 是中景子视角），近景是单点住户的
 * 房间聚焦。进层：远景双击房子 → 中景（2026-12-21 Jade 改，单击不进），中景单击住户 → 近景。
 * 退层：双击空白/屋外或双指捏合缩小，一次退一层
 * （近景 → 中景 → 远景），不设远景按钮（Jade 定）。
 */
export type VillaLayer = "far" | "mid" | "near";
export function layerForView(view:FloorView,member?:string|null):VillaLayer{
  if(member||view==="focus")return "near";
  return view==="show"||view==="coast"?"far":"mid";
}
/** 退一层落到哪个视角：中景子视角先回整栋 daily，daily 回远景
 *  show，远景已是最外层返回 null。近景退层由 App 关住户聚焦，
 *  回到进来时的中景视角，不走这里。 */
export function retreatView(view:FloorView):FloorView|null{
  if(view==="show"||view==="coast"||view==="focus")return null;
  return view==="daily"?"show":"daily";
}
export const TAP_SLOP = 6;
export const TAP_PATH_SLOP = 10;
export const TAP_MS = 300;
export const HOLD_MS = 600;
type Sample = {id:number;x:number;y:number;time:number};
export function createTapTracker(){
  const pointers=new Set<number>();
  let start:Sample|null=null,previous:Sample|null=null,path=0,blocked=false,houseTouch=false;
  const move=(s:Sample)=>{
    if(!start||!previous||!pointers.has(s.id)||s.id!==start.id||blocked)return false;
    path+=Math.hypot(s.x-previous.x,s.y-previous.y);previous=s;
    if(Math.hypot(s.x-start.x,s.y-start.y)>(houseTouch?10:TAP_SLOP)||path>(houseTouch?18:TAP_PATH_SLOP))blocked=true;
    return !blocked;
  };
  return {
    down(s:Sample,eligible=true,farTouch=false){
      if(pointers.size===0){start=previous=s;path=0;houseTouch=farTouch;blocked=!eligible;}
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
    const radius=floor==="house"&&pointerType==="touch"?44:28;
    const hit=!!last&&last.floor===floor&&last.pointerType===pointerType&&time-last.time>=0&&time-last.time<=340&&Math.hypot(x-last.x,y-last.y)<=radius;
    last=hit?null:{floor,x,y,time,pointerType};return hit;
  };
}
/**
 * 双指捏合缩小退层：两指距离从最宽处收拢到 72% 以下、且起始
 * 间距够大（≥56px，防抖动误判），在松开一指时触发一次退层。
 * 松开才触发是刻意的：捏合途中 OrbitControls 还在 dolly，
 * 中途抢镜头会和它的指针账打架；松开后飞行管线接管，
 * 手感是「捏小、放开、退一层」。捏合放大（拉开）不退层，
 * 照常缩放看细节；远景层捏合缩小也照常缩放（已是最外层，
 * 由调用方按 layer 决定要不要退）。
 */
export function createPinchRetreat(){
  const points=new Map<number,{x:number;y:number}>();
  let peak=0,active=false;
  const dist=()=>{
    const [a,b]=[...points.values()];
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;
  };
  return {
    down(s:Sample){
      points.set(s.id,{x:s.x,y:s.y});
      if(points.size===2){peak=dist();active=peak>=56;}
      else if(points.size>2)active=false;
    },
    move(s:Sample){
      if(!points.has(s.id))return;
      points.set(s.id,{x:s.x,y:s.y});
      if(active&&points.size===2)peak=Math.max(peak,dist());
    },
    /** 松开一指时结算：这次捏合是否构成退层。 */
    up(s:Sample):boolean{
      const was=active&&points.size===2;
      const end=was?dist():0;
      points.delete(s.id);
      if(points.size<2)active=false;
      return was&&peak>=56&&end<=peak*.72;
    },
    cancel(id:number){points.delete(id);if(points.size<2)active=false;},
    reset(){points.clear();peak=0;active=false;}
  };
}
/**
 * 手势分层（方案 A）：远景双击房子（楼层/家具命中都算房子）
 * 进中景，单击房子不动作；中景单击对象/住户、双击楼层只看该层；近景双击
 * 房间空白退回中景（单击住户可换人，家具/楼层单点不动作，
 * 免得聊天时误触跳层）；双击房子外边（草坪/海边/天空，
 * pick 返回 null）任意层退一层。双击两路各自记账、互不打架，
 * 任一路的落点都会作废另一路的半对。拖动/缩放/双指在 tap
 * tracker 的位移阈值与多指拦截那层就已作废，进不到这里；
 * 镜头飞行/阻尼余滑不作废，任意状态下双击都要能跳。
 * 隐藏界面（pure）下进层/退层/双击楼层照常可用，
 * 单击对象与住户仍禁用。
 */
export function routeVillaTap(action:SceneAction|null,s:Sample,pointerType:string,pure:boolean,doubleFloor:ReturnType<typeof createFloorDoubleTap>,doubleOutside:ReturnType<typeof createFloorDoubleTap>,layer:VillaLayer="mid"):SceneAction|null{
  if(layer==="far"&&action){
    // 远景双击房子才进中景：第一下只记账（楼层/家具/对象命中
    // 都算房子，不分落点），第二下在窗口内才进；单击不动作，
    // 免得转视角时误触进屋。作废屋外双击的半对。
    doubleOutside(null,0,0,0);
    return doubleFloor("house",s.x,s.y,s.time,pointerType)?"enter-house":null;
  }
  if(action==="f1"||action==="f2"||action==="f3"){
    doubleOutside(null,0,0,0);
    if(layer==="near")return doubleFloor(action,s.x,s.y,s.time,pointerType)?"retreat":null;
    return doubleFloor(action,s.x,s.y,s.time,pointerType)?action:null;
  }
  doubleFloor(null,0,0,0);
  if(action==="journal"||action==="projects"||(action && isMemberChatId(action))){
    doubleOutside(null,0,0,0);
    if(layer==="near"&&!isMemberChatId(action))return null;
    // Existing workbench objects open immediately on a single tap; no double-tap wait.
    return !pure?action:null;
  }
  // Outside the house: a clean double tap retreats one layer.
  return doubleOutside("outside",s.x,s.y,s.time,pointerType)?"retreat":null;
}
/**
 * 转场手势闸门（Jade 2026-12-21：双击进中景卡、有时直接变成
 * 双击楼层效果）：一次双击触发进层/退层/只看该层后，飞行
 * 期间的点击全部吞掉、不记半对。卡的时候人会连点补刀，
 * 第 3、4 下落在飞行途中，若按新层记账就凑成双击楼层
 * 穿透过去。闸门按事件时间戳判定：主线程卡住时排队的
 * 点击时间戳仍在窗内，处理得再晚也吞。拖动/滚轮接管
 * 镜头时由调用方 clear()，人主动接管后立刻能再点；
 * 飞行结束后的双击楼层照常（闸门只罩飞行这一段）。
 */
export function createTransitionGate(durationMs:number){
  let until=-Infinity;
  return {
    arm(time:number){until=Math.max(until,time+durationMs);},
    blocked(time:number){return time<until;},
    clear(){until=-Infinity;},
  };
}
/** 哪些场景动作会换层/换视角、需要罩闸门：进中景、只看
 *  该层、退一层、点住户进近景。开工作台（journal/projects）
 *  是开面板不换层，不罩。 */
export function isLayerAction(action:SceneAction):boolean{
  return action==="enter-house"||action==="retreat"||
    action==="f1"||action==="f2"||action==="f3"||isMemberChatId(action);
}
export type DayMode = "auto" | "morning" | "day" | "dusk" | "night";
export function dockRing(status:"working"|"idle",reviewPending=false){return status==="working"?"working":reviewPending?"review":"idle";}
