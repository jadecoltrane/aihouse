import { FLOOR_Y } from "./house/villaConfig";
import { seatsOf,seatRotation } from "./house/furnitureConfig";

export type OpeningActorId = "chii"|"gemini"|"gpt"|"grok";
export type OpeningActorFloor = "f1"|"f2"|"f3";
type Activity = "welcome"|"kitchen-break"|"studio-work"|"window-watch";
export type OpeningActorPlacement = Readonly<{
  id:OpeningActorId;
  floor:OpeningActorFloor;
  x:number; y:number; z:number; yaw:number; seated?:true;
  clips:readonly string[];
  activity:Activity;
}>;

const studio=seatsOf("studio_work_table").find(slot=>slot.id==="desk_s2");
if(!studio)throw Error("Missing opening GPT desk");

/**
 * Authored initial stations, not random points or claims about offline events.
 * Original GLB clips may only play at a station checked for that exact pose.
 * The dining cast is reserved for explicit later events, not the idle routine.
 */
export const OPENING_ACTOR_PLACEMENTS:readonly OpeningActorPlacement[] = [
  { id:"chii",floor:"f1",x:-1.06,y:FLOOR_Y.f1,z:1.57,yaw:1.14, clips:["Idle"],activity:"welcome" },
  { id:"gemini",floor:"f1",x:-2.53,y:FLOOR_Y.f1,z:-.48,yaw:1.40,clips:["Idle"],activity:"kitchen-break" },
  { id:"gpt",floor:"f2",x:studio.x,y:studio.y+.003,z:studio.z,yaw:seatRotation(studio), seated:true,clips:["Typing"],activity:"studio-work" },
  { id:"grok",floor:"f3",x:2.00,y:FLOOR_Y.f3,z:2.16,yaw:.10,clips:["Idle"],activity:"window-watch" },
];

export type OpeningActorOrder = Readonly<{ actorId:OpeningActorId; requestId:string; destinationId:string }>;
export type OpeningActorIntent =
  | { mode:"routine"; placement:OpeningActorPlacement }
  | { mode:"awaiting-route"; order:OpeningActorOrder; hold:OpeningActorPlacement }
  | { mode:"explicit"; order:OpeningActorOrder; hold:OpeningActorPlacement };

/**
 * An explicit order owns the resident until it is completed or cancelled.
 * An unresolved order holds the current pose; a destination name is never
 * converted into a teleport or a baked chair clip. Only the navigation layer
 * may acknowledge a verified route for the active request.
 */
export function openingActorIntent(
  id:OpeningActorId,
  order?:OpeningActorOrder,
  verifiedRouteForRequest?:string,
):OpeningActorIntent {
  const placement=OPENING_ACTOR_PLACEMENTS.find(p=>p.id===id);
  if(!placement)throw Error("Unknown opening actor");
  if(!order||order.actorId!==id)return {mode:"routine",placement};
  return {mode:order.requestId===verifiedRouteForRequest?"explicit":"awaiting-route",order,hold:placement};
}

export type VillaMotion = "Walk"|"Sit"|"Rest"|"Sleep"|"Eat"|"Bath";
type Point = Readonly<{x:number;y:number;z:number}>;
type MotionContact =
  | {kind:"seat"; approach:Point; seat:Point}
  | {kind:"lie"; approach:Point; surface:Point}
  | {kind:"meal"; approach:Point; seat:Point; food:Point};
export type OpeningMotionFit =
  | {state:"navigation"; clip:"Walk"}
  | {state:"unavailable"; because:"no-source-clip"|"missing-contact"}
  | {state:"requires-fit"; clip:"Sit"|"Rest"|"Sleep"|"Eat"; contact:MotionContact};

/**
 * Shared source clips are body motions, not permission to play on any object.
 * Sit/Rest need a pelvis contact, Sleep a lying pad, Eat both seat and food
 * contacts. A future bath clip will also need tub-specific entry and contacts.
 */
export function openingMotionFit(
  action:VillaMotion,
  slot?:Readonly<{x:number;y:number;z:number;seatTarget?:Point;lieTarget?:Point;interactTarget?:Point}>,
):OpeningMotionFit {
  if(action==="Walk")return {state:"navigation",clip:action};
  if(action==="Bath")return {state:"unavailable",because:"no-source-clip"};
  const missing={state:"unavailable",because:"missing-contact"} as const;
  if(!slot)return missing;
  const {x,y,z,seatTarget,lieTarget,interactTarget}=slot,approach={x,y,z};
  if(action==="Sleep")return lieTarget
    ?{state:"requires-fit",clip:action,contact:{kind:"lie",approach,surface:lieTarget}}:missing;
  if(action==="Eat")return seatTarget&&interactTarget
    ?{state:"requires-fit",clip:action,contact:{kind:"meal",approach,seat:seatTarget,food:interactTarget}}:missing;
  return seatTarget?{state:"requires-fit",clip:action,contact:{kind:"seat",approach,seat:seatTarget}}:missing;
}

/** One low-risk opening movement: a real authored Chii walk through the foyer.
 * Continue from the end anchor rather than looping, snapping or crossing a door.
 */
export const OPENING_ACTOR_STROLL = {
  id:"chii",floor:"f1",clip:"Walk",
  start:{x:-1.06,y:FLOOR_Y.f1,z:1.57},
  end:{x:-.30,y:FLOOR_Y.f1,z:1.92},
  yaw:Math.atan2(.76,.35),
  delaySeconds:1.6,
  durationSeconds:1.20,
} as const;


/** A second swept-tested path, timed after Chii and never crossing her aisle. */
export const OPENING_ACTOR_STROLLS = [
  OPENING_ACTOR_STROLL,
  {id:"gemini",floor:"f1",clip:"Walk",
    start:{x:-2.53,y:FLOOR_Y.f1,z:-.48}, end:{x:-1.92,y:FLOOR_Y.f1,z:-.10},
    yaw:Math.atan2(.61,.38), delaySeconds:3.4, durationSeconds:1.20},
] as const;
