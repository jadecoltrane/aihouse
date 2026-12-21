import { exteriorWhitePaintTag } from "./exteriorWhite";
import { assembleVillaContent, type FurniturePreview, type VillaAssembly } from "./villaAssembly";
import type { FloorCovering } from "./floorFinishes";
import type { WallCovering } from "./wallCovering";
import { RESIDENT_DOOR_LEAF } from "./residentDoors";
import { overviewIndices } from "./overviewIndices";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applyPhaseToMaterials, createMaterials, facadePaint, type Materials } from "./materials";

import { type GroupMap, type ShellOptions } from "./shell";
import { createViewController } from "./views";
import { batchWalls } from "./wallBatches";
import type { DayPhase, FloorView, RoomName } from "../houseConfig";
import { singlePhase, PHASES, dominantPhase, weighted, blendColor, type PhaseWeights } from "./continuousEnvironment";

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
    // 保留受控组、压矮隐藏装饰组（hideWhenCut）和随墙隐藏家具组（hideWithWall），
    // 让 views.ts 运行时能独立控制它们的 visible，同时其内部静态网格仍正常合批。
    if (controlled.has(child.name) || child.userData.hideWhenCut || child.userData.hideWithWall || child.userData.hideInOpenView) continue;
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
 * 压降：wall/trim/windowTrim 原先因自发光进 spec 桶（每组各 1 次绘制），
 * 现按自发光分两档烘进顶点色变体——warm（墙＋饰条，同色 f5efe6，
 * r0.8/e0.11 取两者中值，差别肉眼不可辨）、frame（窗框，r0.5/e0.1
 * 原值保留）。颜色仍由逐顶点色承载；金／暖光／水面等真特殊件不动。
 */
type VertexColorBatch = {
  mobile:boolean;
  single: THREE.MeshStandardMaterial;
  double: THREE.MeshStandardMaterial;
  warm: THREE.MeshStandardMaterial;
  frame: THREE.MeshStandardMaterial;
  /** 压降：金／铜／笔记本银等小金属件共用顶点色金属桶（metalness 0.35／roughness 0.33，颜色烘进顶点色），
   * 替代每种金属各占一个 spec 桶；强自发光灯罩/屏幕仍留 spec 桶。 */
  metal: THREE.MeshStandardMaterial;
  /** 压降：全屋瓦片共用材质（repeat(1,1) 贴图）；各坡 repeat 烘进几何 UV，
   * 扇贝 0.30×0.24 尺寸与朝向（含北坡 flipV 负 repeat）原样保留。 */
  roofShared: THREE.MeshStandardMaterial;
  wallMap: THREE.Texture | null;
  wallColor: THREE.Color;
  wallMat: THREE.Material;
  trimMat: THREE.Material;
  frameMat: THREE.Material;
};

/** 几何 → 非索引化＋应用矩阵＋（可选）逐顶点填色，供合批用。 */
function bakeGeometry(
  geo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  color: THREE.Color | null,
  uvRepeat: readonly [number, number] | null = null,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(matrix);
  // 压降：瓦片 repeat 烘进 UV（贴图 offset 恒 0、rotation 恒 0，只需乘 repeat），
  // 共用 repeat(1,1) 贴图后每坡扇贝尺寸/朝向与克隆材质时逐像素一致。
  if (uvRepeat && g.attributes.uv) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvRepeat[0], uv.getY(i) * uvRepeat[1]);
    }
  }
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
): {
  key: string; material: THREE.Material; bakeColor: THREE.Color | null;
  uvRepeat: readonly [number, number] | null;
} {
  const std = mat as THREE.MeshStandardMaterial;
  if (mat.transparent) return { key: `tr:${mat.uuid}`, material: mat, bakeColor: null, uvRepeat: null };
  if (noShadowMaterial(mat)||mat.userData.keepPhaseMaterial) return { key: `own:${mat.uuid}`, material: mat, bakeColor: null, uvRepeat: null };
  // One tile bucket; UV points already follow the slope in scene metres.
  if (mat.userData?.roofTile && std.map) {
    return {
      key: "tex-roof", material: vc.roofShared, bakeColor: null,
      uvRepeat: null,
    };
  }
  if (std.map && std.map !== vc.wallMap) return { key: `tex:${std.map.uuid}`, material: mat, bakeColor: null, uvRepeat: null };
  if (mat.type !== "MeshStandardMaterial") return { key: `other:${mat.uuid}`, material: mat, bakeColor: null, uvRepeat: null };
  // 压降：墙（wall，带墙贴图）与饰条（trim）同色 f5efe6、同系自发光，进 warm 桶；
  // 窗框（windowTrim）单走 frame 桶（粗糙／自发光原值保留）。颜色由逐顶点色承载。
  // 单 Mesh 桶不强制烘（isVc 只认 single/double），1 个件时留原材质、0 外观变化。
  // Preserve authored depth separation on decals and other opaque
  // surfaces. The wall has its own shared bucket with the same offset.
  if(mat.polygonOffset && mat!==vc.wallMat){
    return {key:`depth:${mat.uuid}`,material:mat,bakeColor:null,uvRepeat:null};
  }
  // On phones the small metal and lacquer accents share a satin finish.
  if(vc.mobile && !std.map && !std.transparent && std.side===THREE.FrontSide &&
    (!std.emissive.getHex())){
    return {key:"vc-s",material:vc.single,bakeColor:std.color,uvRepeat:null};
  }
  if (mat === vc.wallMat) {
    return { key: "vc-warm", material: vc.warm, bakeColor: std.map ? vc.wallColor : std.color, uvRepeat: null };
  }
  if (mat === vc.frameMat || mat === vc.trimMat) {
    return { key: "vc-frame", material: vc.frame, bakeColor: std.color, uvRepeat: null };
  }
  const emissive = std.emissive ? std.emissive.getHex() : 0;
  const emissiveIntensity = std.emissiveIntensity ?? 0;
  // 压降：金／铜／笔记本银等小金属（metalness 0.15~0.5、roughness 0.25~0.45、无贴图、
  // 无实际自发光——自发光色为黑或强度 ≤0.1）共用顶点色金属桶，颜色烘进顶点色；
  // 强自发光灯罩/屏幕仍留 spec 桶。注：金属件 emissiveIntensity 默认 1，但色为黑即无发光。
  if (!std.map && (std.metalness ?? 0) >= 0.15 && (std.metalness ?? 0) <= 0.5
    && (std.roughness ?? 1) >= 0.25 && (std.roughness ?? 1) <= 0.45
    && (emissive === 0 || emissiveIntensity <= 0.1)) {
    return { key: "vc-metal", material: vc.metal, bakeColor: std.color, uvRepeat: null };
  }
  // 压降：极微自发光（强度 ≤0.1，如家具布料 0.04–0.05 的暖调）肉眼几不可辨，
  // 不再单独占一个 spec 桶，进顶点色桶共用一次绘制；强自发光（灯罩/屏幕 0.55–0.65）
  // 仍留 spec 桶保发光。粗糙度阈值同步放宽到 <0.3：陶瓷 0.35/0.4 进顶点色桶，
  // 金属（metalness）与真低粗糙（<0.3）仍留 spec 桶保质感。
  if ((std.metalness ?? 0) > 0.05 || (emissive !== 0 && emissiveIntensity > 0.1) || (std.roughness ?? 1) < 0.3) {
    return { key: `spec:${mat.uuid}`, material: mat, bakeColor: null, uvRepeat: null };
  }
  const double = std.side === THREE.DoubleSide;
  return {
    key: double ? "vc-d" : "vc-s",
    material: double ? vc.double : vc.single,
    bakeColor: std.map ? vc.wallColor : std.color, uvRepeat: null,
  };
}

