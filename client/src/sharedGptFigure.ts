// One GLB shared by two logical GPT residents. No furniture or geometry changes.
import type { DayPhase } from "./houseConfig";
import { actorLight } from "./actorLight";
import { fetchActorFile } from "./actorAssets";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { seatsOf,seatRotation } from "./house/furnitureConfig";
// The SDK's GLB asset bundling contract is not present in this repo.
// Pin the existing public release instead of duplicating a 2.8 MB asset.
const LOCAL_MODEL="/assets/models/gpt.glb";
const MODEL="https://raw.githubusercontent.com/jadecoltrane/aihouse/632552a82e1e3e51a6ddb85b52a3786298726a17/assets/models/gpt.glb";
export function disposeModel(root:THREE.Object3D){
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
  root.traverse(o=>{
    if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose();
    if(!(o instanceof THREE.Mesh))return;
    geometries.add(o.geometry);
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      materials.add(m);
      for(const value of Object.values(m))if(value instanceof THREE.Texture)textures.add(value);
    }
  });
  for(const g of geometries)g.dispose();
  for(const t of textures)t.dispose();
  for(const m of materials)m.dispose();
}
export function mountSharedGptFigure(floor:THREE.Group|undefined,working:()=>boolean,shadowRefresh:()=>void){
  let root:THREE.Group|undefined,mixer:THREE.AnimationMixer|undefined,clips:THREE.AnimationClip[]=[],last:boolean|undefined,disposed=false;
  const desk=seatsOf("studio_work_table").find(s=>s.id==="desk_s2")!;
  const idle=seatsOf("study_armchair")[0]!;
  let loading=false, retryAfter=0;
  const light=actorLight(),life=new AbortController();
  const bounds=new THREE.Sphere(new THREE.Vector3(),.72);
  const frustum=new THREE.Frustum(),matrix=new THREE.Matrix4();
  function inFrame(camera:THREE.PerspectiveCamera){
    const next=working();
    bounds.center.set(next?desk.x:.850,(next?desk:idle).y+.5,next?desk.z:.540);
    camera.updateMatrixWorld();
    return frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).intersectsSphere(bounds);
  }
  function update(){
    if(!root||!floor)return;
    const next=working();if(next===last)return;last=next;
    const slot=next?desk:idle;
    // Furniture floor group has a world Y offset; slot.y is already world Y.
    // The reading slot is an approach point, not the chair cushion.
    root.position.set(next?slot.x:.850,slot.y-floor.position.y+.003,next?slot.z:.540);
    root.rotation.y=seatRotation(slot);
    mixer?.stopAllAction();
    const desired=next?["Typing","Sit","Idle"]:["Rest","Sit","Idle"];
    const clip=desired.map(name=>clips.find(c=>c.name.toLowerCase()===name.toLowerCase())).find(Boolean);
    if(clip){mixer?.clipAction(clip).reset().play();mixer?.update(0);}
    shadowRefresh();
  }
  function tick(dt:number,allow:boolean,phase:DayPhase="day",camera?:THREE.PerspectiveCamera){
    light.set(phase);
    if(!floor||disposed)return;
    const visible=allow&&floor.visible&&(!camera||inFrame(camera));
    if(root){
      if(root.visible!==visible){root.visible=visible;shadowRefresh();}
      if(visible){update();if(dt>0)mixer?.update(dt);}
      return;
    }
    if(!visible||loading||performance.now()<retryAfter)return;
    loading=true;
    void fetchActorFile(LOCAL_MODEL,life.signal,true,MODEL).then(async bytes=>{
      if(disposed)return;
      const gltf=await new GLTFLoader().parseAsync(bytes,LOCAL_MODEL.slice(0,LOCAL_MODEL.lastIndexOf("/")+1));
      if(disposed){disposeModel(gltf.scene);return;}
      root=gltf.scene;clips=gltf.animations;mixer=new THREE.AnimationMixer(root);
      // Visibility is decided with the dining actor on the next paint, not
      // against the status at the start of this asynchronous request.
      root.visible=false;
      light.bind(root);
      floor.add(root);
    }).catch(()=>{loading=false;retryAfter=performance.now()+60_000;});
  }
  return {tick,dispose(){disposed=true;life.abort();if(root){mixer?.stopAllAction();mixer?.uncacheRoot(root);root.removeFromParent();disposeModel(root);root=undefined;} }};
}
