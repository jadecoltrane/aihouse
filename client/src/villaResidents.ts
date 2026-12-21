import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MToonMaterialLoaderPlugin } from "@pixiv/three-vrm-materials-mtoon";
import type { FloorView, RoomName } from "./houseConfig";
import { FLOOR_Y } from "./house/villaConfig";
import type { VillaActor, WalkFloor } from "./house/villaWalkRoute";
import { CHII_WALK_CLIP, createChiiKitchenPilot, type ChiiKitchenPilot } from "./chiiKitchenPilot";

// Static preview only. The spatial gate validates each position against the assembled villa.
export const residentSpots = [
  { id: "chii", room: "厨房", azimuth: 30, floor: 1, x: -2.9, z: -.4, radius: .44 },
  { id: "gemini", room: "阁楼睡房", azimuth: 0, floor: 3, x: 1.9, z: 0, radius: .40 },
  { id: "grok", room: "客厅", azimuth: 0, floor: 1, x: .55, z: 1.8, radius: .44 },
  { id: "gpt", room: "书房", azimuth: 18, floor: 2, x: -.3, z: -1.8, radius: .54 },
] as const satisfies readonly { id: VillaActor; room: RoomName; azimuth: number; floor: WalkFloor; x: number; z: number; radius: number }[];

export type ResidentAssets = Readonly<Partial<Record<VillaActor, string>>>;
type Resident = {root: THREE.Group; model: THREE.Group; spot: typeof residentSpots[number]; pilot?:ReturnType<typeof createChiiKitchenPilot>;standingCached:boolean};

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


/** Bake the existing standing pose once. The rig and original buffers remain
 * untouched and can be restored before any animation or facial expression.
 * Blended primitives keep their original draw ordering and live skinning. */
export function cacheResidentStandingSkin(root: THREE.Object3D) {
  root.updateWorldMatrix(true, false);
  root.updateMatrixWorld(true);
  const entries: { source: THREE.SkinnedMesh; baked: THREE.Mesh; mask: number }[] = [];
  const idx = new THREE.Vector4(), weights = new THREE.Vector4(), v = new THREE.Vector4();
  const mapped = new THREE.Vector4(), sum = new THREE.Vector4();
  root.traverse(node => {
    if (!(node instanceof THREE.SkinnedMesh) || !node.skeleton || !node.layers.mask ||
        node.customDepthMaterial || node.customDistanceMaterial) return;
    const g = node.geometry;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    if (materials.some(mat => mat.transparent) || Object.keys(g.morphAttributes).length) return;
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), t = g.getAttribute("tangent");
    const ids = g.getAttribute("skinIndex"), ws = g.getAttribute("skinWeight");
    if (!p || !ids || !ws || ids.itemSize !== 4 || ws.itemSize !== 4 ||
        ids.count !== p.count || ws.count !== p.count) return;

    // Mirrors the Three skinning shader: position has w=1, directions w=0.
    // In particular, normals are not inverse-transposed or re-normalized here.
    const matrices = node.skeleton.bones.map((bone, i) =>
      new THREE.Matrix4().multiplyMatrices(node.bindMatrixInverse, bone.matrixWorld)
        .multiply(node.skeleton.boneInverses[i]!).multiply(node.bindMatrix));
    const pos = new Float32Array(p.count * 3);
    const normal = n && new Float32Array(p.count * 3);
    const tangent = t && new Float32Array(p.count * 4);
    function transform(x: number, y: number, z: number, w: number) {
      v.set(x, y, z, w);
      sum.set(0, 0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const weight = weights.getComponent(k);
        if (weight) sum.addScaledVector(mapped.copy(v).applyMatrix4(matrices[idx.getComponent(k)]!), weight);
      }
    }
    for (let i = 0; i < p.count; i++) {
      idx.fromBufferAttribute(ids, i);
      weights.fromBufferAttribute(ws, i);
      for (let k = 0; k < 4; k++) if (weights.getComponent(k) && !matrices[idx.getComponent(k)]) return;
      transform(p.getX(i), p.getY(i), p.getZ(i), 1);
      const j = i * 3;
      pos[j] = sum.x; pos[j+1] = sum.y; pos[j+2] = sum.z;
      if (n && normal) {
        transform(n.getX(i), n.getY(i), n.getZ(i), 0);
        normal[j] = sum.x; normal[j+1] = sum.y; normal[j+2] = sum.z;
      }
      if (t && tangent) {
        transform(t.getX(i), t.getY(i), t.getZ(i), 0);
        const k = i * 4;
        tangent[k] = sum.x; tangent[k+1] = sum.y; tangent[k+2] = sum.z; tangent[k+3] = t.getW(i);
      }
    }
    const geometry = new THREE.BufferGeometry();
    // Vertex order, UVs, colors, index, draw range and material groups are
    // shared/preserved; only the deformed channels get new storage.
    for (const key of Object.keys(g.attributes)) {
      if (key !== "skinIndex" && key !== "skinWeight") geometry.setAttribute(key, g.getAttribute(key));
    }
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    if (normal) geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    if (tangent) geometry.setAttribute("tangent", new THREE.BufferAttribute(tangent, 4));
    geometry.setIndex(g.index);
    for (const group of g.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
    geometry.setDrawRange(g.drawRange.start, g.drawRange.count);
    // Use the same sphere as Three uses for the posed SkinnedMesh.
    if (!node.boundingSphere) node.computeBoundingSphere();
    geometry.boundingSphere = node.boundingSphere!.clone();

    const baked = new THREE.Mesh(geometry, node.material);
    baked.castShadow = node.castShadow;
    baked.receiveShadow = node.receiveShadow;
    baked.renderOrder = node.renderOrder;
    baked.frustumCulled = node.frustumCulled;
    baked.layers.mask = node.layers.mask;
    entries.push({ source: node, baked, mask: node.layers.mask });
  });
  for (const { source, baked } of entries) {
    source.layers.mask = 0;
    source.add(baked);
  }
  return {
    count: entries.length,
    restore() {
      for (const { source, baked, mask } of entries) {
        source.remove(baked);
        source.layers.mask = mask;
        baked.geometry.dispose();
      }
      entries.length = 0;
    },
  };
}