/**
 * 细长构件阴影策略（主人 2026-12-14 定，合批前统一执行）：
 * 几何本质是细杆/细条的件（两个较小维度都 ≤0.105、最长维度 ≥0.30，
 * 即立柱/斜撑/棂条/栏杆/窗框条这类）一律不投影——细柱子不再往粉墙
 * 和门廊地面泼杂乱暗灰影，只剩墙体与屋顶这些大面参与投影。墙/板/
 * 瓦都是「一维薄、两维大」，不会被误伤；树干直径 0.19 也不在内。
 * 全屋白色饰条（trim/windowTrim：立柱/拱门/窗框）一律关受影
 * （主人 2026-12-14 定）：二楼玻璃房立柱、正门门廊柱与一楼花房
 * 统一，不再背光发灰、上下断层。合批后 vc-frame 桶只含白饰条，
 * 全桶 receiveShadow=false，不会被同桶大件传染回来。
 */
function applySlimShadowPolicy(root: THREE.Group, mats: Materials) {
  const size = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = o.material as THREE.Material;
    if (mat === mats.trim || mat === mats.windowTrim) {
      // Cream frames and columns receive soft architectural shadows, but
      // never cast thin dark stripes of their own.
      o.castShadow = false;
      o.receiveShadow = true;
      return;
    }
    if (mat === mats.roofInner || mat === mats.ceilingTrim) { o.castShadow=false; o.receiveShadow=false; return; }
    if (o instanceof THREE.InstancedMesh) return;
    const geo = o.geometry;
    if (!geo) return;
    if (!geo.boundingBox) geo.computeBoundingBox();
    geo.boundingBox!.getSize(size);
    size.x *= Math.abs(o.scale.x);
    size.y *= Math.abs(o.scale.y);
    size.z *= Math.abs(o.scale.z);
    const sorted = [size.x, size.y, size.z].sort((a, b) => a - b);
    if (!(sorted[1]! <= 0.105 && sorted[2]! >= 0.30)) return;
    o.castShadow = false;
  });
}

/**
 * 按材质合并静态几何（勘误 S3 / §E2）：每 Group 内同材质的 Mesh
 * 合并为 1 个；再按绘制桶合批（见第二步），实例化网格按实例矩阵
 * 展开后同样烘进顶点色桶。玻璃也按材质合并（已分外/内/电梯三
 * 实例），renderOrder 取组内最大值。
 */
function carryEntryFaces(target: THREE.Mesh, sources: THREE.Mesh[]) {
  // Both merge passes concatenate non-indexed triangles in source order.
  // Keep CPU-only spans so the garden and porch can share draw calls.
  if (!sources.some(m => m.userData.villaEntry || m.userData.entryFaces)) return;
  const spans: [number, number][] = [];
  let start = 0;
  for (const m of sources) {
    const count = (m.geometry.index?.count ?? m.geometry.getAttribute("position").count)
      * (m instanceof THREE.InstancedMesh ? m.count : 1) / 3;
    if (m.userData.villaEntry) spans.push([start, start + count]);
    else if (m.userData.entryFaces) {
      for (const [lo, hi] of m.userData.entryFaces) spans.push([start + lo, start + hi]);
    }
    start += count;
  }
  target.userData.entryFaces = spans;
}

