import * as T from "three";

// Mobile main pass only. Reuse all vertex buffers, changing only the order-preserving
// list of indices. Picking, mounts, LOD switches and shadow casters use the originals.
function faceList(mesh: T.Mesh) {
  const src = mesh.geometry, pos = src.getAttribute("position");
  const indices = pos.count > 65535 ? new Uint32Array(src.index?.count ?? pos.count)
                                   : new Uint16Array(src.index?.count ?? pos.count);
  const draw = new T.BufferGeometry();
  draw.attributes = src.attributes;
  draw.boundingSphere = src.boundingSphere;
  const active = new T.BufferAttribute(indices, 1).setUsage(T.DynamicDrawUsage);
  draw.setIndex(active);
  const clip = new T.Matrix4(), previous = new T.Matrix4();
  const frustum = new T.Frustum();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();

  let version = -1, length = -1, cursor = 0, used = 0;
  return {
    mesh, src, draw,
    prepare(projection: T.Matrix4, deadline: number) {
      const n = Math.min(src.drawRange.count, src.index?.count ?? pos.count);
      if (!n || mesh.matrixWorld.determinant() <= 0 || src.drawRange.start || mesh.castShadow || mesh.geometry !== src) return;
      clip.multiplyMatrices(projection, mesh.matrixWorld);
      if (version !== (src.index?.version ?? 0) || length !== n || !clip.equals(previous)) {
        // Spread work across settled frames. Until ready, draw the exact original.
        if (performance.now() >= deadline) return;
        previous.copy(clip);
        length = n;
        version = src.index?.version ?? 0;
        frustum.setFromProjectionMatrix(clip);
        cursor = used = 0;
      }
      if (cursor < n) {
        const w = clip.elements, index = src.index?.array;
        face: for (; cursor < n; cursor += 3) {
          const i = cursor;
          if (i % 3072 === 0 && performance.now() >= deadline) return;
          const x = index ? index[i]! : i, y = index ? index[i+1]! : i+1, z = index ? index[i+2]! : i+2;
          a.fromBufferAttribute(pos,x); b.fromBufferAttribute(pos,y); c.fromBufferAttribute(pos,z);
          for (const plane of frustum.planes) {
            if (plane.distanceToPoint(a)<-.001 && plane.distanceToPoint(b)<-.001 &&
                plane.distanceToPoint(c)<-.001) continue face;
          }
          // In normalized screen coordinates allow for subpixel rounding of
          // all three corners. Do not divide points crossing the camera plane.
          if (w[3]!*a.x+w[7]!*a.y+w[11]!*a.z+w[15]! > .01 &&
              w[3]!*b.x+w[7]!*b.y+w[11]!*b.z+w[15]! > .01 &&
              w[3]!*c.x+w[7]!*c.y+w[11]!*c.z+w[15]! > .01) {
            a.applyMatrix4(clip); b.applyMatrix4(clip); c.applyMatrix4(clip);
            const abx=b.x-a.x, aby=b.y-a.y, acx=c.x-a.x, acy=c.y-a.y;
            const margin=.00004*(Math.abs(abx)+Math.abs(aby)+Math.abs(acx)+Math.abs(acy)+.00008);
            if (abx*acy-aby*acx < -margin) continue;
          }
          indices[used++]=x; indices[used++]=y; indices[used++]=z;
        }
        draw.setDrawRange(0,used);
        active.clearUpdateRanges();
        if (used) active.addUpdateRange(0,used);
        active.needsUpdate = true;
      }
      mesh.geometry = draw;
    },
  };
}

export function settledFaces(root: T.Object3D) {
  const lists = new Map<T.Mesh, ReturnType<typeof faceList>>();
  const projection = new T.Matrix4();
  return {
    prepare(camera: T.Camera) {
      if (!(camera instanceof T.PerspectiveCamera)) return;
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const deadline = performance.now()+3;
      root.traverseVisible(o => {
        if (!(o instanceof T.Mesh) || o instanceof T.SkinnedMesh || o instanceof T.InstancedMesh ||
            !o.layers.test(camera.layers) || o.castShadow || Array.isArray(o.material) ||
            o.material.side!==T.FrontSide || o.material.transparent || o.material.displacementMap ||
            o.geometry.attributes.position.count < 900 || o.geometry.morphAttributes.position ||
            !(o.parent instanceof T.SkinnedMesh || /^(furn_[123]f|courtyard|slab_[123]f|elevator_f[123]|roof_main)$/.test(o.parent?.name ?? ""))) return;
        let entry = lists.get(o);
        if (!entry) {
          if (performance.now() >= deadline) return;
          entry = faceList(o);
          lists.set(o, entry);
        }
        entry.prepare(projection,deadline);
      });
    },
    restore() {
      for (const {mesh,src,draw} of lists.values()) if (mesh.geometry === draw) mesh.geometry = src;
    },
    dispose() {
      for (const {mesh,src,draw} of lists.values()) {
        if (mesh.geometry === draw) mesh.geometry = src;
        draw.dispose();
      }
      lists.clear();
    },
  };
}
