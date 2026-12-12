import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { FloorView } from "./houseConfig";
import { FIRST_FLOOR_PLAN, ROUND_DINING, SEATED_PULL } from "./house/firstFloorLayout";
import { seatsOf, seatRotation } from "./house/furnitureConfig";
import { makeSalonProp, type SalonDiningProp } from "./salonProp";
import { disposeModel } from "./sharedGptFigure";

const BASE="https://raw.githubusercontent.com/jadecoltrane/aihouse/1e67152da6d00c06f7f52af6da0bd8bebcd2f667/assets/dining-cast/v1/";
type Seat=typeof ROUND_DINING.seats[number];
type Member=Seat["member"];
type Stage={pullH:number; members:Record<Member,{
  seatedXYZ:[number,number,number]; yawRadians:number; model:string;
  propFile:string|null; idleClip:string; interactionClip:string;
}>};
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
  let arrival:{actor:Actor;action:T.AnimationAction;pull:T.Object3D}|undefined;
  const table=FIRST_FLOOR_PLAN.dining;
  const center=new T.Vector3(table.x,(floor?.position.y??0)+.55,table.z);
  const bounds=new T.Sphere(center,1.16),frustum=new T.Frustum(),matrix=new T.Matrix4();
  const retryAfter=new Map<Member,number>();
  const root=new T.Group();
  root.name="round_dining_cast";
  root.visible=false;
  floor?.add(root);
  let stage:Stage|undefined, loader:GLTFLoader|undefined, pending:AbortController|undefined;
  let disposed=false, settle=.65, next=0, active:Actor|undefined, pause=1.2;
  function reset(actor:Actor){
    actor.gesture.stop();
    actor.idle.reset().play();
    actor.mixer.update(0);
    actor.prop?.setTime(0);
  }
  async function load(seat:Seat){
    const id=seat.member;
    const controller=pending=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),30000);
    async function get(file:string){
      const r=await fetch(BASE+file,{signal:controller.signal});
      if(!r.ok)throw Error("Unavailable dining asset");
      return r;
    }
    let model:T.Group|undefined;
    try{
      if(!stage){
        const data=await (await get("stage.json")).json() as Stage;
        if(!data?.members)throw Error("Invalid dining stage");
        stage=data;
      }
      const m=stage.members[id],slot=slots.find(s=>s.id===seat.id)!;
      // Never use a character's older, similarly named sitting or tea clips.
      if(stage.pullH!==SEATED_PULL || m.model!==id+".glb" ||
         m.idleClip!==(id==="grok"?"RoundSalonSeatedHem":"SalonSeated") ||
         m.interactionClip!==(id==="gpt"?"SalonDiningObserve":"RoundSalonTeaLift") ||
         m.propFile!==(id==="gpt"?null:id+"-tea-prop.json") ||
         Math.hypot(slot.x-m.seatedXYZ[0],slot.y-m.seatedXYZ[1],slot.z-m.seatedXYZ[2])>1e-5 ||
         Math.cos(seatRotation(slot)-m.yawRadians)<.99999)throw Error("Dining stage mismatch");
      if(!loader){
        const {MeshoptDecoder}=await import("three/addons/libs/meshopt_decoder.module.js");
        loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      }
      const spec=m.propFile ? await (await get(m.propFile)).json() as SalonDiningProp : null;
      const bytes=await (await get(m.model)).arrayBuffer();
      if(disposed)return;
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
      if(id==="gemini"&&chair&&!active){
        const path=result.animations.find(c=>c.name==="GeminiArrival");
        const pull=model.getObjectByName("Pull");
        if(path&&pull&&model.getObjectByName("Promenade")){
          const action=mixer.clipAction(path).setLoop(T.LoopOnce,1);
          action.clampWhenFinished=true;
          actor.idle.stop();
          action.reset().play();
          mixer.update(0);
          arrival={actor,action,pull};
        }
      }
      model=undefined;
    }catch{
      // One unavailable model must not block any other seat or the rest of the villa.
      const retry=performance.now()+60000;
      if(!stage)for(const s of seats)retryAfter.set(s.member,retry);
      else retryAfter.set(id,retry);
    }finally{
      if(model)disposeModel(model);
      clearTimeout(timeout);
      pending=undefined;
      settle=.35;
    }
  }
  function tick(camera:T.PerspectiveCamera,view:FloorView,working:boolean,moving:boolean,reduced:boolean,dt:number){
    if(!floor||disposed)return;
    // Portrait fitting backs the camera farther away on narrow phones.
    const range=Math.max(32,14/Math.max(.3,camera.aspect));
    const eligible=floor.visible&&view!=="show"&&view!=="coast"&&view!=="studio"&&
      view!=="f2"&&view!=="f3"&&camera.position.distanceToSquared(center)<range*range;
    if(eligible){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    bounds.radius=arrival?2.25:1.16;
    root.visible=eligible&&frustum.intersectsSphere(bounds);
    for(const [id,actor] of actors)actor.holder.visible=id!=="gpt"||!working;
    if(active&&(!root.visible||!active.holder.visible||reduced)){
      reset(active);active=undefined;pause=1.2;
    }
    if(arrival&&reduced)finishArrival();
    if(!root.visible||moving){settle=.65;return;}
    // All timing runs on the existing visible-canvas paint clock. One decode at a time.
    if(!pending&&(settle-=dt)<=0){
      const now=performance.now();
      const candidate=loadOrder.find(({member:id})=>!(id==="gpt"&&working)&&!actors.has(id)&&(retryAfter.get(id)??0)<=now);
      if(candidate)void load(candidate);
      else settle=1;
    }
    if(reduced)return;
    if(arrival&&chair&&parked&&back){
      arrival.actor.mixer.update(dt);
      chair.position.copy(parked).addScaledVector(back,T.MathUtils.clamp(-arrival.pull.position.z,0,.07));
      if(!arrival.action.isRunning())finishArrival();
      return;
    }
    if(active){
      active.mixer.update(dt);
      active.prop?.setTime(active.gesture.time);
      if(!active.gesture.isRunning()){
        reset(active);active=undefined;pause=2.6;
      }
    }else if(actors.size&&(pause-=dt)<=0){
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
  function finishArrival(){
    if(!arrival)return;
    arrival.action.stop();
    if(chair&&parked)chair.position.copy(parked);
    reset(arrival.actor);
    arrival=undefined;
    pause=1.2;
  }
  // Reserve the seat during initial loading so the second-floor model
  // doesn't briefly appear and then disappear. Fall back on load failure.
  function claimsGpt(){
    return root.visible&&(actors.has("gpt")||!retryAfter.has("gpt"));
  }
  return {tick,claimsGpt,dispose(){
    disposed=true;
    pending?.abort();
    finishArrival();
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