function mergeGroupMeshes(group: THREE.Group, controlled: Set<string>, vc: VertexColorBatch) {
  hoistAnonymousGroups(group, controlled);
  for (const child of [...group.children]) {
    if (child instanceof THREE.Group) mergeGroupMeshes(child, controlled, vc);
  }
  // P0-3：第一步同材质合并按 (材质, castShadow) 分键——此前 meshes.some() 只要组内
  // 任一 Mesh 投影就把整组合并体翻回 castShadow=true，手动关掉的薄片/贴面全被污染。
  const byMat = new Map<string, { mat: THREE.Material; meshes: THREE.Mesh[] }>();
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || child.userData.mountSupport || child.userData.keepUnbatched) continue;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    if (mats.length !== 1) continue;
    const mat = mats[0]!;
    // noShadow 材质（roofInner）与透明玻璃兜底：进桶前先强制关投影
    if (noShadowMaterial(mat) || mat.transparent) child.castShadow = false;
    if(mat===vc.trimMat||mat===vc.frameMat){child.castShadow=false;child.receiveShadow=true;}
    // Keep the shadow pass for the silhouette, portico and courtyard.
    if(vc.mobile && /^(furn_|slab_|part_|study_|exterior_tray)/.test(group.name))child.castShadow=false;
    // 白色饰条（trim/windowTrim）合批键带受影维度：关受影的白柱细件
    // 单独成键，不被同材质受影大件在合并时传染回 receiveShadow=true。
    // 只在有关受影白柱的组启用（西棚/花房所在的 courtyard、二楼弧圈
    // 所在的 slab_2f），其余组维持旧键、不增绘制。
    const whiteTrim = mat === vc.trimMat || mat === vc.frameMat;
    const key = `${mat.uuid}${mat.transparent?`:o${child.renderOrder}`:""}:c${child.castShadow ? 1 : 0}` + (whiteTrim ? `:r${child.receiveShadow ? 1 : 0}` : "");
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
    carryEntryFaces(mesh, meshes);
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
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material) || child.userData.keepUnbatched) continue;
    const mat = child.material as THREE.Material;
    // P0-3：第二步绘制桶键纳入 castShadow 维度（vc-s-c1/vc-s-c0 等）——此前
    // b.castShadow ||= child.castShadow 把组内任一 true 传染给整桶，手动关掉的
    // 窗框/百叶/草坪/铺装等薄片小件合批后全被静默翻回 true。
    if (noShadowMaterial(mat) || mat.transparent) child.castShadow = false;
    const c = classifyMaterial(mat, vc);
    if(c.key==="vc-frame"){child.castShadow=false;child.receiveShadow=true;}
    // vc-frame（白饰条）桶同样带受影维度，与第一步合并键一致（同组限定）。
    const key = `${c.key}${mat.transparent?`:o${child.renderOrder}`:""}:c${child.castShadow ? 1 : 0}` + (c.key === "vc-frame" ? `:r${child.receiveShadow ? 1 : 0}` : "");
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
  // 压降：顶点色桶小量合并。同一组内同一顶点色桶（vc-s/vc-d/vc-warm/vc-frame）
  // 按 castShadow 分出的两桶，若较小一桶三角面 < 100，则并入较大一桶（取较大一桶的
  // castShadow）。小件投影可忽略，100 面以下肉眼不可辨；大 split（如庭院 5056 面）
  // 不受影响，仍分桶（P0-3 防污染：薄片小件不被静默翻回投影）。
  // 压降：不只顶点色桶，spec/tex 等所有桶都按此规则并小桶（透明桶本就全是 c0，无影响）。
  {
    const trisOf = (meshes: THREE.Mesh[]) => meshes.reduce((sum, m) => {
      const geo = m.geometry;
      const count = geo.index ? geo.index.count : geo.attributes.position!.count;
      const inst = m instanceof THREE.InstancedMesh ? m.count : 1;
      return sum + (count / 3) * inst;
    }, 0);
    // 配对键：去掉 :c 位、保留可选的 :r 位（vc-frame 白饰条桶），
    // 同一受影档内才做小桶合并，受影不同的两桶永不互并。
    const bases = new Set<string>();
    for (const key of buckets.keys()) {
      const m = /^(.*):c[01]((?::r[01])?)$/.exec(key);
      if (m) bases.add(m[1]! + m[2]!);
    }
    for (const base of bases) {
      const rSuffix = base.match(/:r[01]$/)?.[0] ?? "";
      const stem = rSuffix ? base.slice(0, -rSuffix.length) : base;
      const c0 = buckets.get(`${stem}:c0${rSuffix}`);
      const c1 = buckets.get(`${stem}:c1${rSuffix}`);
      if (!c0 || !c1) continue;
      const t0 = trisOf(c0.meshes);
      const t1 = trisOf(c1.meshes);
      const [small, big, smallKey] = t0 <= t1
        ? [c0, c1, `${stem}:c0${rSuffix}`] as const
        : [c1, c0, `${stem}:c1${rSuffix}`] as const;
      if (Math.min(t0, t1) >= 100) continue;
      // Never move an explicitly non-casting trim/decal into a shadow
      // caster bucket. Only the reverse direction is safe for anti-acne.
      if(t0<=t1)continue;
      big.meshes.push(...small.meshes);
      big.receiveShadow ||= small.receiveShadow;
      big.renderOrder = Math.max(big.renderOrder, small.renderOrder);
      // castShadow 保持大桶的（小桶件随大桶走，<100 面投影可忽略）
      buckets.delete(smallKey);
    }
  }
  for (const b of buckets.values()) {
    // 桶里只有 1 个普通 Mesh：原样保留，不重复合并、不烘几何。
    // M-R8 例外：顶点色桶单 Mesh 也不跳过——两块 3F 膝墙各只有 1 个
    // Mesh，跳过会留原 wallTexture（带淡圆点、roughness 0.9），与
    // 其余墙的纯色顶点色（roughness 0.85）不一致；烘进顶点色桶后
    // 与其它墙统一，仍是 1 次绘制，DC 不变。
    const isVc = b.material === vc.single || b.material === vc.double || b.material === vc.warm;
    const mounted = b.meshes.some((mesh) => !!mesh.userData.mountSupport);
    if (b.meshes.length === 1 && !(b.meshes[0] instanceof THREE.InstancedMesh) && !isVc && !mounted) continue;
    const ranges: MountRange[] = [];
    let offset = 0;
    for (const child of b.meshes) {
      const first = b.geos.length;
      const c = classifyMaterial(child.material as THREE.Material, vc);
      if (child instanceof THREE.InstancedMesh) {
        child.updateMatrix();
        const base = bakeGeometry(child.geometry, new THREE.Matrix4(), c.bakeColor, c.uvRepeat);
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
        b.geos.push(bakeGeometry(child.geometry, child.matrix, c.bakeColor, c.uvRepeat));
      }
      if (mounted) {
        let count = 0;
        for (let i = first; i < b.geos.length; i++) count += b.geos[i]!.attributes.position!.count;
        const support = child.userData.mountSupport as string | undefined;
        const previous = ranges[ranges.length - 1];
        if (previous && previous.support === support) previous.count += count;
        else ranges.push({ start: offset, count, support });
        offset += count;
      }
    }
    const merged = mergeGeometries(b.geos, false);
    if (!merged) {
      for (const g of b.geos) g.dispose();
      continue;
    }
    const mesh = new THREE.Mesh(merged, b.material);
    carryEntryFaces(mesh, b.meshes);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.renderOrder = b.renderOrder;
    if (mounted) {
      if(b.meshes.length===1)mesh.name=b.meshes[0]!.name;
      const indices = new (offset > 65535 ? Uint32Array : Uint16Array)(offset);
      for (let i = 0; i < offset; i++) indices[i] = i;
      merged.setIndex(new THREE.BufferAttribute(indices, 1).setUsage(THREE.DynamicDrawUsage));
      mesh.userData.mountRanges = ranges;
    }
    group.add(mesh);
    for (const mm of b.meshes) {
      group.remove(mm);
      mm.geometry.dispose();
    }
    for (const g of b.geos) g.dispose();
  }
}

