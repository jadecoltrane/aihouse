import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyPhaseToMaterials, createMaterials, type Materials } from "./materials";
import { VILLA_COLORS } from "./villaConfig";
import { buildShell, type GroupMap } from "./shell";
import { buildRoof } from "./roof";
import { buildElevator } from "./elevator";
import { buildCourtyard } from "./courtyard";
import { buildExterior } from "./exterior";
import { buildFurniture1F } from "./furniture";
import { applyAzimuth, applyView } from "./views";
import type { DayPhase, FloorView } from "../houseConfig";

/**
 * 把无名中间 Group 里的 Mesh 上提到最近的受控组（attach 保世界变换），
 * 让跨子层级的同材质静件能合批。受控组（在 groups 字典里、有独立
 * 视角规则，如 roof_main_e/w、dormer 的父组）不动，避免合批后
 * 藏/压一侧时另一侧跟着消失。
 */
function hoistAnonymousGroups(group: THREE.Group, controlled: Set<string>) {
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Group)) continue;
    hoistAnonymousGroups(child, controlled);
    if (controlled.has(child.name)) continue;
    for (const m of [...child.children]) {
      if (m instanceof THREE.Mesh) group.attach(m);
    }
    if (child.children.length === 0) group.remove(child);
  }
}

/**
 * 顶点色合批上下文（P1-R4）：无贴图哑光不透明件共用顶点色材质，颜色
 * 烘进顶点色。墙面贴图（奶油底＋极淡圆点）底色即 wallCream，同样烘
 * 进顶点色——圆点对比极淡，肉眼几乎不可辨，换一次绘制是合算的。
 */
type VertexColorBatch = {
  single: THREE.MeshStandardMaterial;
  double: THREE.MeshStandardMaterial;
  wallMap: THREE.Texture | null;
  wallColor: THREE.Color;
};

