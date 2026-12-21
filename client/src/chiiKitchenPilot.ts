import { AnimationClip, AnimationMixer, Group, LoopRepeat, MathUtils } from "three";
import type { WalkPoint } from "./house/villaWalkRoute";

/** A private, opt-in review pass, not an ambient resident schedule. */
export const CHII_KITCHEN_END = {floor:1,x:-1.55,z:-.44} as const;
export const CHII_PILOT_PROFILE = {radius:.38,height:1.31} as const;
export const CHII_WALK_CLIP = "Walk_Feminine_InPlace";
export type ChiiKitchenPilot = Readonly<{
  assetUrl:string; strideMeters:number; phaseOffset?:number; from:WalkPoint; to:WalkPoint;
}>;
export type ChiiKitchenPilotInput = Pick<ChiiKitchenPilot,"assetUrl"|"strideMeters"|"phaseOffset">;
const MAX_DT = .075;
const sameFloor = (p:WalkPoint) => p.floor===1 && Number.isFinite(p.x) && Number.isFinite(p.z);

export function readChiiKitchenPilot() {
  const config=(globalThis as typeof globalThis & {__villaChiiKitchenPilot?:unknown}).__villaChiiKitchenPilot;
  if (typeof location==="undefined" || !config || typeof config!=="object" ||
      new URLSearchParams(location.search).get("villaPilot")!=="chii-kitchen-walk") return;
  const {assetUrl,strideMeters,phaseOffset}=config as Partial<ChiiKitchenPilotInput>;
  if (typeof assetUrl!=="string" || !assetUrl || typeof strideMeters!=="number" ||
      !Number.isFinite(strideMeters) || strideMeters<.24 || strideMeters>1.0 ||
      (phaseOffset!==undefined && (!Number.isFinite(phaseOffset)||phaseOffset<0||phaseOffset>=1))) return;
  try {
    const url=new URL(assetUrl,location.href);
    if (url.origin===location.origin && /^https?:$/.test(url.protocol)) return {assetUrl:url.href,strideMeters,phaseOffset};
  } catch { /* Fail closed; never substitute the production GLB. */ }
}

/** Once armed the route only runs when the room is visible, without person clicks. */
export function createChiiKitchenPilot(root:Group, model:Group, clip:AnimationClip, config:ChiiKitchenPilot) {
  if (!sameFloor(config.from)||!sameFloor(config.to)||clip.name!==CHII_WALK_CLIP ||
      !Number.isFinite(clip.duration)||clip.duration<.35||clip.duration>2.5||
      !Number.isFinite(config.strideMeters)||config.strideMeters<.24||config.strideMeters>1) return;
  const dx=config.to.x-config.from.x,dz=config.to.z-config.from.z,distance=Math.hypot(dx,dz);
  if (distance<.5||distance>2) return;
  const heading=Math.atan2(dx,dz);
  const initial=root.rotation.y, turn=Math.atan2(Math.sin(heading-initial),Math.cos(heading-initial));
  const start=.35, swivel=Math.max(.28,Math.abs(turn)/3.6), ramp=.19;
  // Use physical progress to drive clip phase, including acceleration and braking,
  // rather than advancing a full-speed clip while the world moves more slowly.
  const speed=.82*config.strideMeters/clip.duration;
  const travel=distance/speed+ramp;
  const endTime=start+swivel+travel;
  const smooth=(t:number)=>t*t*(3-2*t);
  const mixer=new AnimationMixer(model);
  const walk=mixer.clipAction(clip);
  walk.setLoop(LoopRepeat,Infinity);
  walk.play();
  walk.paused=true;
  walk.setEffectiveWeight(0);
  let t=0;
  function phase() {return t>=endTime?"stopped":t<start?"ready":t<start+swivel?"turning":"walking" as const;}
  function tick(delta:number, canMove:boolean) {
    if (!canMove||t>=endTime) return;
    t=Math.min(endTime,t+MathUtils.clamp(Number.isFinite(delta)?delta:0,0,MAX_DT));
    const turnT=MathUtils.clamp((t-start)/swivel,0,1);
    root.rotation.y=initial+turn*smooth(turnT);
    if (t>=start+swivel) {
      const at=t-start-swivel;
      const walked=t>=endTime?distance:at<ramp?speed*at*at/(2*ramp):
        at<=travel-ramp?speed*(at-ramp/2):distance-speed*(travel-at)**2/(2*ramp);
      const p=MathUtils.clamp(walked/distance,0,1);
      root.position.x=config.from.x+dx*p;
      root.position.z=config.from.z+dz*p;
      const blend=smooth(MathUtils.clamp(Math.min(at,travel-at)/ramp,0,1));
      const cycles=p*distance/config.strideMeters+(config.phaseOffset??0);
      walk.time=(cycles%1)*clip.duration;
      walk.setEffectiveWeight(t>=endTime?0:blend);
      mixer.update(0);
      if(t>=endTime)walk.stop(); // restores the original relaxed standing pose
    }
  }
  function dispose() {mixer.stopAllAction();mixer.uncacheRoot(model);}
  return {tick,dispose,phase};
}