type MountRange = { start: number; count: number; support?: string; distant?:Uint32Array };

function createMountSync(root: THREE.Group, groups: GroupMap, mobile:boolean) {
  const batches: { mesh: THREE.Mesh; ranges: MountRange[]; state: string }[] = [];
  root.traverse((o) => {
    if(!(o instanceof THREE.Mesh))return;
    const geo=o.geometry;
    if(mobile && (o.parent?.name==="courtyard"||o.parent?.name.startsWith("furn_")) &&
       geo.attributes.color && geo.attributes.position.count>6000 && (!geo.index||o.userData.mountRanges)){
      const count=geo.attributes.position.count;
      if(!geo.index){
        geo.setIndex(new THREE.BufferAttribute(new Uint32Array(count),1).setUsage(THREE.DynamicDrawUsage));
        o.userData.mountRanges=[{start:0,count}];
      }
      for(const range of o.userData.mountRanges as MountRange[]){
        range.distant=overviewIndices(geo,range.start,range.count);
      }
    }
    if (o.userData.mountRanges) {
      batches.push({ mesh: o, ranges: o.userData.mountRanges as MountRange[], state: "" });
    }
  });
  const floors=[groups.furn_1f,groups.furn_2f,groups.furn_3f];
  return (near=false) => {
    // Both storeys can be visible during a cut. Restore full detail only
    // once the outgoing floor is actually hidden, including rapid reversals.
    const overview=mobile && !near && floors.filter(floor=>floor?.visible).length>1;
    for (const batch of batches) {
      const visible = batch.ranges.map(({ support }) => {
        if (!support) return true;
        const g = groups[support];
        // sink 下沉淡出的支撑墙（左墙页）挂件随之藏，不悬空。
        return !!g && g.visible && g.scale.y >= 0.85 && (g.userData.sinkAmount ?? 0) < 0.15;
      });
      const state = (overview ? "far:" : "full:")+visible.map((flag) => flag ? "1" : "0").join("");
      if (batch.state === state) continue;
      batch.state = state;
      const geo = batch.mesh.geometry, index = geo.index!;
      let offset = 0;
      for (const [i, { start, count,distant }] of batch.ranges.entries()) {
        if (!visible[i]) continue;
        if(overview&&distant){
          index.array.set(distant,offset);offset+=distant.length;
        }else for (let k = 0; k < count; k++) index.setX(offset++, start + k);
      }
      index.needsUpdate = true;
      geo.setDrawRange(0, offset);
      batch.mesh.visible = offset > 0;
    }
  };
}

export type Villa = {
  group: THREE.Group;
  groups: GroupMap;
  setPhase: (phase: DayPhase) => void;
  setPhaseMix: (weights: PhaseWeights, awake?:number) => void;
  dispose: () => void;
  /** Install the selected room-light rig once and return its phase driver. */
  bindRoomLighting: () => (phase:DayPhase|PhaseWeights,awake?:number)=>void;
  setView: (view: FloorView, room?: RoomName | null) => void;
  /** 相机方位角联动（P1-13）：scene.tsx 帧循环传入当前 az，驱动 views.ts 动态规则。 */
  setAzimuth: (azimuthDeg: number) => void;
  setNearDetail: (near:boolean)=>void;
  advanceView: (timeMs:number) => boolean;
  /** 全屋三角面与主渲染绘制次数估算，含双面透明材质附加绘制，不含阴影和剔除。 */
  stats: () => { triangles: number; drawCalls: number; meshes: number };
};

