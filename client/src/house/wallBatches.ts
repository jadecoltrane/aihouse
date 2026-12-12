import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { GroupMap } from "./shell";

/**
 * 外墙跨墙合批，静态顶点常驻 GPU。动画只送每面墙的 scale/offset；
 * 遮挡索引仅在可见性确实变化时重排。透明墙仍由原 Group 正常控制。
 */
export function batchWalls(root: THREE.Group, groups: GroupMap, dessertGlow?:{value:number}): () => void {
  type Part = {
    mesh: THREE.Mesh;
    wall: THREE.Group;
    parent: THREE.Group;
    geometry: THREE.BufferGeometry;
    start: number;
    slot: number;
  };
  const walls = Object.values(groups).filter(g => g.name.startsWith("wall_"));
  if (!walls.length) return () => {};
  const transforms = new Float32Array(walls.length * 2);
  for (let i = 0; i < walls.length; i++) transforms[i * 2] = 1;
  const uniform = { value: transforms };
  const install = (material: THREE.Material, localIcing = false) => {
    material.onBeforeCompile = shader => {
      shader.uniforms.villaWallTransform = uniform;
      shader.vertexShader = `attribute float villaWallSlot;
uniform vec2 villaWallTransform[${walls.length}];
` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          objectNormal.y /= villaWallTransform[int(villaWallSlot)].x;
          #ifdef USE_TANGENT
            objectTangent.y *= villaWallTransform[int(villaWallSlot)].x;
          #endif`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vec2 wallShift = villaWallTransform[int(villaWallSlot)];
          transformed.y = transformed.y * wallShift.x + wallShift.y;`);
      if(localIcing&&dessertGlow){
        shader.uniforms.dessertGlow=dessertGlow;
        shader.vertexShader="varying float vDessertIcing;\n"+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace("#include <uv_vertex>",`#include <uv_vertex>
          vDessertIcing = uv.x < -98.0 ? 0.44 + 0.56 * sin(3.14159265 * clamp(uv.y, 0.0, 1.0)) : 0.0;`);
        shader.fragmentShader="varying float vDessertIcing;\nuniform float dessertGlow;\n"+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(0.95, 0.15, 0.29) * (dessertGlow * vDessertIcing);`);
      }
    };
    material.customProgramCacheKey = () => `villa-cut-wall-v1-${walls.length}${localIcing?"-icing":""}`;
    return material;
  };
  const buckets = new Map<string, Part[]>();
  for (const [slot, wall] of walls.entries()) {
    const parents = [wall, ...wall.children.filter((o): o is THREE.Group =>
      o instanceof THREE.Group && o.userData.hideWhenCut)];
    for (const parent of parents) {
      for (const mesh of parent.children) {
        if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh ||
            Array.isArray(mesh.material) || mesh.material.transparent) continue;
        const key = [mesh.material.uuid, mesh.castShadow, mesh.receiveShadow, mesh.renderOrder].join(":");
        const parts = buckets.get(key) ?? [];
        const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        mesh.updateMatrix();
        geometry.applyMatrix4(mesh.matrix);
        parts.push({ mesh, wall, parent, geometry, start: 0, slot });
        buckets.set(key, parts);
      }
    }
  }

  const updates: Array<() => void> = [];
  const depth = install(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const distance = install(new THREE.MeshDistanceMaterial());
  let depthUsers = 0;
  for (const parts of buckets.values()) {
    const first = parts[0]!;
    if (parts.length === 1) {
      first.geometry.dispose();
      continue;
    }
    let count = 0;
    for (const part of parts) {
      part.start = count;
      count += part.geometry.getAttribute("position").count;
      part.geometry.translate(0, part.wall.position.y, 0);
    }
    const geometry = mergeGeometries(parts.map(p => p.geometry));
    for (const p of parts) p.geometry.dispose();
    if (!geometry) continue;
    const baseMaterial = first.mesh.material as THREE.Material;
    // Only the one already batched, opaque wall material containing the
    // icing needs this tiny shader extension; all other wall programs stay.
    const uv=geometry.getAttribute("uv");
    let localIcing=false;
    if(dessertGlow&&uv&&baseMaterial instanceof THREE.MeshStandardMaterial){
      for(let i=0;i<uv.count;i++){
        if(uv.getX(i)<-98){localIcing=true;break;}
      }
    }
    const drawMaterial = install(baseMaterial.clone(),localIcing);
    const batch = new THREE.Mesh(geometry, drawMaterial);
    batch.name = "wall_batch";
    batch.castShadow = first.mesh.castShadow;
    batch.receiveShadow = first.mesh.receiveShadow;
    batch.renderOrder = first.mesh.renderOrder;
    if (batch.castShadow) {
      batch.customDepthMaterial = depth;
      batch.customDistanceMaterial = distance;
      depthUsers++;
    }
    // Phase changes still belong to the original shared material. The clone
    // is only the wall shader variant, not an independent lighting palette.
    batch.onBeforeRender = () => {
      if (drawMaterial instanceof THREE.MeshStandardMaterial && baseMaterial instanceof THREE.MeshStandardMaterial) {
        drawMaterial.emissive.copy(baseMaterial.emissive);
        drawMaterial.emissiveIntensity = baseMaterial.emissiveIntensity;
      }
    };
    // Large world-space batch stays conservatively visible; drawRange skips
    // actual hidden triangles.
    batch.frustumCulled = false;
    batch.userData.wallRanges = parts.map(p => ({ start: p.start, name: p.parent.name, slot: p.slot }));
    batch.userData.wallTransforms = transforms;
    root.add(batch);
    for (const p of parts) {
      p.parent.remove(p.mesh);
      p.mesh.geometry.dispose();
    }
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    const ids = new Float32Array(count);
    const identity = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) identity[i] = i;
    const indices = new THREE.BufferAttribute(identity.slice(), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(indices);
    const ranges = parts.map(({wall, parent, start, slot}, i) => {
      const end=parts[i+1]?.start ?? count;
      ids.fill(slot,start,end);
      return {wall, parent, start, end, slot, visible:true, rayScale:1};
    });
    geometry.setAttribute("villaWallSlot",new THREE.BufferAttribute(ids,1));
    updates.push(() => {
      let reindex = false;
      for (const r of ranges) {
        const visible = r.wall.visible && r.parent.visible;
        if (visible === r.visible) continue;
        r.visible = visible;
        reindex = true;
      }
      if (!reindex) return;
      let used = 0;
      for (const r of ranges) {
        if (!r.visible) continue;
        indices.array.set(identity.subarray(r.start,r.end),used);
        used += r.end-r.start;
      }
      geometry.setDrawRange(0,used);
      indices.clearUpdateRanges();
      if (used) indices.addUpdateRange(0,used);
      indices.needsUpdate = used>0;
      batch.visible = used>0;
    });

    // Three's stock CPU raycast does not see vertex shader deformation.
    // Keep an unrendered lazy copy of positions for actual taps/hover hints,
    // and refresh only affected ranges when a ray is requested.
    let rayGeometry: THREE.BufferGeometry | undefined;
    let proxy: THREE.Mesh | undefined;
    const intersections: THREE.Intersection[] = [];
    batch.raycast = (raycaster, hits) => {
      if(!rayGeometry){
        rayGeometry=new THREE.BufferGeometry();
        rayGeometry.setAttribute("position",position.clone());
        const uv=geometry.getAttribute("uv");
        if(uv)rayGeometry.setAttribute("uv",uv);
        rayGeometry.setIndex(indices);
        geometry.computeBoundingBox();
        const bounds=geometry.boundingBox!.clone();
        for(const r of ranges){
          bounds.min.y=Math.min(bounds.min.y,r.wall.position.y);
          bounds.max.y=Math.max(bounds.max.y,r.wall.position.y);
        }
        rayGeometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
        proxy=new THREE.Mesh(rayGeometry, drawMaterial);
      }
      const rayPosition=rayGeometry.getAttribute("position") as THREE.BufferAttribute;
      const input=position.array, output=rayPosition.array;
      for(const r of ranges){
        if(!r.visible)continue;
        const scale=transforms[r.slot*2]!;
        if(r.rayScale===scale)continue;
        r.rayScale=scale;
        const shift=transforms[r.slot*2+1]!;
        for(let k=r.start*3+1;k<r.end*3;k+=3)output[k]=input[k]!*scale+shift;
      }
      rayGeometry.setDrawRange(0,geometry.drawRange.count);
      proxy!.matrixWorld.copy(batch.matrixWorld);
      proxy!.raycast(raycaster,intersections);
      for(const hit of intersections){hit.object=batch;hits.push(hit);}
      intersections.length=0;
    };
    geometry.addEventListener("dispose",()=>{
      rayGeometry?.dispose();
      if(batch.customDepthMaterial&&--depthUsers===0){depth.dispose();distance.dispose();}
    });
  }
  return () => {
    for (const [i,wall] of walls.entries()) {
      const scale = wall.scale.y;
      transforms[i*2] = scale;
      transforms[i*2+1] = wall.position.y*(1-scale);
    }
    for (const update of updates) update();
  };
}