function materialsIn(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  root.traverse(node => {
    if (node instanceof THREE.Mesh) {
      for (const m of ([] as THREE.Material[]).concat(node.material)) materials.add(m);
    }
  });
  return materials;
}
function directTextures(materials: Iterable<THREE.Material>) {
  const textures = new Set<THREE.Texture>();
  for (const material of materials) for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) textures.add(value);
  }
  return textures;
}
function closeBitmaps(images: Iterable<unknown>) {
  if (typeof ImageBitmap === "undefined") return;
  for (const image of new Set(images)) if (image instanceof ImageBitmap) image.close();
}
function pngView(bytes: ArrayBuffer, parser: GLTF["parser"], texture: THREE.Texture) {
  const textureIndex = parser.associations.get(texture)?.textures;
  if (textureIndex === undefined || bytes.byteLength < 28) return;
  const definition = parser.json.textures?.[textureIndex];
  const image = parser.json.images?.[definition?.source];
  if (definition?.extensions || image?.mimeType !== "image/png" || image.uri !== undefined) return;
  const region = parser.json.bufferViews?.[image.bufferView];
  const size = region?.byteLength, offset = region?.byteOffset ?? 0;
  // Only small embedded PNGs are eligible: no remote URLs, decompression,
  // expensive full atlas hashing, or browser pixel readbacks.
  if (region?.buffer !== 0 || region.extensions || parser.json.buffers?.[0]?.uri !== undefined ||
      !Number.isInteger(size) || size < 24 || size > 65_536 || !Number.isInteger(offset) || offset < 0) return;
  const file = new DataView(bytes);
  if (file.getUint32(0, true) !== 0x46546c67 || file.getUint32(4, true) !== 2) return;
  const chunk = 20 + file.getUint32(12, true);
  if (chunk + 8 > file.byteLength || file.getUint32(chunk + 4, true) !== 0x004e4942 ||
      offset + size > file.getUint32(chunk, true) || chunk + 8 + offset + size > file.byteLength) return;
  const result = new Uint8Array(bytes, chunk + 8 + offset, size);
  if (result[0] !== 137 || result[1] !== 80 || result[2] !== 78 || result[3] !== 71 ||
      result[4] !== 13 || result[5] !== 10 || result[6] !== 26 || result[7] !== 10) return;
  return result;
}
function baseMapKey(map: THREE.Texture, png: Uint8Array) {
  // Equal upload settings AND equal UV behavior are required before
  // replacing one base-map reference with another.
  const image = map.image as { width?: number; height?: number };
  return JSON.stringify([png.length, png[24], png[png.length >> 1], png[png.length - 7],
    map.mapping, map.channel, map.wrapS, map.wrapT, map.magFilter, map.minFilter,
    map.anisotropy, map.format, map.internalFormat, map.type, map.colorSpace,
    map.flipY, map.premultiplyAlpha, map.generateMipmaps, map.mipmapsAutoUpdate, map.unpackAlignment,
    map.rotation, map.matrixAutoUpdate, map.offset.toArray(), map.repeat.toArray(),
    map.center.toArray(), map.matrix.elements, image.width, image.height]);
}

