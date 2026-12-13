import { FURNITURE_CATALOG, type FurnitureSlot } from "./furnitureConfig";
import { FLOOR_Y, LAYOUT } from "./villaConfig";

export const VILLA_ACTORS = ["chii", "gemini", "grok", "gpt"] as const;
export type VillaActor = typeof VILLA_ACTORS[number]; // local figure id, never a backend member id
export type WalkFloor = 1 | 2 | 3;
export type WalkXZ = Readonly<{ x: number; z: number }>;
export type WalkPoint = WalkXZ & Readonly<{ floor: WalkFloor }>;
export type WalkPolygon = readonly WalkXZ[];
export type WalkBlocker = Readonly<{ minY: number; maxY: number; polygon: WalkPolygon }>;
export type WalkFloorGeometry = Readonly<{ support: readonly WalkPolygon[]; blockers: readonly WalkBlocker[] }>;
export type VillaWalkGeometry = Readonly<Record<WalkFloor, WalkFloorGeometry>>;
export type WalkProfile = Readonly<{ radius: number; height: number }>;

const FLOOR_HEIGHT: Record<WalkFloor, number> = { 1: FLOOR_Y.f1, 2: FLOOR_Y.f2, 3: FLOOR_Y.f3 };
const floors = [1, 2, 3] as const;
export const isVillaActor = (x: unknown): x is VillaActor => typeof x === "string" && (VILLA_ACTORS as readonly string[]).includes(x);
export const isWalkPoint = (p: unknown): p is WalkPoint => {
  if (p == null || typeof p !== "object") return false;
  const { floor, x, z } = p as Partial<WalkPoint>;
  return floors.includes(floor as WalkFloor) && Number.isFinite(x) && Number.isFinite(z);
};
const DEFAULT_PROFILE: WalkProfile = { radius: .27, height: 1.08 };
const GRID = .12;
const BIN = .42;
const FOOT_STEP = .042;
const EPS = 1e-8;
const distance = (a: WalkXZ, b: WalkXZ) => Math.hypot(a.x-b.x, a.z-b.z);
const mix = (a: WalkXZ, b: WalkXZ, t: number) => ({ x: a.x+(b.x-a.x)*t, z: a.z+(b.z-a.z)*t });

