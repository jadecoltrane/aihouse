import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { FloorView } from "./houseConfig";
import { FLOOR_Y } from "./house/villaConfig";
import { captureVillaWalkGeometry } from "./house/villaWalkGeometry";
import { createVillaNavigator, type VillaActor, type WalkPoint, type WalkFloor } from "./house/villaWalkRoute";

const heights={1:FLOOR_Y.f1,2:FLOOR_Y.f2,3:FLOOR_Y.f3};
const specs: ReadonlyArray<{id:VillaActor;floor:WalkFloor;a:[number,number];b:[number,number];radius:number;speed:number}> = [
  {id:"chii",floor:1,a:[-2.9,-.4],b:[-1.7,-.4],radius:.44,speed:.49},
  {id:"gemini",floor:3,a:[1.9,0],b:[1.9,1.2],radius:.40,speed:.49},
  {id:"grok",floor:1,a:[.55,1.8],b:[.90,-.79],radius:.44,speed:.50},
  {id:"gpt",floor:2,a:[-.3,-1.8],b:[-.3,-.6],radius:.54,speed:.47},
];
const distance=(a:WalkPoint,b:WalkPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
export function planResidentRoutes(geometry:ReturnType<typeof captureVillaWalkGeometry>){
  return specs.map(({a,b,id,floor,radius,speed})=>{
    const nav=createVillaNavigator(geometry,{radius,height:1.31});
    const p=(coords:[number,number]):WalkPoint=>({floor,x:coords[0],z:coords[1]});
    const result=nav.plan(id,p(a),p(b));
    const leg=result.ok?result.legs[0]:undefined;
    if(!leg||leg.kind!=="walk")return {id,floor,radius,speed,points:[],reason:result.ok===false?result.reason:"no walk leg"} as const;
    const points=leg.points.filter((q,i,arr)=>i===0||distance(q,arr[i-1]!)>.001);
    return {id,floor,radius,speed,points,reason:points.length<2?"no motion":null} as const;
  });
}

type Resident={root:THREE.Group;floor:WalkFloor};

/** Temporary hands-down preview until role-specific Mixamo Idle_Standing clips are available.
 * Use current bind pose for legs, face and secondary chains; never freeze a walk mid-step.
 */
export function poseResidentStanding(root:THREE.Object3D){
  const aim=(joint:THREE.Bone,child:THREE.Bone,direction:THREE.Vector3)=>{
    const from=child.getWorldPosition(new THREE.Vector3()).sub(joint.getWorldPosition(new THREE.Vector3()));
    if(from.lengthSq()<1e-10)return;
    const world=new THREE.Quaternion().setFromUnitVectors(from.normalize(),direction.normalize())
      .multiply(joint.getWorldQuaternion(new THREE.Quaternion()));
    const parent=joint.parent?.getWorldQuaternion(new THREE.Quaternion())??new THREE.Quaternion();
    joint.quaternion.copy(parent.invert().multiply(world));
    joint.updateWorldMatrix(false,true);
  };
  root.updateWorldMatrix(true,true);
  for(const side of ["L","R"]){
    const prefix=`J_Bip_${side}_`;
    const upper=root.getObjectByName(prefix+"UpperArm"), lower=root.getObjectByName(prefix+"LowerArm"),
      hand=root.getObjectByName(prefix+"Hand");
    if(!(upper instanceof THREE.Bone)||!(lower instanceof THREE.Bone)||!(hand instanceof THREE.Bone))continue;
    const outward=Math.sign(lower.getWorldPosition(new THREE.Vector3()).x-upper.getWorldPosition(new THREE.Vector3()).x);
    if(!outward)continue;
    aim(upper,lower,new THREE.Vector3(outward*.33,-1,-.035));
    aim(lower,hand,new THREE.Vector3(outward*.23,-1,-.19));
  }
}

function release(root:THREE.Object3D){
 const textures=new Set<THREE.Texture>(), mats=new Set<THREE.Material>(), geo=new Set<THREE.BufferGeometry>();
 root.traverse(o=>{
   if(!(o instanceof THREE.Mesh))return;
   geo.add(o.geometry);
   for(const m of ([] as THREE.Material[]).concat(o.material))mats.add(m);
   if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose();
 });
 for(const m of mats){for(const v of Object.values(m))if(v instanceof THREE.Texture)textures.add(v);m.dispose();}
 for(const a of textures)a.dispose();for(const g of geo)g.dispose();
}
function visible(floor:WalkFloor,v:FloorView){
 return v==="daily"||v==="open"||v==="show"||v===`f${floor}`||(floor===1&&v==="living");
}
function shadowTexture(){
 const pixels=new Uint8Array(48*48*4);
 for(let y=0;y<48;y++)for(let x=0;x<48;x++){
   const p=(y*48+x)*4, d=Math.hypot((x-23.5)/23.5,(y-23.5)/23.5);
   pixels[p]=54;pixels[p+1]=40;pixels[p+2]=35;pixels[p+3]=Math.round(106*Math.max(0,1-d)**1.5);
 }
 const a=new THREE.DataTexture(pixels,48,48);a.needsUpdate=true;a.colorSpace=THREE.SRGBColorSpace;return a;
}
export function attachVillaResidents(scene:THREE.Scene, house:{group:THREE.Group;groups:Record<string,THREE.Group>}, urls:Readonly<Partial<Record<VillaActor,string>>>){
 const actors:Resident[]=[];
 let stopped=false;let shadow:THREE.DataTexture|undefined;
 const routes=Object.keys(urls).length?planResidentRoutes(captureVillaWalkGeometry(house.group,house.groups)):[];
 const loader=new GLTFLoader();
 for(const route of routes){
   const url=urls[route.id], p=route.points[0]; if(!url||!p||route.reason)continue;
   const parsed=new URL(url,location.href);
   if(parsed.origin!==location.origin)throw new Error("Resident GLB must use the approved same-origin asset path");
   loader.loadAsync(parsed.href).then(g=>{
     if(stopped){release(g.scene);return;}
     poseResidentStanding(g.scene);
     const bounds=new THREE.Box3().setFromObject(g.scene,true);
     if(!Number.isFinite(bounds.min.y)||bounds.max.y-bounds.min.y>1.6){release(g.scene);return;}
     // 裙子变白修复（不改模型文件）：原档部分材质带自发光——Grok 裙
     // emissiveFactor 0.86 且 emissiveTexture 与底色同图、袖口材质底色
     // 纯黑全靠 0.5~0.77 自发光，其余三人的裙材质也挂 emissiveTexture。
     // 自发光叠上小屋室内光会把底色贴图冲成整块白。加载后统一清掉
     // 自发光（emissive 归零、摘 emissiveMap），只保留 baseColorTexture，
     // 并确认底色贴图为 sRGB。
     g.scene.traverse(o=>{
       if(!(o instanceof THREE.Mesh))return;
       for(const m of ([] as THREE.Material[]).concat(o.material)){
         const std=m as THREE.MeshStandardMaterial;
         if(std.emissive){std.emissive.setRGB(0,0,0);std.emissiveIntensity=0;std.emissiveMap=null;std.needsUpdate=true;}
         if(std.map&&std.map.colorSpace!==THREE.SRGBColorSpace){std.map.colorSpace=THREE.SRGBColorSpace;std.map.needsUpdate=true;}
       }
     });
     const root=new THREE.Group(), base=new THREE.Mesh(new THREE.PlaneGeometry(.63,.45),new THREE.MeshBasicMaterial({map:shadow??=shadowTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false}));
     base.rotation.x=-Math.PI/2;root.add(base,g.scene);g.scene.position.y-=bounds.min.y;
     g.scene.rotation.y=Math.PI; // authored VRoid front is -Z
     scene.add(root);root.position.set(p.x,heights[p.floor]+.003,p.z);root.visible=false;
     actors.push({root,floor:p.floor});
   }).catch(e=>{if(!stopped)console.warn("Villa resident load failed",route.id,e);});
 }
 return {
  update(view:FloorView){
    for(const actor of actors)actor.root.visible=visible(actor.floor,view);
  },
  dispose(){
    stopped=true;
    for(const a of actors){a.root.removeFromParent();release(a.root);}
    shadow?.dispose();actors.length=0;
  }
 };
}