/**
 * Draw call 压降（跨组合批）：把显隐完全一致的组合并成一组，合批时同材质桶共用。
 * 只合并不参与动态压矮、且在全部 9 视角下显隐相同的组：
 * - 屋顶三组 roof_main / roof_west_low / roof_orangerie（daily/show 露面，其余 hide；
 *   studio 原先只藏子坡 roof_main_e/w，现整组藏）＋子坡 roof_main_e/w、
 *   roof_west_low_n/s（studio 里两坡同藏，无独立规则）→ 并入 roof_main；
 * - 室外三组 wall_1f_sunroom / courtyard / plinth_base（只在 f2/f3/studio 藏，
 *   从不压矮）→ 并入 courtyard；furn_courtyard 与 courtyard 九视角显隐
 *   完全一致（同为 f2/f3/studio 藏、其余全显），一并并入 courtyard。
 * 用 attach 上提 Mesh 保世界变换；并入后源组从 groups 字典与父节点移除，
 * views.ts 对应规则同步收敛。外观、位置、颜色、动线一律不动。
 */
function mergeGroupsInto(
  groups: GroupMap,
  targetName: string,
  sourceNames: string[],
): void {
  const target = groups[targetName];
  if (!target) return;
  const sources: THREE.Group[] = [];
  for (const name of sourceNames) {
    const g = groups[name];
    if (g) {
      sources.push(g);
      delete groups[name];
    }
  }
  const meshes: THREE.Object3D[] = [];
  const collect = (o: THREE.Object3D) => {
    if (o instanceof THREE.Mesh || o.userData.hideInOpenView) meshes.push(o);
    else for (const c of [...o.children]) collect(c);
  };
  for (const g of sources) collect(g);
  for (const m of meshes) target.attach(m);
  for (const g of sources) g.parent?.remove(g);
}

/**
 * 粉色别墅娃娃屋（阶段三）：墙/板/顶、茶室单坡瓦顶、
 * 基座台阶、四面围栏、门窗真开口＋透明玻璃三类统一、鸟笼电梯井道、
 * 基座 +0.45H 整屋挂 houseRoot。包含家具与庭院绿化。
 * 返回形与旧 buildDollhouse() 一致，新增 setView。
 */