/** 几何 → 非索引化＋应用矩阵＋（可选）逐顶点填色，供合批用。 */
function bakeGeometry(
  geo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  color: THREE.Color | null,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(matrix);
  const count = g.attributes.position!.count;
  if (!g.attributes.normal) {
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  }
  if (!g.attributes.uv) {
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (color) {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = color.r;
      arr[i * 3 + 1] = color.g;
      arr[i * 3 + 2] = color.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  }
  return g;
}

/**
 * 按“绘制桶”给材质分类：同一桶的几何可并成 1 次绘制。
 * - 透明玻璃：按材质实例分桶（外／内／电梯三层互不混，P1-14）；
 * - 有贴图（屋顶瓦／地板木纹）：按贴图分桶，原材质保留；
 * - 非标准材质（如天空球 MeshBasicMaterial）：按实例分桶；
 * - 金／暖光／水面等特殊件（金属／自发光／低粗糙度）：按实例分桶，
 *   质感与夜间发光不受影响；
 * - 其余哑光纯色件（含墙面贴图，颜色取贴图底色）：进顶点色桶，
 *   单面／双面（屋顶内衬）分开。
 */
/** 材质级强制关投影标记（P2-3：roofInner）：合批时该材质的 Mesh 一律按 castShadow=false
 * 分桶，且不进顶点色桶（保留原材质，polygonOffset/FrontSide 合批后仍有效）。 */
const noShadowMaterial = (mat: THREE.Material): boolean =>
  !!(mat as THREE.Material).userData?.noShadow;

function classifyMaterial(
  mat: THREE.Material,
  vc: VertexColorBatch,
): { key: string; material: THREE.Material; bakeColor: THREE.Color | null } {
  const std = mat as THREE.MeshStandardMaterial;
  if (mat.transparent) return { key: `tr:${mat.uuid}`, material: mat, bakeColor: null };
  if (noShadowMaterial(mat)) return { key: `own:${mat.uuid}`, material: mat, bakeColor: null };
  if (std.map && std.map !== vc.wallMap) return { key: `tex:${std.map.uuid}`, material: mat, bakeColor: null };
  if (mat.type !== "MeshStandardMaterial") return { key: `other:${mat.uuid}`, material: mat, bakeColor: null };
  const emissive = std.emissive ? std.emissive.getHex() : 0;
  if ((std.metalness ?? 0) > 0.05 || emissive !== 0 || (std.roughness ?? 1) < 0.5) {
    return { key: `spec:${mat.uuid}`, material: mat, bakeColor: null };
  }
  const double = std.side === THREE.DoubleSide;
  return {
    key: double ? "vc-d" : "vc-s",
    material: double ? vc.double : vc.single,
    bakeColor: std.map ? vc.wallColor : std.color,
  };
}

/**
 * 按材质合并静态几何（勘误 S3 / §E2）：每 Group 内同材质的 Mesh
 * 合并为 1 个；再按绘制桶合批（见第二步），实例化网格按实例矩阵
 * 展开后同样烘进顶点色桶。玻璃也按材质合并（已分外/内/电梯三
 * 实例），renderOrder 取组内最大值。
 */
function mergeGroupMeshes(group: THREE.Group, controlled: Set<string>, vc: VertexColorBatch) {
  hoistAnonymousGroups(group, controlled);
  for (const child of [...group.children]) {
    if (child instanceof THREE.Group) mergeGroupMeshes(child, controlled, vc);
  }
  // P0-3：第一步同材质合并按 (材质, castShadow) 分键——此前 meshes.some() 只要组内
  // 任一 Mesh 投影就把整组合并体翻回 castShadow=true，手动关掉的薄片/贴面全被污染。
  const byMat = new Map<string, { mat: THREE.Material; meshes: THREE.Mesh[] }>();
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    if (mats.length !== 1) continue;
    const mat = mats[0]!;
    // noShadow 材质（roofInner）与透明玻璃兜底：进桶前先强制关投影
    if (noShadowMaterial(mat) || mat.transparent) child.castShadow = false;
    const key = `${mat.uuid}:c${child.castShadow ? 1 : 0}`;
    const entry: { mat: THREE.Material; meshes: THREE.Mesh[] } = byMat.get(key) ?? { mat, meshes: [] };
    entry.meshes.push(child);
    byMat.set(key, entry);
  }
  for (const { mat, meshes } of byMat.values()) {
    if (meshes.length < 2) continue;
    const geos = meshes.map((mm) => {
      mm.updateMatrix();
      const g = mm.geometry.index ? mm.geometry.toNonIndexed() : mm.geometry.clone();
      g.applyMatrix4(mm.matrix);
      return g;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = meshes.some((mm) => mm.castShadow);
    mesh.receiveShadow = meshes.some((mm) => mm.receiveShadow);
    mesh.renderOrder = Math.max(...meshes.map((mm) => mm.renderOrder));
    group.add(mesh);
    for (const mm of meshes) {
      group.remove(mm);
      mm.geometry.dispose();
    }
    for (const g of geos) g.dispose();
  }
  // P1-R4 第二步（重写）：真正压 Draw call。旧做法把同组不透明件并成
  // 1 个多材质 Mesh，three.js 逐 group 发一次绘制，调用数一分不少
  // （自检 75，真实 144）。新做法按绘制桶合批：哑光纯色件（含墙面贴
  // 图，颜色取贴图底色 wallCream）全部烘进顶点色、共用 1 个顶点色材
  // 质，每组只剩 1 个单面＋至多 1 个双面顶点色 Mesh；屋顶瓦／地板木
  // 纹贴图、透明玻璃（外／内／电梯三层）、金／暖光／水面等特殊材质
  // 各留原材质单 Mesh；实例化网格（圆珠／栏杆／汀步／树）按实例矩阵
  // 展开后同样烘进顶点色桶，不再单独占调用。几何与构件数不变，
  // 只减绘制次数。
  type Bucket = {
    material: THREE.Material;
    geos: THREE.BufferGeometry[];
    meshes: THREE.Mesh[];
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
  };
  const buckets = new Map<string, Bucket>();
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
    const mat = child.material as THREE.Material;
    // P0-3：第二步绘制桶键纳入 castShadow 维度（vc-s-c1/vc-s-c0 等）——此前
    // b.castShadow ||= child.castShadow 把组内任一 true 传染给整桶，手动关掉的
    // 窗框/百叶/草坪/铺装等薄片小件合批后全被静默翻回 true。
    if (noShadowMaterial(mat) || mat.transparent) child.castShadow = false;
    const c = classifyMaterial(mat, vc);
    const key = `${c.key}:c${child.castShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { material: c.material, geos: [], meshes: [], castShadow: false, receiveShadow: false, renderOrder: 0 };
      buckets.set(key, b);
    }
    b.meshes.push(child);
    b.castShadow ||= child.castShadow;
    b.receiveShadow ||= child.receiveShadow;
    b.renderOrder = Math.max(b.renderOrder, child.renderOrder);
  }
  for (const b of buckets.values()) {
    // 桶里只有 1 个普通 Mesh：原样保留，不重复合并、不烘几何。
    // M-R8 例外：顶点色桶单 Mesh 也不跳过——两块 3F 膝墙各只有 1 个
    // Mesh，跳过会留原 wallTexture（带淡圆点、roughness 0.9），与
    // 其余墙的纯色顶点色（roughness 0.85）不一致；烘进顶点色桶后
    // 与其它墙统一，仍是 1 次绘制，DC 不变。
    const isVc = b.material === vc.single || b.material === vc.double;
    if (b.meshes.length === 1 && !(b.meshes[0] instanceof THREE.InstancedMesh) && !isVc) continue;
    for (const child of b.meshes) {
      const c = classifyMaterial(child.material as THREE.Material, vc);
      if (child instanceof THREE.InstancedMesh) {
        child.updateMatrix();
        const base = bakeGeometry(child.geometry, new THREE.Matrix4(), c.bakeColor);
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < child.count; i++) {
          child.getMatrixAt(i, m4);
          const g = base.clone();
          g.applyMatrix4(m4);
          g.applyMatrix4(child.matrix);
          b.geos.push(g);
        }
        base.dispose();
      } else {
        child.updateMatrix();
        b.geos.push(bakeGeometry(child.geometry, child.matrix, c.bakeColor));
      }
    }
    const merged = mergeGeometries(b.geos, false);
    if (!merged) {
      for (const g of b.geos) g.dispose();
      continue;
    }
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.renderOrder = b.renderOrder;
    group.add(mesh);
    for (const mm of b.meshes) {
      group.remove(mm);
      mm.geometry.dispose();
    }
    for (const g of b.geos) g.dispose();
  }
}

export type Villa = {
  group: THREE.Group;
  groups: GroupMap;
  setPhase: (phase: DayPhase) => void;
  dispose: () => void;
  setView: (view: FloorView) => void;
  /** 相机方位角联动（P1-13）：scene.tsx 帧循环传入当前 az，驱动 views.ts 动态规则。 */
  setAzimuth: (azimuthDeg: number) => void;
  /** 自检用：三角面与真实 Draw call（多材质 Mesh 按 geometry.groups 计）。 */
  stats: () => { triangles: number; drawCalls: number; meshes: number };
};

/**
 * 粉色别墅娃娃屋 3D 空房（阶段二）：墙/板/顶、茶室单坡玻璃顶、
 * 基座台阶、四面围栏、门窗真开口＋透明玻璃三类统一、鸟笼电梯井道、
 * 基座 +0.45H 整屋挂 houseRoot。不放家具、花盆、树。
 * 返回形与旧 buildDollhouse() 一致，新增 setView。
 */
export function buildVilla(opts?: {
  /** 渲染器最大各向异性（scene.tsx 传 renderer.capabilities.getMaxAnisotropy()），P0-6 */
  maxAniso?: number;
  /** 视角动画完成且楼层/屋顶隐藏集变化时调用（P0-4：补一次 shadowMap.needsUpdate） */
  onShadowRefresh?: () => void;
}): Villa {
  const mats: Materials = createMaterials(opts?.maxAniso);
  const root = new THREE.Group();
  root.name = "houseRoot";
  const groups: GroupMap = {};

  const merge = (part: GroupMap) => {
    for (const [name, g] of Object.entries(part)) {
      if (!(g instanceof THREE.Group)) continue;
      groups[name] = g;
      // P0-3：只把顶层无父节点的组挂到 root，保留 roof_main →
      // roof_main_e/w、roof_west_low → roof_west_low_n/s、
      // elevator_shaft → elevator_f1/2/3 父子层级；子组仍进 groups
      // 字典供 views.ts 精确控制。
      if (!g.parent) root.add(g);
    }
  };
  merge(buildShell(mats));
  merge(buildRoof(mats));
  merge(buildElevator(mats));
  merge(buildCourtyard(mats));
  merge(buildExterior(mats));
  merge(buildFurniture1F(mats)); // 阶段三家具 1F：单看 2F/3F/工作室时由 views.ts 藏起
  // P1-R4：顶点色合批材质（每 buildVilla 一份，随场景 dispose）。
  const vcBatch: VertexColorBatch = {
    single: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85 }),
    double: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    wallMap: mats.wall.map ?? null,
    wallColor: new THREE.Color(VILLA_COLORS.wallCream),
  };
  mergeGroupMeshes(root, new Set(Object.keys(groups)), vcBatch);

  // 透明排序：外玻璃 → 内玻璃 → 电梯玻璃。优先按 mesh 的
  // userData.glassLayer 分层（P1-14），未标注的再按材质实例兜底。
  // glassInner 已是独立实例，不再出现外玻璃被升到 11 的问题。
  // P0-3：全部透明玻璃强制关投影与受影（合批后玻璃绝不能是实心投影体）。
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const mat = o.material as THREE.Material;
      if (mat.transparent) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
      const layer = (o.userData as { glassLayer?: string }).glassLayer;
      const order = layer === "elevator" ? 12 : layer === "inner" ? 11 : layer === "outer" ? 10
        : mat === mats.glassElevator ? 12 : mat === mats.glassInner ? 11
        : mat === mats.glass || mat === mats.glassDark ? 10 : 0;
      if (order) o.renderOrder = Math.max(o.renderOrder, order);
    }
  });

  let cancelView: (() => void) | null = null;
  let currentView: FloorView = "daily";

  const setView = (view: FloorView) => {
    currentView = view;
    cancelView?.();
    cancelView = applyView(groups, view, (opacity) => {
      // P1-14：只调电梯玻璃透明度（日常 0.09 / living 0.08），全屋玻璃不动。
      mats.glassElevator.opacity = opacity;
    }, undefined, opts?.onShadowRefresh);
  };

  const setAzimuth = (azimuthDeg: number) => {
    applyAzimuth(groups, currentView, azimuthDeg);
  };

  const setPhase = (phase: DayPhase) => {
    applyPhaseToMaterials(mats, phase);
  };

  const stats = () => {
    let triangles = 0;
    let drawCalls = 0;
    let meshes = 0;
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) { // 不论 visible：预算按全部几何算
        meshes += 1;
        // P1-R4：真实绘制计数——多材质 Mesh 按 geometry.groups.length 计，
        // 单材质／实例化 Mesh 计 1；旧口径按 Mesh 数计，少报了 69 次调用。
        drawCalls += Array.isArray(o.material) ? o.geometry.groups.length : 1;
        const geo = o.geometry;
        const count = geo.index ? geo.index.count : geo.attributes.position.count;
        const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
        triangles += (count / 3) * inst;
      }
    });
    return { triangles: Math.round(triangles), drawCalls, meshes };
  };

  const dispose = () => {
    cancelView?.();
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const mm of ms) {
          if (mm !== mats.glass && mm !== mats.glassInner && mm !== mats.glassElevator) mm.dispose();
        }
      }
    });
    for (const t of mats.textures) t.dispose();
    // v15 屋顶修：按坡克隆的瓦片材质（贴图已随 textures 释放，材质本身单独释放）
    for (const mm of mats.roofClones) mm.dispose();
    for (const mm of Object.values(mats)) {
      if (mm instanceof THREE.Material) mm.dispose();
    }
    // M-R8：顶点色合批材质随场景释放（double 当前 0 Mesh 使用，不经
    // traverse 也要释放）。
    vcBatch.single.dispose();
    vcBatch.double.dispose();
  };

  setView(currentView);
  return { group: root, groups, setPhase, dispose, setView, setAzimuth, stats };
}
