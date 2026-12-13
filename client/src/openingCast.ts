import { prepareResidentMotion } from "./residentWalk";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { actorLight } from "./actorLight";
import { fetchActorFile } from "./actorAssets";
import { disposeModel } from "./sharedGptFigure";
import { OPENING_ACTOR_PLACEMENTS,OPENING_ACTOR_STROLLS } from "./openingActorPlacement";
import type { DayPhase,FloorView } from "./houseConfig";
import { openingActorFallback,bindOpeningActorReveal } from "./openingActorFallback";
import { advanceActorReveal } from "./openingActorReadiness";

const BASE="https://raw.githubusercontent.com/jadecoltrane/aihouse/71ee1af5d7f37015b757e26a78bfa9afd20ac52a/assets/models/";
type Floor="f1"|"f2"|"f3";
type Member="chii"|"gemini"|"gpt"|"grok";
type Placement={id:Member;floor:Floor;x:number;y:number;z:number;yaw:number;clips:readonly string[];seated?:boolean};
type Stroll={path:typeof OPENING_ACTOR_STROLLS[number];initialYaw:number;action:T.AnimationAction;idle:T.AnimationAction;age:number;time:number;moving:boolean;done:boolean};
type Actor={id:Member;anchor:T.Group;proxy:T.Group;point:T.Sphere;reveal:{value:number};mixer?:T.AnimationMixer;model?:T.Group;stroll?:Stroll};
type PhaseOptions={reduced:boolean;moving:boolean;phase:DayPhase;view:FloorView;gptWorking?:boolean};