export function buildVilla(opts?: {
  /** 渲染器最大各向异性（scene.tsx 传 renderer.capabilities.getMaxAnisotropy()），P0-6 */
  maxAniso?: number;
  /** Keep translucent architecture on a one-pass, unlit shader on touch devices. */
  lowCostGlass?: boolean;
  mobile?: boolean;
  /** Review the real shell alone, without furniture, garden, sky, or character models. */
  architecturePreview?: boolean;
  /** Disable the extracted window and lighting decor without changing the furniture layers. */
  architectureDecor?: boolean;
  /** Override just the migrated facade mouldings or the interior surface finish. */
  facadeTrim?: boolean;
  windowTrim?: boolean;
  balconyDecor?: boolean;
  wallCovering?: WallCovering;
  floorCovering?: FloorCovering;
  /** Builders for alternate architecture, furnishings, landscape, lights and world. */
  assembly?: VillaAssembly;
  /** Optional kit for the current shell; runs before rendering batches are built. */
  onArchitectureMount?: ShellOptions["onMount"];
  /** 仅供离线对照；不传时默认使用已确认的全屋家具。 */
  furniturePreview?: FurniturePreview;
  /** 视角动画完成且楼层/屋顶隐藏集变化时调用（P0-4：补一次 shadowMap.needsUpdate） */
  onShadowRefresh?: () => void;
  /** Let Scene3D drive cutaway from the same animation frame as OrbitControls. */
  manualViewAnimation?: boolean;
  /** Read-only authoring snapshot for offline tooling, before optimization and cutaways. */
  onSpatialSnapshot?: (root:THREE.Group,groups:Readonly<GroupMap>,
    slots:import("./spatialSlots").SpatialSlots)=>void;
}): Villa {
  const furniture = opts?.furniturePreview ?? (opts?.architecturePreview ? {} : { fullCollection: true });
  const architectureOnly = !!opts?.architecturePreview;
  const mats: Materials = createMaterials(opts?.maxAniso, true, opts?.lowCostGlass,
    opts?.wallCovering ?? (architectureOnly ? "plain" : "villa"));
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
      // 字典供 views.ts 精确控制。压降：挂载后 mergeGroupsInto 再把
      // 屋顶子坡并入 roof_main（见下），电梯井段不动。
      if (!g.parent) root.add(g);
    }
  };
  const assembled=assembleVillaContent(mats,{
    mountedDecor:!architectureOnly && opts?.architectureDecor!==false,
    facadeTrim:opts?.facadeTrim ?? !architectureOnly,
    windowTrim:opts?.windowTrim ?? !architectureOnly,
    balconyDecor:opts?.balconyDecor ?? !architectureOnly,
    floorCovering:opts?.floorCovering ?? (architectureOnly ? "plain" : "villa"),
    onMount:opts?.onArchitectureMount,
  },furniture,architectureOnly,opts?.assembly,groups,merge);
  root.updateMatrixWorld(true);
  opts?.onSpatialSnapshot?.(root,groups,assembled.spatialSlots);
  const indoorLampFinish=assembled.lighting?.prepare?.(root,mats);
  let roomLighting:ReturnType<Villa["bindRoomLighting"]>|undefined;
  const bindRoomLighting:Villa["bindRoomLighting"]=()=>roomLighting??=
    assembled.lighting?.bind?.(root) ?? (()=>{});
  for (const name of [
    "slab_2f_pendants", "slab_3f_pendant", "west_roof_pendant",
    "tea_pendant", "studio_wall_frame", "bedroom_wall_frame",
  ]) {
    const mount = root.getObjectByName(name);
    if (!(mount?.parent instanceof THREE.Group)) continue;
    const floor = mount.parent;
    const support = mount.userData.hideWithWall as string;
    const parts: THREE.Mesh[] = [];
    mount.traverse((o) => { if (o instanceof THREE.Mesh) parts.push(o); });
    for (const part of parts) {
      part.userData.mountSupport = support;
      floor.attach(part);
    }
    floor.remove(mount);
  }
  root.updateMatrixWorld(true);
  // roof_main_e 不并入：进中景左侧屋顶要随左墙页单独下沉淡出（2026-12-21），
  // 保留为受控组，代价是东坡自成合批、绘制多几次。
  mergeGroupsInto(groups, "roof_main", [
    "roof_west_low", "roof_orangerie", "roof_main_w",
    "roof_west_low_n", "roof_west_low_s",
  ]);
  for (const name of ["wall_1f_sunroom", "plinth_base"]) {
    groups[name]?.traverse(o => { if (o instanceof THREE.Mesh) o.userData.villaEntry = true; });
  }
  mergeGroupsInto(groups, "courtyard", ["wall_1f_sunroom", "plinth_base", "furn_courtyard"]);
  // P1-R4：顶点色合批材质（每 buildVilla 一份，随场景 dispose）。
  const vcBatch: VertexColorBatch = {
    mobile:!!opts?.mobile,
    single: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: opts?.mobile ? .64 : .85 }),
    double: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    // 压降：warm（墙＋饰条，r0.8/e#f5efe6@0.11）、frame（窗框，r0.5/e#fffdf8@0.1）
    warm: new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.82,
      emissive: facadePaint(mats.sunlitLook), emissiveIntensity: 0.08,
      polygonOffset:mats.wall.polygonOffset,
      polygonOffsetFactor:mats.wall.polygonOffsetFactor,
      polygonOffsetUnits:mats.wall.polygonOffsetUnits,
    }),
    frame: new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.82,
      emissive: mats.windowTrim.emissive.getHex(), emissiveIntensity: 0.08, userData: exteriorWhitePaintTag,
    }),
    // 压降：金属桶（柔和缎面珍珠玫瑰银质感，metalness 0.16／roughness 0.30＋微暖珠光，
    // 在无环境贴图场景下始终通透明亮，告别发黑发土）。
    metal: new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.30, metalness: 0.16,
      emissive: 0xf4edf5, emissiveIntensity: 0.07,
    }),
    // All opaque roof pitches already carry a common metre-based UV projection.
    roofShared: mats.roof,
    wallMap: mats.wall.map ?? null,
    wallColor: new THREE.Color(facadePaint(mats.sunlitLook)),
    wallMat: mats.wall,
    trimMat: mats.trim,
    frameMat: mats.windowTrim,
  };
  // Preserve the authored chair pivots and movable lift car; pieces remain batched per group.
  root.updateMatrixWorld(true);
  applySlimShadowPolicy(root, mats);
  mergeGroupMeshes(root, new Set([...Object.keys(groups), "salon_chair_gemini", "salon_chair_grok", "paris_lift_car", RESIDENT_DOOR_LEAF]), vcBatch);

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
      } else if(mat===mats.trim || mat===mats.windowTrim || mat===vcBatch.frame){
        o.castShadow=false;
        o.receiveShadow=true;
      }
      const layer = (o.userData as { glassLayer?: string }).glassLayer;
      const order = layer === "elevator" ? 12 : layer === "inner" ? 11 : layer === "outer" ? 10
        : mat === mats.glassElevator ? 12 : mat === mats.glassInner ? 11
        : mat === mats.glass || mat === mats.glassDark ? 10 : 0;
      if (order) o.renderOrder = Math.max(o.renderOrder, order);
    }
  });

  const syncWalls = batchWalls(root, groups,opts?.mobile);
  const syncMounts = createMountSync(root, groups,!!opts?.mobile);
  const gardenLights = assembled.hasLandscape && furniture.fullCollection ?
    assembled.lighting?.garden?.(root,groups,mats.entryHalo.map!) : undefined;
  let nearDetail=false;
  const setNearDetail=(near:boolean)=>{if(near===nearDetail)return;nearDetail=near;syncMounts(nearDetail);};
  const syncVisibility = () => { syncWalls(); syncMounts(nearDetail); gardenLights?.sync(); };
  const { setView, setAzimuth, advance:advanceView, cancel } = (opts?.assembly?.viewController ?? createViewController)(groups, syncVisibility, (opacity) => {
    mats.glassElevator.opacity = opacity;
  }, opts?.onShadowRefresh, opts?.manualViewAnimation);

  const coastalWater = groups.exterior_neighborhood?.getObjectByName("malibu_sea_and_pool_batch");
  const coastalWaterMaterial = coastalWater instanceof THREE.Mesh &&
    coastalWater.material instanceof THREE.MeshBasicMaterial ? coastalWater.material : undefined;
  const coastalNightAccents = groups.exterior_neighborhood?.getObjectByName("malibu_night_accents");
  const setSeaPhase = groups.exterior_neighborhood?.userData.setSeaPhase as ((p:DayPhase)=>void) | undefined;
  const setRidgePhase = groups.exterior_neighborhood?.userData.setRidgePhase as ((p:DayPhase|PhaseWeights,awake?:number)=>void) | undefined;
  const setSeaMix=groups.exterior_neighborhood?.userData.setSeaMix as ((w:PhaseWeights,awake?:number)=>void)|undefined;
  const atticScreenLights=assembled.extraMaterials.flatMap(m=>{
    const light=m.userData.atticScreenLight as {night:{value:number};awake:{value:number}}|undefined;
    return light?[light]:[];
  });
  const setScreenMix=(w:PhaseWeights,awake=1)=>{
    for(const light of atticScreenLights){light.night.value=w[3]+w[2]*.55;light.awake.value=awake;}
  };
  const setPhase = (phase: DayPhase) => {
    setScreenMix(singlePhase(phase));
    const isBright = phase === "day" || phase === "morning";
    if(coastalNightAccents)coastalNightAccents.visible=!isBright;
    setRidgePhase?.(phase);
    gardenLights?.setPhase(phase);
    // Baked foam and pool glints share one daylight batch; dim it with the
    // sky rather than leaving a luminous blue ocean at night.
    if(coastalWaterMaterial){
      if(phase==="night")coastalWaterMaterial.color.setHex(0x547599);
      else coastalWaterMaterial.color.setScalar(phase === "day" ? 1 : phase === "morning" ? .94 : .64);
    }
    setSeaPhase?.(phase);
    applyPhaseToMaterials(mats, phase);
    indoorLampFinish?.setMix(singlePhase(phase));
    vcBatch.warm.emissive.copy(mats.wall.emissive);
    vcBatch.warm.emissiveIntensity = mats.wall.emissiveIntensity;
    vcBatch.frame.emissive.copy(mats.windowTrim.emissive);
    vcBatch.frame.emissiveIntensity = mats.windowTrim.emissiveIntensity;
    vcBatch.metal.emissiveIntensity = phase === "night" ? 0.018 : 0.07;
    if(opts?.mobile)syncWalls();
  };

  // Snapshot authored endpoints once, then interpolate only properties that
  // actually vary. Preserve geometry, glass opacity controls, and batching.
  let phaseTracks:((w:PhaseWeights)=>void)[]|undefined;
  let discretePhase:DayPhase|undefined;
  const bedtimeTracks:((w:PhaseWeights,awake:number)=>void)[]=[];
  let lastMix:PhaseWeights|undefined,lastAwake=-1;
  const setPhaseMix=(w:PhaseWeights,awake=1)=>{
    // Weather-only environment updates re-enter here with identical phase
    // weights; re-running every visibility/material track then fights the
    // weather/view controllers and flickers. Only a real mix change applies.
    if(phaseTracks&&lastMix&&Math.abs(awake-lastAwake)<1e-7&&w.every((v,i)=>Math.abs(v-lastMix![i]!)<1e-7))return;
    lastMix=[...w] as PhaseWeights;lastAwake=awake;
    const phase=dominantPhase(w);
    if(!phaseTracks){
      const all=new Set<THREE.Material>();
      for(const m of Object.values(mats))if(m instanceof THREE.Material)all.add(m);
      for(const m of Object.values(vcBatch))if(m instanceof THREE.Material)all.add(m);
      const objects:THREE.Object3D[]=[];
      const indoorEmitters=new Set<THREE.Material>();
      const gardenEmitters=new Set<THREE.Material>();
      root.traverse(o=>{
        objects.push(o);
        if(o instanceof THREE.Mesh||o instanceof THREE.Sprite||o instanceof THREE.Points){
          for(const m of Array.isArray(o.material)?o.material:[o.material]){
            all.add(m);
            let inside=false,garden=false;
            for(let p:THREE.Object3D|null=o;p;p=p.parent){
              if(/^(furn_[123]f|slab_[123]f|roof_main|roof_west_low|courtyard|elevator_f[123]|paris_lift_car|part_.*)$/.test(p.name))inside=true;
              if(p.name==="night_garden_and_conservatory"||p.name==="night_glow_sprites")garden=true;
            }
            if(inside&&m instanceof THREE.MeshStandardMaterial&&m.emissive.getHex()!==0&&m.emissiveIntensity>.20)indoorEmitters.add(m);
            if(garden)gardenEmitters.add(m);
          }
        }
      });
      const materials=[...all];
      const snapshots=PHASES.map(p=>{
        setPhase(p);
        return {
          mats:materials.map(m=>{
            const v=m as THREE.MeshStandardMaterial;
            return {color:v.color?.clone(),emissive:v.emissive?.clone(),
              intensity:v.emissiveIntensity,opacity:m.opacity,visible:m.visible};
          }),
          visible:objects.map(o=>o.visible),
        };
      });
      phaseTracks=[];
      const offMaterials=new Set<THREE.Material>([mats.lampWarm,mats.terraceLampSoft,mats.lampGroundSoft,mats.entryLamp,mats.entryStrip,mats.lampElevatorCrown,mats.wallInner,mats.curtainCream,mats.curtainPink,mats.floor,mats.roofInner,mats.ceilingTrim,mats.elevatorTrim,mats.glass,mats.glassInner,mats.glassDark,mats.glassElevator]);
      const exteriorFinishes=new Set<THREE.Material>([mats.wall,mats.trim,mats.windowTrim,mats.gardenArbourTrim,mats.roof,mats.shutterPink,mats.shutterBody,mats.shutterSlat,mats.mintLeaf,vcBatch.warm,vcBatch.frame,vcBatch.metal,mats.brassMatte,mats.gold,mats.sideDoorCream,mats.sideDoorPink,mats.sideDoorGold,mats.entryDoorPanel,mats.entryDoorField]);
      materials.forEach((m,i)=>{
        const states=snapshots.map(s=>s.mats[i]!);
        const v=m as THREE.MeshStandardMaterial;
        const intensity=states.map(s=>s.intensity??0),opacity=states.map(s=>s.visible?s.opacity:0),emissive=states.map(s=>s.emissive);
        const gain=(w:PhaseWeights)=>weighted(w,intensity);
        if(exteriorFinishes.has(m)){
          // Artificial reflected-light floor is not moonlight. At bedtime
          // reduce it to a very faint cool trace; keep authored paint intact.
          const moon=new THREE.Color(m===mats.roof?0xd5a6bf:0xd4d3e5);
          bedtimeTracks.push((w,a)=>{
            const sleep=w[3]*(1-a);
            const value=gain(w);
            // A readable reflected moonlight floor, not an illuminated facade.
            // Slightly dim the occupied night facade, without changing bedtime.
            v.emissiveIntensity=value*(1-.55*sleep-.06*w[3]*a);
            if(emissive.every((c):c is THREE.Color=>!!c)){blendColor(v.emissive,w,emissive);v.emissive.lerp(moon,sleep*.32);}
          });
        }else if(m===mats.sleepDecor){
          bedtimeTracks.push((w,a)=>{v.emissiveIntensity=gain(w)*a+.17*w[3]*(1-a);});
        }else if(offMaterials.has(m)||indoorEmitters.has(m)){
          // Lit-window glass (2026-12-21): emissive already follows
          // awake, but the phone's basic-material warm face is colour +
          // opacity, so bedtime also pulls opacity back to clear and
          // cools the tint — windows go dark when the house sleeps.
          const isGlass=m===mats.glass||m===mats.glassInner||m===mats.glassDark||m===mats.glassElevator;
          const glassColors=isGlass?states.map(s=>s.color):undefined;
          const sleepTint=new THREE.Color(0x8fa8c8);
          bedtimeTracks.push((w,a)=>{
            if(typeof v.emissiveIntensity==="number")v.emissiveIntensity=gain(w)*a;
            if(isGlass){
              const sleep=w[3]*(1-a);
              m.opacity=weighted(w,opacity)*(1-.72*sleep);
              if(glassColors?.every((c):c is THREE.Color=>!!c)){
                blendColor(v.color,w,glassColors);
                v.color.lerp(sleepTint,sleep*.8);
              }
            }
          });
        }
        if(m===mats.halo||m===mats.entryHalo||gardenEmitters.has(m)){
          bedtimeTracks.push((w,a)=>{m.opacity=weighted(w,opacity)*a;});
        }
        for(const key of ["color","emissive"] as const){
          const colors=states.map(s=>s[key]);
          if(colors.every((c):c is THREE.Color=>!!c)&&colors.some(c=>!c.equals(colors[0]!)))
            phaseTracks!.push(w=>blendColor(v[key],w,colors));
        }
        for(const key of ["intensity","opacity"] as const){
          const values=states.map(s=>s[key]);
          if(values.every((x):x is number=>typeof x==="number")&&values.some(x=>x!==values[0])){
            phaseTracks!.push(key==="opacity"?w=>{m.opacity=weighted(w,opacity);}:w=>{v.emissiveIntensity=weighted(w,values);});
          }
        }
        if(states.some(s=>s.visible!==states[0]!.visible))
          phaseTracks!.push(w=>{m.visible=states.some((s,j)=>s.visible&&w[j]!>.0001);});
      });
      objects.forEach((o,i)=>{
        // Coastal actors are phase+weather controlled (rain hides swimmers,
        // umbrellas follow precipitation) and cutaway/mount objects are
        // view-controlled. A phase snapshot track would re-show them on
        // every environment update, alternating with the real controller
        // each frame — the rain-day swimmer/house flicker Jade reported.
        let externallyControlled=false;
        for(let p:THREE.Object3D|null=o;p;p=p.parent){
          if(p.name==="malibu_coastal_life_actors"||p.userData.hideWhenCut||p.userData.hideWithWall||p.userData.hideInOpenView||p.userData.mountSupport){externallyControlled=true;break;}
        }
        if(externallyControlled)return;
        const states=snapshots.map(s=>s.visible[i]!);
        if(states.some(x=>x!==states[0]))
          phaseTracks!.push(w=>{o.visible=states.some((v,j)=>v&&w[j]!>.0001);});
      });
      discretePhase=undefined;
    }
    if(discretePhase!==phase){setPhase(phase);discretePhase=phase;}
    for(const track of phaseTracks)track(w);
    for(const track of bedtimeTracks)track(w,awake);
    indoorLampFinish?.setMix(w,awake);
    gardenLights?.setStakeMix(w,awake);
    setScreenMix(w,awake);
    // Wall clones also carry opacity/visibility; update after the final
    // bedtime values, rather than leaving the previous phase on the clone.
    syncWalls();
    setRidgePhase?.(w,awake);
    setSeaMix?.(w,awake);
  };

  const stats = () => {
    let triangles = 0;
    let drawCalls = 0;
    let meshes = 0;
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) { // 不论 visible：预算按全部几何算
        meshes += 1;
        // 按材质和分组计算主渲染次数。
        const passes = (m: THREE.Material) =>
          m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1;
        const material = o.material;
        drawCalls += Array.isArray(material)
          ? (o.geometry as THREE.BufferGeometry).groups.reduce((n, g) => n + passes(material[g.materialIndex ?? 0]!), 0)
          : passes(material);
        const geo = o.geometry;
        const count = geo.index ? geo.index.count : geo.attributes.position.count;
        const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
        triangles += (count / 3) * inst;
      }
    });
    return { triangles: Math.round(triangles), drawCalls, meshes };
  };

  const dispose = () => {
    cancel();
    gardenLights?.dispose();
    const geometry=new Set<THREE.BufferGeometry>();
    const materials=new Set<THREE.Material>(assembled.extraMaterials);
    for(const mm of Object.values(mats))if(mm instanceof THREE.Material)materials.add(mm);
    for(const mm of [vcBatch.single,vcBatch.double,vcBatch.warm,vcBatch.frame,vcBatch.metal])materials.add(mm);
    root.traverse(o=>{
      if(o instanceof THREE.Mesh) {
        geometry.add(o.geometry);
        for(const material of (Array.isArray(o.material)?o.material:[o.material]))materials.add(material);
      }
    });
    for(const item of geometry)item.dispose();
    for(const item of materials)item.dispose();
    for(const item of new Set([...mats.textures,...assembled.extraTextures]))item.dispose();
  };

  setView("daily");
  return { group: root, groups, setPhase, setPhaseMix, dispose, bindRoomLighting, setView, setAzimuth, setNearDetail, advanceView, stats };
}