function dot(a: WalkXZ, b: WalkXZ, p: WalkXZ) { return (p.x-a.x)*(b.x-a.x) + (p.z-a.z)*(b.z-a.z); }
function cross(a: WalkXZ, b: WalkXZ, p: WalkXZ) { return (b.x-a.x)*(p.z-a.z) - (b.z-a.z)*(p.x-a.x); }
function distanceToSegment(p: WalkXZ, a: WalkXZ, b: WalkXZ) {
  const sq = (b.x-a.x)**2+(b.z-a.z)**2;
  return distance(p, mix(a, b, sq < EPS ? 0 : Math.max(0, Math.min(1, dot(a,b,p)/sq))));
}
function inside(p: WalkXZ, poly: WalkPolygon) {
  let yes = false;
  for (let j=0; j<poly.length; j++) {
    const a=poly[j]!, b=poly[(j+1)%poly.length]!;
    if (distanceToSegment(p,a,b)<EPS) return true;
    if ((a.z<=p.z) !== (b.z<=p.z) && p.x < a.x+(p.z-a.z)*(b.x-a.x)/(b.z-a.z)) yes=!yes;
  }
  return yes;
}
function segmentsTouch(a:WalkXZ,b:WalkXZ,c:WalkXZ,d:WalkXZ) {
  const x=cross(a,b,c), y=cross(a,b,d), z=cross(c,d,a), w=cross(c,d,b);
  if (((x>EPS&&y< -EPS)||(x< -EPS&&y>EPS)) && ((z>EPS&&w< -EPS)||(z< -EPS&&w>EPS))) return true;
  return distanceToSegment(a,c,d)<EPS||distanceToSegment(b,c,d)<EPS||distanceToSegment(c,a,b)<EPS||distanceToSegment(d,a,b)<EPS;
}
function capsuleHits(a: WalkXZ, b: WalkXZ, r: number, poly: WalkPolygon) {
  if (poly.length>=3 && (inside(a,poly)||inside(b,poly))) return true;
  for (let i=0;i<poly.length;i++) {
    const c=poly[i]!, d=poly[(i+1)%poly.length]!;
    if (segmentsTouch(a,b,c,d)||distanceToSegment(c,a,b)<r||distanceToSegment(d,a,b)<r
      || distanceToSegment(a,c,d)<r||distanceToSegment(b,c,d)<r) return true;
  }
  return false;
}
const minmax = (poly: WalkPolygon) => ({
  x0: Math.min(...poly.map(p=>p.x)), x1: Math.max(...poly.map(p=>p.x)),
  z0: Math.min(...poly.map(p=>p.z)), z1: Math.max(...poly.map(p=>p.z)),
});
type Bounds = ReturnType<typeof minmax>;
const bins = (b: Bounds, fn: (key: string)=>void) => {
  for(let z=Math.floor(b.z0/BIN);z<=Math.floor(b.z1/BIN);z++)
    for(let x=Math.floor(b.x0/BIN);x<=Math.floor(b.x1/BIN);x++) fn(x+":"+z);
};
function index<T>(all: readonly T[], get: (o:T)=>WalkPolygon) {
  const result = new Map<string,T[]>();
  for(const o of all) bins(minmax(get(o)), k => {
    const row=result.get(k); if(row)row.push(o);else result.set(k,[o]);
  });
  return result;
}
function walkFloor(data: WalkFloorGeometry, profile: WalkProfile) {
  const support=index(data.support,o=>o), blockers=index(data.blockers.filter(o=>o.maxY>FOOT_STEP&&o.minY<profile.height),o=>o.polygon);
  const hasFloor = (p:WalkXZ) => (support.get(Math.floor(p.x/BIN)+":"+Math.floor(p.z/BIN))??[]).some(o=>inside(p,o));
  const hasSupport = (p:WalkXZ) => {
    if(!hasFloor(p))return false;
    for(let i=0;i<12;i++){
      const th=i*Math.PI/6;
      if(!hasFloor({x:p.x+profile.radius*Math.cos(th),z:p.z+profile.radius*Math.sin(th)}))return false;
    }
    return true;
  };
  function clear(a:WalkXZ,b:WalkXZ) {
    const r=profile.radius, seen=new Set<WalkBlocker>();
    let noHit=true;
    bins({x0:Math.min(a.x,b.x)-r,x1:Math.max(a.x,b.x)+r,z0:Math.min(a.z,b.z)-r,z1:Math.max(a.z,b.z)+r}, k=>{
      if(!noHit)return;
      for(const o of blockers.get(k)??[]){
        if(seen.has(o))continue;
        seen.add(o);
        if(capsuleHits(a,b,r,o.polygon)){noHit=false;break;}
      }
    });
    if(!noHit)return false;
    const samples=Math.max(1,Math.ceil(distance(a,b)/.036));
    for(let i=0;i<=samples;i++)if(!hasSupport(mix(a,b,i/samples)))return false;
    return true;
  }
  let grid: Map<string,WalkXZ>|null=null;
  const key=(x:number,z:number)=>x+":"+z;
  function nodes(){
    if(grid)return grid;
    const g=new Map<string,WalkXZ>();
    if(!data.support.length)return grid=g;
    const b=minmax(data.support.flat());
    for(let z=Math.ceil(b.z0/GRID);z<=Math.floor(b.z1/GRID);z++)for(let x=Math.ceil(b.x0/GRID);x<=Math.floor(b.x1/GRID);x++){
      const p={x:x*GRID,z:z*GRID};if(clear(p,p))g.set(key(x,z),p);
    }
    return grid=g;
  }
  function route(a:WalkXZ,b:WalkXZ):WalkXZ[]|null{
    if(!clear(a,a)||!clear(b,b))return null;
    if(clear(a,b))return distance(a,b)<EPS?[a]:[a,b];
    const g=nodes(), nearby=(p:WalkXZ)=>new Set([...g].filter(([,q])=>distance(p,q)<GRID*2.31&&clear(p,q)).map(([k])=>k));
    const starts=nearby(a),ends=nearby(b);
    if(!starts.size||!ends.size)return null;
    const open=new Set(starts), costs=new Map<string,number>(), parent=new Map<string,string>();
    for(const k of starts)costs.set(k,distance(a,g.get(k)!));
    const score=(k:string)=>costs.get(k)!+distance(b,g.get(k)!);
    let end:string|null=null, best=Infinity;
    while(open.size){
      let k:string|null=null, low=Infinity;
      for(const id of open){const s=score(id);if(s<low){k=id;low=s;}}
      if(k==null||low>=best)break;
      open.delete(k);
      if(ends.has(k)){best=low;end=k;continue;}
      const p=g.get(k)!, [x,z]=k.split(":").map(Number);
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        if(i===0&&j===0)continue;
        const id=key(x!+i,z!+j),q=g.get(id);if(!q)continue;
        const cost=costs.get(k)!+distance(p,q);
        if(cost>=(costs.get(id)??Infinity)||!clear(p,q))continue;
        costs.set(id,cost);parent.set(id,k);open.add(id);
      }
    }
    if(end==null)return null;
    const raw=[b];let k:string|undefined=end;
    while(k!=null){raw.push(g.get(k)!);k=parent.get(k);}
    raw.push(a);raw.reverse();
    const compact=[a];
    for(let i=0;i<raw.length-1;){
      let j=raw.length-1;
      while(j>i+1&&!clear(raw[i]!,raw[j]!))j--;
      compact.push(raw[j]!);i=j;
    }
    return compact;
  }
  return {clear,route};
}

