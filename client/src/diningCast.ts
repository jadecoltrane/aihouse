import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import stage from "../../assets/dining-cast/v1/stage.json";
import { actorLight } from "./actorLight";
import { fetchActorFile } from "./actorAssets";
import type { DayPhase,FloorView } from "./houseConfig";
import { FIRST_FLOOR_PLAN, ROUND_DINING, SEATED_PULL } from "./house/firstFloorLayout";
import { seatsOf, seatRotation } from "./house/furnitureConfig";
import { makeSalonProp, type SalonDiningProp } from "./salonProp";
import { disposeModel } from "./sharedGptFigure";

const LOCAL_BASE="/assets/dining-cast/v1/";
const BASE="https://raw.githubusercontent.com/jadecoltrane/aihouse/1239a2659e7c7f537738864e2bc65ff81b09bce4/assets/dining-cast/v1/";
type Seat=typeof ROUND_DINING.seats[number];
type Member=Seat["member"];
type Actor={
  holder:T.Group; mixer:T.AnimationMixer; idle:T.AnimationAction;
  gesture:T.AnimationAction; prop:ReturnType<typeof makeSalonProp>|null;
};

export function mountDiningCast(floor:T.Group|undefined){
  const slots=seatsOf("dining_table");
  const seats=ROUND_DINING.seats;
  const actors=new Map<Member,Actor>();
  const loadOrder=[...seats].sort((a,b)=>Number(b.member==="gemini")-Number(a.member==="gemini"));
  type Path={id:Member;actor:Actor;action:T.AnimationAction;pull:T.Object3D;
    chair:T.Object3D;parked:T.Vector3;back:T.Vector3;returnTo?:Path};
  const routes=new Map<Member,Path>();
  let departure:Path|undefined;
  let turns=0,geminiServed=false;
  const table=FIRST_FLOOR_PLAN.dining;
  const center=new T.Vector3(table.x,(floor?.position.y??0)+.55,table.z);
  const bounds=new T.Sphere(center,1.16),frustum=new T.Frustum(),matrix=new T.Matrix4();
  const retryAfter=new Map<Member,number>();
  const root=new T.Group();
  root.name="round_dining_cast";
  root.visible=false;
  floor?.add(root);
  const light=actorLight(),life=new AbortController();
  const ready=new Map<Member,{bytes:ArrayBuffer;spec:SalonDiningProp|null}>();
  const fetching=new Set<Member>();
  const saveData=typeof navigator!=="undefined"&&(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData;
  let loader:GLTFLoader|undefined, decoding:Member|undefined;
  let workingNow=false;
  let disposed=false, settle=.06, next=0, active:Actor|undefined, pause=1.2;
  function reset(actor:Actor){
    actor.gesture.stop();
    actor.idle.reset().play();
    actor.mixer.update(0);
    actor.prop?.setTime(0);
  }
  // Ship the 2 KB seating manifest with the client. The first request can
  // now be the entering model instead of a separate metadata round trip.
  const get=(file:string)=>fetchActorFile(LOCAL_BASE+file,life.signal,false,BASE+file);
  const json=async<T,>(file:string):Promise<T>=>JSON.parse(new TextDecoder().decode(await get(file)));
  function warmSeats(){
    if(!floor||disposed)return;
    const now=performance.now();
    for(const seat of loadOrder){
      const id=seat.member;
      if((saveData&&!root.visible)||(id==="gpt"&&workingNow)||actors.has(id)||ready.has(id)||
        fetching.has(id)||decoding===id||(retryAfter.get(id)??0)>now)continue;
      void prefetch(seat);
    }
  }
  async function prefetch(seat:Seat){
    const id=seat.member;
    fetching.add(id);
    try{
      const m=stage.members[id],slot=slots.find(s=>s.id===seat.id)!;
      // Never use a character's older, similarly named sitting or tea clips.
      if(m.seatedXYZ.length!==3||stage.pullH!==SEATED_PULL || m.model!==id+".glb" ||
         m.idleClip!==(id==="grok"?"RoundSalonSeatedHem":"SalonSeated") ||
         m.interactionClip!==(id==="gpt"?"SalonDiningObserve":"RoundSalonTeaLift") ||
         m.propFile!==(id==="gpt"?null:id+"-tea-prop.json") ||
         Math.hypot(slot.x-m.seatedXYZ[0]!,slot.y-m.seatedXYZ[1]!,slot.z-m.seatedXYZ[2]!)>1e-5 ||
         Math.cos(seatRotation(slot)-m.yawRadians)<.99999)throw Error("Dining stage mismatch");
      const [bytes,spec]=await Promise.all([get(m.model),m.propFile?json<SalonDiningProp>(m.propFile):null]);
      if(!disposed)ready.set(id,{bytes,spec});
    }catch{
      retryAfter.set(id,performance.now()+60000);
    }finally{fetching.delete(id);}
  }
  // Defer one microtask so React strict-mode cleanup can cancel a throwaway
  // mount before any fetch. Loading bytes does not create GL resources.
  queueMicrotask(warmSeats);
  async function decode(seat:Seat){
    const id=decoding=seat.member;
    const {bytes,spec}=ready.get(id)!;
    ready.delete(id);
    let model:T.Group|undefined;
    try{
      const m=stage.members[id],slot=slots.find(s=>s.id===seat.id)!;
      if(!loader){
        const {MeshoptDecoder}=await import("three/addons/libs/meshopt_decoder.module.js");
        if(disposed)return;
        loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      }
      const result=await loader.parseAsync(bytes,BASE);
      model=result.scene;
      if(disposed)return;
      const idle=result.animations.find(c=>c.name===m.idleClip);
      const gesture=result.animations.find(c=>c.name===m.interactionClip);
      if(!idle||!gesture||!(gesture.duration>0)||spec&&(spec.clip!==gesture.name||
         Math.abs(spec.duration_seconds-gesture.duration)>.003))throw Error("Invalid dining clip");
      const holder=new T.Group();
      holder.name="dining_"+id;
      holder.position.set(slot.x,0,slot.z);
      holder.rotation.y=seatRotation(slot);
      holder.visible=false;
      model.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=false;o.receiveShadow=true;}});
      light.bind(model);
      holder.add(model);
      const mixer=new T.AnimationMixer(model);
      const action=mixer.clipAction(gesture).setLoop(T.LoopOnce,1);
      action.clampWhenFinished=true;
      const actor={holder,mixer,idle:mixer.clipAction(idle),gesture:action,prop:spec?makeSalonProp(spec,holder):null};
      reset(actor);
      root.add(holder);
      actors.set(id,actor);
      // Gemini and Grok use their own chair and disjoint swept approach
      // volumes, verified against all relative timeline offsets.
      if(id==="gemini"||id==="grok"){
        const chair=floor?.getObjectByName("salon_chair_"+id);
        const name=id==="gemini"?"GeminiArrival":"GrokArrival";
        const clip=result.animations.find(c=>c.name===name);
        const pull=model.getObjectByName("Pull");
        if(chair&&clip&&pull&&model.getObjectByName("Promenade")){
          const parked=chair.position.clone();
          const back=new T.Vector3(0,0,-1).applyQuaternion(chair.quaternion);
          const pathFor=(clip:T.AnimationClip):Path=>{
            const action=mixer.clipAction(clip).setLoop(T.LoopOnce,1);
            action.clampWhenFinished=true;
            return {id,actor,action,pull,chair,parked,back};
          };
          const arrival=pathFor(clip);
          if(id==="gemini"){
            const exit=result.animations.find(c=>c.name==="GeminiDeparture");
            if(exit)departure={...pathFor(exit),returnTo:arrival};
          }
          // If a very late download completes mid-tea, let the resident
          // appear already seated rather than pausing a turn or teleporting.
          if(!active&&!Array.from(routes.values()).some(path=>path.returnTo))startRoute(arrival);
        }
      }
      model=undefined;
    }catch{
      // One unavailable model must not block any other seat or the rest of the villa.
      retryAfter.set(id,performance.now()+60000);
    }finally{
      if(model)disposeModel(model);
      decoding=undefined;
      settle=.05;
    }
  }
  function tick(camera:T.PerspectiveCamera,view:FloorView,working:boolean,moving:boolean,reduced:boolean,dt:number,phase:DayPhase="day"){
    if(!floor||disposed)return;
    light.set(phase);
    workingNow=working;
    // Portrait fitting backs the camera farther away on narrow phones.
    const range=Math.max(32,14/Math.max(.3,camera.aspect));
    const eligible=floor.visible&&view!=="coast"&&view!=="studio"&&
      view!=="f2"&&view!=="f3"&&camera.position.distanceToSquared(center)<range*range;
    if(eligible){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    bounds.radius=routes.size?2.25:1.16;
    root.visible=eligible&&frustum.intersectsSphere(bounds);
    for(const [id,actor] of actors)actor.holder.visible=id!=="gpt"||!working;
    if(active&&(!root.visible||!active.holder.visible||reduced)){
      reset(active);active=undefined;pause=1.2;
    }
    if(reduced)for(const path of routes.values())finishRoute(path);
    if(!root.visible||moving){settle=.06;return;}
    // All timing runs on the existing visible-canvas paint clock. One decode at a time.
    if(!decoding&&(settle-=dt)<=0){
      warmSeats();
      const candidate=loadOrder.find(({member:id})=>ready.has(id)&&!(id==="gpt"&&working));
      if(candidate)void decode(candidate);
      else settle=fetching.size ? .03 : .35;
    }
    if(reduced)return;
    if(routes.size){
      for(const route of routes.values()){
        route.actor.mixer.update(dt);
        // Grok gets more space at the aisle-side chair instead of compressing her standing skirt.
        const maxPull=route.id==="grok"?.29:.07;
        route.chair.position.copy(route.parked).addScaledVector(route.back,T.MathUtils.clamp(-route.pull.position.z,0,maxPull));
        if(!route.action.isRunning()){
          // Departure hands directly into the corresponding arrival clip.
          // Begin it next frame, not in the same Map iteration.
          const next=route.returnTo;
          if(next){
            route.action.stop();startRoute(next);
          }else finishRoute(route);
        }
      }
      return;
    }
    if(active){
      active.mixer.update(dt);
      active.prop?.setTime(active.gesture.time);
      if(!active.gesture.isRunning()){
        ++turns;
        if(active===departure?.actor)geminiServed=true;
        reset(active);active=undefined;pause=2.6;
      }
    }else if(actors.size&&!fetching.has("gemini")&&decoding!=="gemini"&&(pause-=dt)<=0){
      // One short stroll after tea, not a repeated walk cycle. The cup stays
      // behind, and the next tea turn waits until the chair is parked again.
      if(departure&&geminiServed&&turns>=seats.length){
        startRoute(departure);
        departure=undefined;
        return;
      }
      for(let i=0;i<seats.length;i++){
        const actor=actors.get(seats[next++%seats.length]!.member);
        if(!actor?.holder.visible)continue;
        actor.idle.stop();
        actor.gesture.reset().play();
        actor.mixer.update(0);
        active=actor;
        break;
      }
    }
  }
  function startRoute(path:Path){
    routes.set(path.id,path);
    path.actor.idle.stop();
    path.action.reset().play();
    path.actor.mixer.update(0);
  }
  function finishRoute(path:Path){
    path.action.stop();
    path.chair.position.copy(path.parked);
    reset(path.actor);
    routes.delete(path.id);
    pause=1.2;
  }
  // Reserve the seat during initial loading so the second-floor model
  // doesn't briefly appear and then disappear. Fall back on load failure.
  function claimsGpt(){
    return root.visible&&(actors.has("gpt")||!retryAfter.has("gpt"));
  }
  return {tick,claimsGpt,dispose(){
    disposed=true;
    life.abort();
    ready.clear();
    for(const path of routes.values())finishRoute(path);
    root.removeFromParent();
    for(const {prop,mixer,holder} of actors.values()){
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
      prop?.dispose();
      disposeModel(holder);
    }
    actors.clear();
  }};
}
