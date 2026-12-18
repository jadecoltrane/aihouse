import * as T from "three";

type Source = T.Mesh<T.BufferGeometry, T.MeshLambertMaterial | T.MeshBasicMaterial>;
type Batch = { mesh: T.InstancedMesh; sources: Source[]; tinted: boolean };

function drawSignature(material:T.MeshLambertMaterial) {
  // Restrict consolidation to plain Lambert objects; never push a map,
  // custom shader, special stencil/blending, or visibility into a tint.
  if(material.constructor!==T.MeshLambertMaterial ||
    material.onBeforeCompile!==T.Material.prototype.onBeforeCompile ||
    material.customProgramCacheKey!==T.Material.prototype.customProgramCacheKey ||
    !material.visible || material.opacity!==1||material.blending!==T.NormalBlending||
    material.stencilWrite||material.alphaHash||material.alphaToCoverage||
    material.wireframe||material.flatShading||material.clippingPlanes?.length||
    !material.colorWrite||material.forceSinglePass||material.envMap||
    material.lightMap||material.aoMap||material.map||material.emissiveMap||
    material.alphaMap||material.emissive.r||material.emissive.g||material.emissive.b
  ) return null;
  const json=material.toJSON();
  // Three's material serialization omits its default settings on purpose.
  const raster=[material.side,material.depthFunc,material.shadowSide,material.fog,
    material.toneMapped,material.premultipliedAlpha,material.dithering,material.clipIntersection,material.clipShadows];
  const {metadata,uuid,name,color,userData,...rest}=json as typeof json&{color?:number};
  return JSON.stringify([raster,rest]);
}
type VisitorInstances = { prepare(camera: T.Camera, enabled?: boolean): void; dispose(): void };

/** Instances are only opt-in for the explicit visitor geometry family. The
 * original Object3D pivots, visibility/phase controllers and materials stay. */
export function bindCoastalVisitorInstances(
  host: T.Group, geometryFamily: ReadonlySet<T.BufferGeometry>,
  tintFamily?: ReadonlySet<T.BufferGeometry>,
): VisitorInstances {
  const buckets = new Map<string, {sources:Source[];tint:boolean}>();
  host.traverse(object => {
    if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh || object instanceof T.SkinnedMesh ||
      !geometryFamily.has(object.geometry) || !(object.material instanceof T.MeshLambertMaterial || object.material instanceof T.MeshBasicMaterial) ||
      object.material.transparent || !object.material.depthWrite || object.material.depthTest === false ||
      object.material.vertexColors || object.material.side === T.BackSide ||
      object.material.alphaTest !== 0 || object.material.polygonOffset ||
      object.layers.mask !== 1 || object.castShadow || object.receiveShadow || object.renderOrder !== 0) return;
    const signature = object.material instanceof T.MeshLambertMaterial && tintFamily?.has(object.geometry) ? drawSignature(object.material) : null;
    const key = object.geometry.uuid + ":" + (signature ?? object.material.uuid);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = {sources:[],tint:signature!==null});
    bucket.sources.push(object as Source);
  });
  const batches: Batch[] = [];
  for (const {sources,tint} of buckets.values()) {
    if (sources.length < 2) continue;
    const example = sources[0]!;
    const tinted = tint && sources.some(source=>source.material!==example.material);
    const material=tinted ? example.material.clone() : example.material;
    if(tinted)material.color.setRGB(1,1,1);
    const mesh = new T.InstancedMesh(example.geometry, material, sources.length);
    if(tinted){
      mesh.setColorAt(0,new T.Color(1,1,1)); // Allocate before the shader variant compiles.
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    }
    mesh.name = "coastal_visitors_instanced";
    mesh.userData.skipVillaPicking = true;
    mesh.frustumCulled = false; // Each instance gets the ordinary Mesh sphere test below.
    mesh.count = 0;
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    host.add(mesh);
    batches.push({ mesh, sources, tinted });
  }

  const view = new T.Matrix4(), worldToHost = new T.Matrix4(), local = new T.Matrix4();
  const frustum = new T.Frustum();
  let enabledLast = false;
  let disposed = false;
  return {
    prepare(camera, enabled = true) {
      if (disposed || !batches.length) return;
      if (enabled !== enabledLast) {
        enabledLast = enabled;
        for (const { sources } of batches) for (const source of sources) {
          if (enabled) source.layers.disable(0);
          else source.layers.enable(0);
        }
      }
      if (!enabled) {
        for (const { mesh } of batches) mesh.visible = false;
        return;
      }
      let hostVisible = true;
      for (let p: T.Object3D | null = host; p; p = p.parent) hostVisible &&= p.visible;
      if (!hostVisible) {
        for (const { mesh } of batches) mesh.visible = false;
        return;
      }

      // Caller invokes this after updating the scene and camera matrices and
      // before WebGLRenderer collects geometry. Copy the exact same matrices.
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth);
      worldToHost.copy(host.matrixWorld).invert();
      for (const { mesh, sources, tinted } of batches) {
        let count = 0, dirty = false, tintDirty = false;
        const colors=tinted ? mesh.instanceColor : null;
        for (const source of sources) {
          let visible = true;
          for (let p: T.Object3D | null = source; p && p !== host; p = p.parent) visible &&= p.visible;
          if (!visible || (source.frustumCulled && !frustum.intersectsObject(source))) continue;
          const e = local.multiplyMatrices(worldToHost, source.matrixWorld).elements;
          const dst = mesh.instanceMatrix.array, offset = count * 16;
          for (let i = 0; i < 16; i++) {
            const f = Math.fround(e[i]!);
            if (dst[offset + i] !== f) { dst[offset + i] = f; dirty = true; }
          }
          if(colors){
            // Built-in Lambert multiplies this linear tint by white instead
            // of using the individual material's linear diffuse uniform.
            const tint=source.material.color;
            const r=Math.fround(tint.r),g=Math.fround(tint.g),b=Math.fround(tint.b);
            if(colors.getX(count)!==r||colors.getY(count)!==g||colors.getZ(count)!==b){
              colors.setXYZ(count,r,g,b);tintDirty=true;
            }
          }
          count++;
        }
        if(tintDirty&&colors){
          colors.clearUpdateRanges();
          colors.addUpdateRange(0,count*3);
          colors.needsUpdate=true;
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (dirty) {
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.addUpdateRange(0, count * 16);
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const { mesh, sources, tinted } of batches) {
        if (enabledLast) for (const source of sources) source.layers.enable(0);
        mesh.removeFromParent();
        mesh.dispose(); // Don't dispose the sources' shared geometry or material.
        if(tinted)(mesh.material as T.Material).dispose();
      }
    },
  };
}