const {elevator:lift}=LAYOUT;
const cabinX=(lift.x0+lift.x1)/2, cabinZ=(lift.z0+lift.z1)/2;
// World-facing doors match elevator.ts: south on 1/2F, east on 3F.
export const VILLA_LIFT_LANDINGS: Readonly<Record<WalkFloor, WalkPoint>> = {
  1:{floor:1,x:cabinX,z:lift.z1+.56},
  2:{floor:2,x:cabinX,z:lift.z1+.56},
  3:{floor:3,x:lift.x1+.58,z:cabinZ},
};
export type LiftLeg = Readonly<{
  kind:"lift"; controller:"villa-lift"; from:WalkPoint; to:WalkPoint;
  cabin:{x:number;z:number}; entryFacing:"north"|"west"; exitFacing:"south"|"east";
}>;
// This is a controller handshake, not proof that the static drawn cabin can move.
// Callers must supply real door/cabin boarding, movement and disembarking before enabling.
export type WorkingLift = { id:"villa-lift"; canCarry:(actor:VillaActor,from:WalkFloor,to:WalkFloor)=>boolean };
export type WalkLeg = Readonly<{kind:"walk"; floor:WalkFloor; points:readonly WalkPoint[]}>;
export type WalkRejection = "unknown-actor"|"invalid-point"|"unsafe-start"|"unsafe-destination"|"unreachable"|"lift-not-ready"|"unknown-slot";
export type WalkResult = {ok:true; legs:readonly (WalkLeg|LiftLeg)[]; slot?:FurnitureSlot} | {ok:false;reason:WalkRejection};