export function mountOpeningCast(groups:Record<string,T.Group|undefined>,placements:readonly Placement[]=OPENING_ACTOR_PLACEMENTS){
  const life=new AbortController(), actors:Actor[]=[], ids=new Set<Member>();
  const light=actorLight();
  const loader=new GLTFLoader();
  const matrix=new T.Matrix4(),frustum=new T.Frustum();
  let firstFramePending=true,disposed=false, serial=Promise.resolve();
  for(const p of placements){
    const floor=groups[({f1:"furn_1f",f2:"furn_2f",f3:"furn_3f"} as const)[p.floor]];
    if(!floor||ids.has(p.id))continue;ids.add(p.id);
    const anchor=new T.Group();anchor.name="resident_"+p.id;
    anchor.position.set(p.x,p.y-floor.position.y,p.z);anchor.rotation.y=p.yaw;
    const proxy=openingActorFallback(p.id,p.seated??p.clips.some(c=>/^(typing|sit|rest|eat)/i.test(c)));
    const reveal={value:0};
    bindOpeningActorReveal(proxy,reveal,true);
    light.bind(proxy);
    anchor.add(proxy);floor.add(anchor);
    const actor:Actor={id:p.id,anchor,proxy,point:new T.Sphere(new T.Vector3(p.x,p.y+.46,p.z),.72),reveal};
    actors.push(actor);
    async function decode(bytes:ArrayBuffer){
      if(disposed)return;
      let model:T.Group|undefined;
      try{
        const gltf=await loader.parseAsync(bytes,BASE);model=gltf.scene;
        if(disposed)return;
        const clips=prepareResidentMotion(p.id,gltf.animations,model);
        const clip=p.clips.map(name=>clips.find(c=>c.name.toLowerCase()===name.toLowerCase())).find(Boolean);
        if(!clip)return; // unknown pose stays a safe grounded placeholder, not an unchecked pose.
        model.name="opening_model_"+p.id;model.traverse(o=>{
          if(o instanceof T.Mesh){o.castShadow=false;o.receiveShadow=true;}
        });
        const mixer=new T.AnimationMixer(model),idle=mixer.clipAction(clip);
        idle.play();mixer.update(0);
        const path=OPENING_ACTOR_STROLLS.find(({id,floor,start})=>
          p.id===id&&p.floor===floor&&Math.hypot(p.x-start.x,p.y-start.y,p.z-start.z)<1e-4);
        if(path&&(p.id!=="gemini"||clips!==gltf.animations)){
          const walk=clips.find(c=>c.name===path.clip&&Math.abs(c.duration-path.durationSeconds)<.004);
          if(walk){
            const action=mixer.clipAction(walk).setLoop(T.LoopOnce,1);
            action.clampWhenFinished=true;
            actor.stroll={path,initialYaw:p.yaw,action,idle,age:0,time:0,moving:false,done:false};
          }
        }
        bindOpeningActorReveal(model,reveal);light.bind(model);
        actor.mixer=mixer;
        actor.model=model;
        anchor.add(model);model=undefined;
        if(firstFramePending)finishReveal(actor);
        else actor.model.visible=false; // the visible paint owns the first transition frame
      }catch{
        // No asset is a prerequisite for showing the villa or the other residents.
      }finally{if(model)disposeModel(model);}
    }
    // Fetches use the global two-slot cap. Decode at most one actor at a time
    // and never wait for the camera to orbit into a particular room.
    queueMicrotask(()=>{
      if(disposed)return;
      void fetchActorFile(BASE+p.id+".glb",life.signal).then(bytes=>{
        if(disposed)return;
        serial=serial.then(()=>decode(bytes)).catch(()=>{});
      }).catch(()=>{});
    });
  }
  function finishReveal(actor:Actor){
    actor.reveal.value=1;actor.model!.visible=true;
    if(actor.proxy.parent){actor.proxy.removeFromParent();disposeModel(actor.proxy);}
  }
  function finishStroll(a:Actor){
    const r=a.stroll!;r.action.stop();
    r.idle.reset().play();a.mixer!.update(0);
    r.moving=false;r.done=true;
  }
  function tickStroll(a:Actor,dt:number){
    const r=a.stroll;
    if(!r||r.done||firstFramePending){a.mixer?.update(dt);return;}
    const {delaySeconds,durationSeconds,start,end,yaw}=r.path;
    if(!r.moving){
      r.age+=dt;
      if(r.age<delaySeconds){
        const t=T.MathUtils.smoothstep(r.age,delaySeconds-.27,delaySeconds);
        a.anchor.rotation.y=T.MathUtils.lerp(r.initialYaw,yaw,t);
        a.mixer!.update(dt);return;
      }
      a.anchor.rotation.y=yaw;
      r.idle.stop();r.action.reset().play();a.mixer!.update(0);r.moving=true;
    }
    const step=Math.min(dt,durationSeconds-r.time);
    r.time+=step;a.mixer!.update(step);
    const t=r.time/durationSeconds;
    a.anchor.position.x=T.MathUtils.lerp(start.x,end.x,t);
    a.anchor.position.z=T.MathUtils.lerp(start.z,end.z,t);
    a.point.center.x=a.anchor.position.x;a.point.center.z=a.anchor.position.z;
    if(t>=1)finishStroll(a);
  }
  return {
    get readyCount(){return actors.filter(a=>a.model).length;},
    get total(){return actors.length;},
    releaseFirstFrame(){firstFramePending=false;},
    tick(camera:T.PerspectiveCamera,dt:number,{reduced,moving,phase,view,gptWorking}:PhaseOptions){
      light.set(phase);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      for(const a of actors){
        const visible=view!=="coast"&&a.anchor.parent?.visible!==false&&frustum.intersectsSphere(a.point);
        a.anchor.visible=visible;
        if(!a.model)continue;
        if(a.reveal.value<1){
          a.reveal.value=advanceActorReveal(a.reveal.value,dt,reduced,visible);
          if(a.reveal.value===1)finishReveal(a);else a.model.visible=a.reveal.value>0;
        }
        if(reduced&&a.stroll?.moving)finishStroll(a); // stay at the last tested point
        // Work status changes typing activity at a fixed desk, never the
        // resident's room or representation while the network result arrives.
        if(visible&&!moving&&!reduced&&a.reveal.value===1&&(a.id!=="gpt"||gptWorking!==false))tickStroll(a,dt);
      }
    },
    dispose(){
      disposed=true;life.abort();
      for(const a of actors){
        a.mixer?.stopAllAction();if(a.model){a.mixer?.uncacheRoot(a.model);disposeModel(a.model);}
        if(a.proxy.parent)disposeModel(a.proxy);
        a.anchor.removeFromParent();
      }
      actors.length=0;
    },
  };
}
