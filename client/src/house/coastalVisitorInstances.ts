import * as T from "three";

type Batch = { mesh: T.InstancedMesh; sources: T.Mesh[] };
type VisitorInstances = { prepare(camera: T.Camera, enabled?: boolean): void; dispose(): void };

/** Instances are only opt-in for the explicit visitor geometry family. The
 * original Object3D pivots, visibility/phase controllers and materials stay. */
export function bindCoastalVisitorInstances(host: T.Group, geometryFamily: ReadonlySet<T.BufferGeometry>): VisitorInstances {
  const buckets = new Map<string, T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>[]>();
  host.traverse(object => {
    if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh || object instanceof T.SkinnedMesh ||
      !geometryFamily.has(object.geometry) || !(object.material instanceof T.MeshLambertMaterial) ||
      object.material.transparent || !object.material.depthWrite || object.material.depthTest === false ||
      object.material.vertexColors || object.material.side !== T.FrontSide ||
      object.material.alphaTest !== 0 || object.material.polygonOffset ||
      object.layers.mask !== 1 || object.castShadow || object.receiveShadow || object.renderOrder !== 0) return;
    const key = object.geometry.uuid + ":" + object.material.uuid;
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, bucket = []);
    bucket.push(object as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>);
  });
  const batches: Batch[] = [];
  for (const sources of buckets.values()) {
    if (sources.length < 2) continue;
    const example = sources[0]!;
    const mesh = new T.InstancedMesh(example.geometry, example.material, sources.length);
    mesh.name = "coastal_visitors_instanced";
    mesh.userData.skipVillaPicking = true;
    mesh.frustumCulled = false; // Each instance gets the ordinary Mesh sphere test below.
    mesh.count = 0;
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    host.add(mesh);
    batches.push({ mesh, sources });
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
      for (const { mesh, sources } of batches) {
        let count = 0, dirty = false;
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
          count++;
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
      for (const { mesh, sources } of batches) {
        if (enabledLast) for (const source of sources) source.layers.enable(0);
        mesh.removeFromParent();
        mesh.dispose(); // Don't dispose the sources' shared geometry or material.
      }
    },
  };
}
