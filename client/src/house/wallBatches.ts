import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { GroupMap } from "./shell";

/**
 * 外墙与高位装饰只做本层 Y 缩放和显隐。跨墙共用不透明材质，
 * 保留原 Group 作控制器。只在动画中改动发生变化的顶点区间，
 * 只在显隐变化时重排索引。透明件保持原排序和层级。
 */
export function batchWalls(root: THREE.Group, groups: GroupMap): () => void {
  type Part = {
    mesh: THREE.Mesh;
    wall: THREE.Group;
    parent: THREE.Group;
    geometry: THREE.BufferGeometry;
    start: number;
    scale: number;
    visible: boolean;
  };
  const buckets = new Map<string, Part[]>();
  for (const wall of Object.values(groups)) {
    if (!wall.name.startsWith("wall_")) continue;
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
        parts.push({ mesh, wall, parent, geometry, start: 0, scale: 1, visible: true });
        buckets.set(key, parts);
      }
    }
  }

  const updates: Array<() => void> = [];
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
    const batch = new THREE.Mesh(geometry, first.mesh.material);
    batch.name = "wall_batch";
    batch.castShadow = first.mesh.castShadow;
    batch.receiveShadow = first.mesh.receiveShadow;
    batch.renderOrder = first.mesh.renderOrder;
    // 全高包围球不一定覆盖压矮后的高位装饰，按索引显隐即可。
    batch.frustumCulled = false;
    batch.userData.wallRanges = parts.map(p => ({ start: p.start, name: p.parent.name }));
    root.add(batch);
    for (const p of parts) {
      p.parent.remove(p.mesh);
      p.mesh.geometry.dispose();
    }
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
    const y = new Float32Array(count), ny = new Float32Array(count);
    const indices = new THREE.BufferAttribute(count > 65535 ? new Uint32Array(count) : new Uint16Array(count), 1);
    geometry.setIndex(indices);
    for (let i = 0; i < count; i++) {
      indices.setX(i, i);
      y[i] = position.getY(i);
      ny[i] = normal.getY(i);
    }
    const ranges = parts.map(({wall, parent, start, scale, visible}, i) =>
      ({wall, parent, start, scale, visible, end: parts[i+1]?.start ?? count}));
    updates.push(() => {
      let reindex = false;
      for (const r of ranges) {
        const visible = r.wall.visible && r.parent.visible;
        if (visible !== r.visible) {
          r.visible = visible;
          reindex = true;
        }
        const scale = r.wall.scale.y;
        if (!visible || r.scale === scale) continue;
        r.scale = scale;
        const base = r.wall.position.y;
        for (let i = r.start; i < r.end; i++) {
          position.setY(i, base + (y[i]! - base) * scale);
          // 法线按逆转置缩放，标准材质的顶点着色器负责归一化。
          normal.setY(i, ny[i]! / scale);
        }
        position.needsUpdate = normal.needsUpdate = true;
      }
      if (!reindex) return;
      let used = 0;
      for (const r of ranges) {
        if (r.visible) for (let i = r.start; i < r.end; i++) indices.setX(used++, i);
      }
      geometry.setDrawRange(0, used);
      indices.needsUpdate = true;
      batch.visible = used > 0;
    });
  }
  return () => { for (const update of updates) update(); };
}
