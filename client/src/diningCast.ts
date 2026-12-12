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

const BASE="https://raw.githubusercontent.com/jadecoltrane/aihouse/17983b59a1a4c776842dad4dfa33ac9676d9662d/assets/dining-cast/v1/";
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
  const chair=floor?.getObjectByName("salon_chair_gemini");
  const parked=chair?.position.clone();
  const back=chair&&new T.Vector3(0,0,-1).applyQuaternion(chair.quaternion);
  type Path={actor:Actor;action:T.AnimationAction;pull:T.Object3D};
  let arrival:Path|undefined,departure:Path|undefined,route:Path|undefined;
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
  const get=(file:string)=>fetchActorFile(BASE+file,life.signal);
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
      // One authored arrival, not an arbitrary route or an extra actor. The
      // cup remains in the fixed dining frame while the skeleton approaches.
      if(id==="gemini"&&chair){
        const path=result.animations.find(c=>c.name==="GeminiArrival");
        const pull=model.getObjectByName("Pull");
        if(path&&pull&&model.getObjectByName("Promenade")){
          const action=mixer.clipAction(path).setLoop(T.LoopOnce,1);
          action.clampWhenFinished=true;
          arrival={actor,action,pull};
          const exit=result.animations.find(c=>c.name==="GeminiDeparture");
          if(exit){
            const out=mixer.clipAction(exit).setLoop(T.LoopOnce,1);
            out.clampWhenFinished=true;
            departure={actor,action:out,pull};
          }
          if(!active)startRoute(arrival);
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
    bounds.radius=route?2.25:1.16;
    root.visible=eligible&&frustum.intersectsSphere(bounds);
    for(const [id,actor] of actors)actor.holder.visible=id!=="gpt"||!working;
    if(active&&(!root.visible||!active.holder.visible||reduced)){
      reset(active);active=undefined;pause=1.2;
    }
    if(route&&reduced)finishRoute();
    if(!root.visible||moving){settle=.06;return;}
    // All timing runs on the existing visible-canvas paint clock. One decode at a time.
    if(!decoding&&(settle-=dt)<=0){
      warmSeats();
      const candidate=loadOrder.find(({member:id})=>ready.has(id)&&!(id==="gpt"&&working));
      if(candidate)void decode(candidate);
      else settle=fetching.size ? .03 : .35;
    }
    if(reduced)return;
    if(route&&chair&&parked&&back){
      route.actor.mixer.update(dt);
      chair.position.copy(parked).addScaledVector(back,T.MathUtils.clamp(-route.pull.position.z,0,.07));
      if(!route.action.isRunning()){
        // The departure's last pose equals the arrival's first one, including
        // the chair. Never insert a seated frame at the aisle turn.
        if(route!==arrival&&arrival){
          route.action.stop();
          startRoute(arrival);
        }else finishRoute();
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
    route=path;
    path.actor.idle.stop();
    path.action.reset().play();
    path.actor.mixer.update(0);
  }
  function finishRoute(){
    if(!route)return;
    route.action.stop();
    if(chair&&parked)chair.position.copy(parked);
    reset(route.actor);
    route=undefined;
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
    finishRoute();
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