/** Per-attachment pool. Admit only a validated resident that will remain
 * mounted until collective disposal, never a rejected/cancelled model. */
export class ResidentBaseMapPool {
  private entries = new Map<string, { png: Uint8Array; map: THREE.Texture }[]>();
  admit(root: THREE.Object3D, parser: GLTF["parser"], bytes: ArrayBuffer) {
    const materials = materialsIn(root);
    const replaced = new Set<THREE.Texture>();
    let sharedMaps = 0;
    for (const mat of materials) {
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial)) continue;
      const map = mat.map;
      if (!map || map.constructor !== THREE.Texture || map.onUpdate || map.mipmaps.length ||
          map.colorSpace !== THREE.SRGBColorSpace || !map.image || !map.source.dataReady ||
          !Object.keys(map.userData).every(k => k === "mimeType")) continue;
      const png = pngView(bytes, parser, map);
      if (!png) continue;
      const key = baseMapKey(map, png), matches = this.entries.get(key) ?? [];
      const existing = matches.find(item =>
        baseMapKey(item.map, item.png) === key && png.every((v, index) => v === item.png[index]));
      if (!existing) {
        // Don't pin a full GLB's ArrayBuffer through a short typed view.
        matches.push({ png: png.slice(), map });
        this.entries.set(key, matches);
      } else if (existing.map !== map) {
        mat.map = existing.map;
        replaced.add(map);
        sharedMaps++;
      }
    }

    const activeTextures = directTextures(materials);
    for (const matches of this.entries.values()) for (const { map } of matches) activeTextures.add(map);
    const activeImages = new Set([...activeTextures].map(map => map.image));
    const unreferenced = [...replaced].filter(map => !activeTextures.has(map));
    for (const map of unreferenced) map.dispose();
    closeBitmaps(unreferenced.map(map => map.image).filter(image => !activeImages.has(image)));
    return sharedMaps;
  }
  clear() { this.entries.clear(); }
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
 for (const texture of textures) texture.dispose();
 closeBitmaps([...textures].map(texture => texture.image));
 for (const g of geo) g.dispose();
}
function visible({id,floor}: Resident["spot"], v: FloorView, focus?: VillaActor | null) {
 if (v === "focus") return id === focus;
 // 远景（show/coast，方案 A）不显示也不加载住户：update 只给
 // visible 的住户排加载，远景一个都不排，点房子进中景才加载。
 return v==="daily"||v==="open"||v===`f${floor}`||(floor===1&&v==="living");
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
// VRMC_materials_mtoon is registered so outfit-candidate hair/tails/shoes
// keep their authored cel shade and outline instead of a PBR fallback; the
// plugin also generates the outline pass (a second material group per
// outline primitive), which the standing-skin cache preserves as-is.
export type ResidentModelLoaderConfiguration = (loader: GLTFLoader) => void;
export function createResidentLoader(mode: "standing" | "animated" | "pilot" = "standing", configure?: ResidentModelLoaderConfiguration) {
  const loader = new GLTFLoader();
  // MToon is registered by default (owner-approved); a configure callback
  // for a future reviewed close model must not register it a second time.
  loader.register(parser => new MToonMaterialLoaderPlugin(parser));
  loader.register(({ json }) => ({
    name: "VillaStandingPreview",
    beforeRoot() {
      if (mode === "standing") {
        delete json.animations;
      } else if (mode === "pilot") {
        json.animations = json.animations?.filter((anim:{name?:string}) => anim.name === CHII_WALK_CLIP);
      }
      if (mode !== "animated") {
        // The phone pack has 57 facial targets. Keep any authored expression,
        // but avoid allocating morph textures for meshes in their neutral pose.
        const posed = new Set<number>();
        if (mode === "pilot") {
          for (const animation of json.animations ?? []) {
            for (const channel of animation.channels ?? []) {
              if (channel.target?.path !== "weights") continue;
              const mesh=json.nodes?.[channel.target.node]?.mesh;
              if (typeof mesh === "number") posed.add(mesh);
            }
          }
        }
        for (const node of json.nodes ?? []) {
          if (node.weights?.some(Boolean)) posed.add(node.mesh);
        }
        for (const [index, mesh] of (json.meshes ?? []).entries()) {
          if (posed.has(index) || mesh.weights?.some(Boolean)) continue;
          for (const primitive of mesh.primitives) delete primitive.targets;
        }
      }
      for (const material of json.materials ?? []) {
        // Clothes/skin/face keep the de-emissive fix. MToon materials keep
        // their authored small emissive lift: it is part of the cel look
        // (hair shade, cat/dragon tails, shoes), not the dress wash-out.
        if (material.extensions?.VRMC_materials_mtoon) continue;
        delete material.emissiveTexture;
        delete material.emissiveFactor;
      }
      return null;
    },
  }));
  configure?.(loader);
  return loader;
}

export function attachVillaResidents(scene: THREE.Scene, urls: ResidentAssets, kitchenPilot?: ChiiKitchenPilot, configure?: ResidentModelLoaderConfiguration, onLoadError?: (id: VillaActor) => void) {
  const pending = residentSpots.filter(spot => urls[spot.id] || (spot.id==="chii" && kitchenPilot));
  const actors: Resident[] = [];
  const loader = createResidentLoader("standing", configure);
  const baseMapPool = new ResidentBaseMapPool();
  let shadow: THREE.DataTexture | undefined;
  let request: AbortController | undefined;
  let stopped = false;
  let waitForPaint = true;
  let nextLoadAt = 0;

  async function load(spot: typeof residentSpots[number], controller: AbortController) {
    const pilot = spot.id==="chii" ? kitchenPilot : undefined;
    const url = new URL(pilot?.assetUrl ?? urls[spot.id]!, location.href);
    if (url.origin !== location.origin) throw new Error("Resident GLB must be same-origin");
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url, { signal: controller.signal, mode: "same-origin" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = await response.arrayBuffer();
      if (stopped) return;
      const { scene: model, parser, animations } = await (pilot ? createResidentLoader("pilot") : loader).parseAsync(bytes, new URL(".", url).href);
      if (stopped) return release(model);
      poseResidentStanding(model);
      const { min, max } = new THREE.Box3().setFromObject(model, true);
      if (!Number.isFinite(max.y - min.y) || max.y - min.y > 1.6) {
        release(model);
        throw new Error(`Resident model height out of range: ${max.y - min.y}`);
      }

      baseMapPool.admit(model, parser, bytes);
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
      const clip=pilot && animations.find(a=>a.name===CHII_WALK_CLIP);
      // This one-shot scene opens already facing the aisle; don't rotate
      // planted shoes in place just because there is no authored turn clip.
      if (pilot && clip) root.rotation.y=Math.atan2(pilot.to.x-pilot.from.x,pilot.to.z-pilot.from.z);
      const motion=pilot && clip ? createChiiKitchenPilot(root,model,clip,pilot) : undefined;
      if (!motion) root.rotation.y=0;
      root.name="villa-resident-"+spot.id;
      root.userData.chiiKitchenPilot=motion?.phase() ?? (pilot?"missing-clip":undefined);
      if (!motion) cacheResidentStandingSkin(model);
      actors.push({ root, model, spot, pilot:motion, standingCached:!motion });
    } finally {
      clearTimeout(timer);
    }
  }

  const _pickCenter = new THREE.Vector3();
  function pickHit(ray: THREE.Raycaster, distance: number) {
    let id: VillaActor | undefined;
    for (const {root, model, spot} of actors) {
      if (!root.visible) continue;
      // 包围球先筛：射线连住户身周 0.85m 都碰不到就不逐面
      // 测模型（中景每次点击原本要扫四具模型的全部面）。
      _pickCenter.copy(root.position); _pickCenter.y += 0.55;
      if (ray.ray.distanceSqToPoint(_pickCenter) > 0.85 * 0.85) continue;
      if (ray.ray.origin.distanceTo(_pickCenter) - 0.85 >= distance) continue;
      const hit = ray.intersectObject(model, true)[0];
      if (hit && hit.distance < distance) {
        distance = hit.distance;
        id = spot.id;
      }
    }
    return id ? { id, distance } : undefined;
  }

  return {
    pickHit,
    pick(ray: THREE.Raycaster, distance: number) { return pickHit(ray, distance)?.id; },
    hasVisible(id: VillaActor) { return actors.some(actor => actor.spot.id === id && actor.root.visible); },
    update(view: FloorView, moving = false, focus?: VillaActor | null, dt = 0, reduceMotion = false) {
      if (stopped) return;
      for (const actor of actors) {
        actor.root.visible = visible(actor.spot, view, focus);
        if (!actor.pilot) continue;
        actor.pilot.tick(dt, actor.root.visible && view!=="focus" && !moving && !reduceMotion);
        const phase=actor.pilot.phase();
        actor.root.userData.chiiKitchenPilot=phase;
        if (phase==="stopped" && !actor.standingCached) {
          cacheResidentStandingSkin(actor.model);
          actor.standingCached=true;
        }
      }
      // Let the villa paint first, then leave one paint for each GPU upload.
      if (waitForPaint) { waitForPaint = false; return; }
      // 模型之间留 400ms 空档：解析+上传是主线程重活，
      // 连着来会把刚停稳的画面再卡几下。
      if (moving || request || !pending.length || performance.now() < nextLoadAt) return;
      const next = pending.findIndex(spot => visible(spot, view, focus));
      if (next < 0) return;
      const spot = pending.splice(next, 1)[0]!;
      request = new AbortController();
      void load(spot, request).catch(error => {
        if (!stopped) {
          console.warn("Villa resident load failed", spot.id, error);
          onLoadError?.(spot.id);
        }
      }).finally(() => {
        request = undefined;
        waitForPaint = true;
        nextLoadAt = performance.now() + 400;
      });
    },
    pilotPhase():string|undefined {
      return actors.find(actor=>actor.spot.id==="chii")?.root.userData.chiiKitchenPilot;
    },
    isPilotActive(view:FloorView, focus?:VillaActor|null) {
      return view!=="focus" && actors.some(actor=>actor.pilot && actor.pilot.phase()!=="stopped" && visible(actor.spot,view,focus));
    },
    dispose() {
      stopped = true;
      request?.abort();
      // Dispose shared textures once.
      const detached = new THREE.Group();
      for (const actor of actors) {actor.pilot?.dispose();detached.add(actor.root);}
      release(detached);
      baseMapPool.clear();
      shadow = undefined;
      actors.length = 0;
    },
  };
}