export function createVillaNavigator(data: VillaWalkGeometry, profile: WalkProfile=DEFAULT_PROFILE) {
  if (!Number.isFinite(profile.radius)||profile.radius<=0||!Number.isFinite(profile.height)||profile.height<=FOOT_STEP) throw new Error("Invalid actor clearance");
  const graph={1:walkFloor(data[1],profile),2:walkFloor(data[2],profile),3:walkFloor(data[3],profile)};
  const clear=(p:WalkPoint) => isWalkPoint(p)&&graph[p.floor].clear(p,p);
  const clearSegment=(a:WalkPoint,b:WalkPoint) => isWalkPoint(a)&&isWalkPoint(b)&&a.floor===b.floor&&graph[a.floor].clear(a,b);
  function makeWalk(a:WalkPoint,b:WalkPoint):WalkLeg|null {
    const points=graph[a.floor].route(a,b);
    return points?{kind:"walk",floor:a.floor,points:points.map(({x,z})=>({floor:a.floor,x,z}))}:null;
  }
  function plan(actor:unknown, start:WalkPoint, destination:WalkPoint, workingLift?: WorkingLift):WalkResult{
    if(!isVillaActor(actor))return {ok:false,reason:"unknown-actor"};
    if(!isWalkPoint(start)||!isWalkPoint(destination))return {ok:false,reason:"invalid-point"};
    if(!clear(start))return {ok:false,reason:"unsafe-start"};
    if(!clear(destination))return {ok:false,reason:"unsafe-destination"};
    if(start.floor===destination.floor){
      const leg=makeWalk(start,destination);return leg?{ok:true,legs:[leg]}:{ok:false,reason:"unreachable"};
    }
    if(workingLift?.id!=="villa-lift"||!workingLift.canCarry(actor,start.floor,destination.floor))return {ok:false,reason:"lift-not-ready"};
    const from=VILLA_LIFT_LANDINGS[start.floor],to=VILLA_LIFT_LANDINGS[destination.floor];
    const walkIn=makeWalk(start,from), walkOut=makeWalk(to,destination);
    if(!walkIn||!walkOut)return {ok:false,reason:"unreachable"};
    const ride:LiftLeg={kind:"lift",controller:"villa-lift",from,to,cabin:{x:cabinX,z:cabinZ},
      entryFacing:start.floor===3?"west":"north",exitFacing:destination.floor===3?"east":"south"};
    return {ok:true,legs:[walkIn,ride,walkOut]};
  }
  function planSlot(actor:unknown,start:WalkPoint,slotId:string,workingLift?:WorkingLift):WalkResult{
    const item=FURNITURE_CATALOG.find(item=>item.floor!==0&&item.slots.some(s=>s.id===slotId));
    const slot=item?.slots.find(s=>s.id===slotId);
    if(!item||!slot||item.floor===0||Math.abs(slot.y-FLOOR_HEIGHT[item.floor])>EPS)return {ok:false,reason:"unknown-slot"};
    // Seat contact is not an approach: if the catalogue's point is inside a chair,
    // reject until its interaction provides a measured stand-up/approach point.
    const result=plan(actor,start,{floor:item.floor,x:slot.x,z:slot.z},workingLift);
    return result.ok?{...result,slot}:result;
  }
  return { plan, planSlot, clear, clearSegment };
}

export type VillaActorOrder<T> = Readonly<{ actor:VillaActor; id:string; source:"manual"|"routine"; intent:T }>;
export function createVillaOrderBook<T>() {
  const waiting=new Map<VillaActor,VillaActorOrder<T>>(), current=new Map<VillaActor,VillaActorOrder<T>>();
  function submit(order:VillaActorOrder<T>) {
    if(!isVillaActor(order.actor)||typeof order.id!=="string"||!order.id)return false;
    const pending=waiting.get(order.actor), running=current.get(order.actor);
    if(pending?.id===order.id||running?.id===order.id)return false;
    if(order.source==="routine"&&(pending?.source==="manual"||running?.source==="manual"))return false;
    waiting.set(order.actor,order);return true;
  }
  // Only the executor calls this at a verified planted-foot, disembarked
  // checkpoint. No retargeting mid-step or interrupt while a lift door is shut.
  function atCheckpoint(actor:VillaActor) {
    const pending=waiting.get(actor);
    if(pending){waiting.delete(actor);current.set(actor,pending);}
    return current.get(actor);
  }
  function finish(actor:VillaActor,id:string) {
    if(current.get(actor)?.id!==id)return false;
    current.delete(actor);return true;
  }
  return { submit, atCheckpoint, finish, active:(actor:VillaActor)=>current.get(actor) };
}
