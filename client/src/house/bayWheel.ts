import * as T from "three";
import type { PaintBatch } from "./malibu";
import type { DayPhase } from "../houseConfig";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

type P=[number,number,number];
const tau=Math.PI*2,ivory=0xf3e4cf;
export const BAY_WHEEL={x:-38,z:-18,radius:2.16,period:44} as const;

// One distant landmark, fitted to the existing west headland. A zero
// pivot leaves the trestle still. Each cabin shares a single orbit point,
// so the floor stays horizontal while the spoke tips travel around the rim.
export function createBayWheel(batch:PaintBatch,ground:(x:number,z:number)=>number){
  const {x,z,radius}=BAY_WHEEL;
  const y=ground(x,z)+3.14, yaw=Math.atan2(-x,-z);
  const pivots:number[]=[], glow:number[]=[];
  function tag(anchor?:P, glowWeight=0){
    for(let i=pivots.length/2;i<batch.p.length/3;i++){
      pivots.push(anchor?.[0]??batch.p[i*3]!,anchor?.[1]??batch.p[i*3+1]!);
      glow.push(glowWeight);
    }
  }
  const rim=(i:number):P=>[radius*Math.cos(i*tau/40),radius*Math.sin(i*tau/40),0];
  for(const d of [-.31,.31])for(const u of [-1.12,1.12]){
    const base=ground(x+u*Math.cos(yaw)+d*Math.sin(yaw),z-u*Math.sin(yaw)+d*Math.cos(yaw))-y;
    batch.tube([u,base-.04,d],[0,.012,d],.099,.056,0xe4d3bf,5,true);
  }
  batch.box(0,-2.713,0,2.23,.236,.77,0xe0c6af);
  tag([0,0,0]);
  batch.tube([0,0,-.4],[0,0,.4],.173,.173,0xffb476,8);
  tag([0,0,0],.76);
  for(let i=0;i<40;i++){
    batch.tube(rim(i),rim(i+1),.042,.042,ivory,4,true);
    tag(undefined,.64);
    if(i%5===0){
      batch.tube([0,0,0],rim(i),.026,.023,ivory,4,true);
      tag();
    }else if(i%5===2){
      batch.geo(new T.OctahedronGeometry(.076).translate(...rim(i)),0xffcd7d);
      tag(undefined,.93);
    }
  }
  for(let j=0;j<8;j++){
    const hub=rim(j*5),[u,v]=hub;
    const paint=[0xe9a9bf,0xa7d5c6,0xf5e4c9,0xc7b8df][j%4]!;
    batch.box(u,v-.137,0,.364,.20,.327,0xffdd98);
    tag(hub,1);
    batch.box(u,v-.286,0,.396,.129,.356,paint);
    for(const xOff of [-.15,0,.15])batch.box(u+xOff,v-.147,0,.026,.201,.35,paint);
    batch.tube([u,v-.06,0],[u,v+.059,0],.306,.135,paint,6);
    tag(hub);
  }
  const raw=new T.BufferGeometry();
  raw.setAttribute("position",new T.Float32BufferAttribute(batch.p,3));
  raw.setAttribute("color",new T.Float32BufferAttribute(batch.c,3));
  raw.setAttribute("wheelPivot",new T.Float32BufferAttribute(pivots,2));
  raw.setAttribute("wheelGlowWeight",new T.Float32BufferAttribute(glow,1));
  const geometry=mergeVertices(raw,.00002);
  raw.dispose();
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),3.58);
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  const turn=new T.Vector2(1,0);
  mat.userData.noShadow=true;
  // Keep the glow inside the same fogged opaque mesh and draw.
  const night={value:0},awake={value:1};
  mat.customProgramCacheKey=()=>"bay-wheel-v3-bedtime";
  mat.onBeforeCompile=shader=>{
    shader.uniforms.wheelTurn={value:turn};
    shader.uniforms.wheelNight=night;
    shader.uniforms.wheelAwake=awake;
    shader.vertexShader="attribute vec2 wheelPivot; attribute float wheelGlowWeight; uniform vec2 wheelTurn; varying float vWheelGlowWeight;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>",`#include <begin_vertex>
        vWheelGlowWeight=wheelGlowWeight;
        transformed.xy += (wheelTurn.x-1.)*wheelPivot + wheelTurn.y*vec2(-wheelPivot.y,wheelPivot.x);`);
    shader.fragmentShader="uniform float wheelNight,wheelAwake; varying float vWheelGlowWeight;\n"+shader.fragmentShader.replace(
      "#include <opaque_fragment>",`float nightDim = mix(1.0, mix(.20,.42,wheelAwake), wheelNight * (1.0 - vWheelGlowWeight * .65 * wheelAwake));
        outgoingLight = outgoingLight * nightDim + wheelNight * wheelAwake * vWheelGlowWeight * vec3(.05,.037,.016);
        #include <opaque_fragment>`);
  };
  const mesh=new T.Mesh(geometry,mat);
  mesh.position.set(x,y,z);mesh.rotation.y=yaw;
  mesh.name="bay_observation_wheel";
  mesh.userData.skipVillaPicking=true;
  mesh.userData.wheelTurn=turn;
  mesh.userData.setWheelPhase=(phase:DayPhase)=>{night.value=phase==="night"?1:phase==="dusk"?0.35:0;};
  mesh.userData.setWheelAwake=(value:number)=>{awake.value=value;};
  return mesh;
}

export function bindBayWheel(root:T.Object3D){
  const mesh=root.getObjectByName("bay_observation_wheel");
  if(!(mesh instanceof T.Mesh))return (_dt:number,_reduced:boolean,_camera:T.Camera)=>{};
  const turn=mesh.userData.wheelTurn as T.Vector2;
  const frustum=new T.Frustum(),clip=new T.Matrix4(),bounds=new T.Sphere();
  mesh.updateWorldMatrix(true,false);
  bounds.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
  let elapsed=0;
  return (dt:number,reduced:boolean,camera:T.Camera)=>{
    if(reduced||!(dt>0)||!Number.isFinite(dt))return;
    for(let p:T.Object3D|null=mesh;p;p=p.parent)if(!p.visible)return;
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!frustum.intersectsSphere(bounds))return;
    elapsed=(elapsed+Math.min(dt,.1))%BAY_WHEEL.period;
    const angle=tau*elapsed/BAY_WHEEL.period;
    turn.set(Math.cos(angle),Math.sin(angle));
  };
}
