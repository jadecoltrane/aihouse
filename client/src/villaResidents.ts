import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { FloorView } from "./houseConfig";
import { FLOOR_Y } from "./house/villaConfig";
import type { VillaActor, WalkFloor } from "./house/villaWalkRoute";

// Static preview only. The spatial gate validates each position against the assembled villa.
export const residentSpots = [
  { id: "chii", floor: 1, x: -2.9, z: -.4, radius: .44 },
  { id: "gemini", floor: 3, x: 1.9, z: 0, radius: .40 },
  { id: "grok", floor: 1, x: .55, z: 1.8, radius: .44 },
  { id: "gpt", floor: 2, x: -.3, z: -1.8, radius: .54 },
] as const satisfies readonly { id: VillaActor; floor: WalkFloor; x: number; z: number; radius: number }[];

export type ResidentAssets = Readonly<Partial<Record<VillaActor, string>>>;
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
 for (const texture of textures) {
   texture.dispose();
   if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close();
 }
 for (const g of geo) g.dispose();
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
// Only the standing pose is displayed. Skip clip decoding and the emissive
// textures that wash out the dresses, without modifying the source GLBs.
function standingLoader() {
  return new GLTFLoader().register(({ json }) => ({
    name: "VillaStandingPreview",
    beforeRoot() {
      delete json.animations;
      // The phone pack has 57 facial targets. Keep any authored expression,
      // but avoid allocating morph textures for meshes in their neutral pose.
      const posed = new Set<number>();
      for (const node of json.nodes ?? []) {
        if (node.weights?.some(Boolean)) posed.add(node.mesh);
      }
      for (const [index, mesh] of (json.meshes ?? []).entries()) {
        if (posed.has(index) || mesh.weights?.some(Boolean)) continue;
        for (const primitive of mesh.primitives) delete primitive.targets;
      }
      for (const material of json.materials ?? []) {
        delete material.emissiveTexture;
        delete material.emissiveFactor;
      }
      return null;
    },
  }));
}

export function attachVillaResidents(scene: THREE.Scene, urls: ResidentAssets) {
  const pending = residentSpots.filter(spot => urls[spot.id]);
  const actors: Resident[] = [];
  const loader = standingLoader();
  let shadow: THREE.DataTexture | undefined;
  let request: AbortController | undefined;
  let stopped = false;
  let waitForPaint = true;

  async function load(spot: typeof residentSpots[number], controller: AbortController) {
    const url = new URL(urls[spot.id]!, location.href);
    if (url.origin !== location.origin) throw new Error("Resident GLB must be same-origin");
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url, { signal: controller.signal, mode: "same-origin" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = await response.arrayBuffer();
      if (stopped) return;
      const { scene: model } = await loader.parseAsync(bytes, new URL(".", url).href);
      if (stopped) return release(model);
      poseResidentStanding(model);
      const { min, max } = new THREE.Box3().setFromObject(model, true);
      if (!Number.isFinite(max.y - min.y) || max.y - min.y > 1.6) return release(model);

      const root = new THREE.Group();
      const base = new THREE.Mesh(new THREE.PlaneGeometry(.63, .45), new THREE.MeshBasicMaterial({
        map: shadow ??= shadowTexture(), transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false,
      }));
      base.rotation.x = -Math.PI / 2;
      model.position.y -= min.y;
      model.rotation.y = Math.PI; // authored VRoid front is -Z
      root.add(base, model);
      root.position.set(spot.x, FLOOR_Y[`f${spot.floor}`] + .003, spot.z);
      root.visible = false;
      scene.add(root);
      actors.push({ root, floor: spot.floor });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    update(view: FloorView, moving = false) {
      if (stopped) return;
      for (const actor of actors) actor.root.visible = visible(actor.floor, view);
      // Let the villa paint first, then leave one paint for each GPU upload.
      if (waitForPaint) { waitForPaint = false; return; }
      if (moving || request || !pending.length) return;
      const next = pending.findIndex(spot => visible(spot.floor, view));
      if (next < 0) return;
      const spot = pending.splice(next, 1)[0]!;
      request = new AbortController();
      void load(spot, request).catch(error => {
        if (!stopped) console.warn("Villa resident load failed", spot.id, error);
      }).finally(() => {
        request = undefined;
        waitForPaint = true;
      });
    },
    dispose() {
      stopped = true;
      request?.abort();
      // Dispose shared textures once.
      const detached = new THREE.Group();
      for (const actor of actors) detached.add(actor.root);
      release(detached);
      shadow = undefined;
      actors.length = 0;
    },
  };
}
