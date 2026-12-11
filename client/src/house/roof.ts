import * as THREE from "three";
import { LAYOUT, mainWestRoofY, westLowRoofY } from "./villaConfig";
import { box, roofMat, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/** 斜坡板：沿 x 方向倾斜的薄盒，中心 (cx, cy, cz)，沿 x 长 lenX，沿 z 宽 lenZ，坡度角 rad（绕 z 轴）。 */
function slopeX(
  m: Materials, lenX: number, lenZ: number, angle: number,
  cx: number, cy: number, cz: number, mat?: THREE.Material,
): THREE.Mesh {
  const mesh = box(lenX, 0.1, lenZ, mat ?? m.roof, cx, cy, cz);
  mesh.rotation.z = angle;
  return mesh;
}

/** 斜坡板：沿 z 方向倾斜（绕 x 轴）。 */
function slopeZ(
  m: Materials, lenX: number, lenZ: number, angle: number,
  cx: number, cy: number, cz: number, mat?: THREE.Material,
): THREE.Mesh {
  const mesh = box(lenX, 0.1, lenZ, mat ?? m.roof, cx, cy, cz);
  mesh.rotation.x = angle;
  return mesh;
}

/**
 * 白圆珠：按所属屋顶坡分片收集，建成 InstancedMesh 后挂在父坡组下，
 * 随父坡隐藏（P1-16）。不再用单一顶层 roof_beads 组。
 */
class BeadSet {
  private pts: [number, number, number][] = [];
  private small: [number, number, number][] = [];
  line(
    x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
    step = 0.3, small = false,
  ) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / step));
    const arr = small ? this.small : this.pts;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      arr.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 0.02, z0 + (z1 - z0) * k]);
    }
  }
  build(m: Materials, parent: THREE.Group) {
    const sets: [[number, number, number][], number][] = [[this.pts, 0.055], [this.small, 0.04]];
    for (const [arr, r] of sets) {
      if (!arr.length) continue;
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 6, 4), m.trim, arr.length);
      const m4 = new THREE.Matrix4();
      arr.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); im.setMatrixAt(i, m4); });
      im.castShadow = false;
      parent.add(im);
    }
  }
}

/** 老虎窗双联小拱窗洞：0.38 宽 × 0.55 高，窗台 y=6.60，拱顶 y=7.15。 */
function dormerArchHole(cz: number, halfW = 0.19): THREE.Path {
  const h = new THREE.Path();
  h.moveTo(cz - halfW, 6.6);
  h.lineTo(cz + halfW, 6.6);
  h.lineTo(cz + halfW, 6.96);
  h.absarc(cz, 6.96, halfW, 0, Math.PI, false);
  h.lineTo(cz - halfW, 6.6);
  return h;
}

/** 老虎窗空心白拱框：外 0.46×0.62H 拱形减去内 0.38×0.55H 拱洞，不盖玻璃。 */
function dormerArchFrame(m: Materials, cz: number): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(cz - 0.23, 6.565);
  s.lineTo(cz + 0.23, 6.565);
  s.lineTo(cz + 0.23, 6.955);
  s.absarc(cz, 6.955, 0.23, 0, Math.PI, false);
  s.lineTo(cz - 0.23, 6.565);
  s.closePath();
  s.holes.push(dormerArchHole(cz, 0.18)); // 黑圈修：框洞比墙洞（0.19）各边内收 0.01——
  // 框洞边（z=cz±0.18）原先与墙洞边（z=cz±0.19）同在洞边平面、同向，
  // 在窗洞内侧（reveal）重叠抢深度；内收后两洞边相距 0.01，框环压住玻璃边 0.01
  // （像真窗框），拱顶随之低 0.01（7.15→7.14），肉眼不可见
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), m.trim,
  );
  mesh.rotation.y = -Math.PI / 2;
  // 黑圈修（2026-12-11）：拱框西移 0.025（0.05→0.025），西面 x 0.40→0.375——
  // 拱框西面原先与老虎窗前墙西面同在 x=0.40、同向（法向 -x），在两扇拱窗的
  // 框环 footprint 上精确共面、从西南向可见闪烁；西移后框面凸出墙面 0.025
  // （框该有的样子），东面 x=0.425 仍埋在墙体（x 0.40~0.52）内，无缝；
  // 窗玻璃在 x=0.38，仍在框环内侧（玻璃在洞内、框在洞外环上，无面积重叠）
  mesh.position.set(0.025, 0, 0);
  mesh.castShadow = false;
  return mesh;
}

export function buildRoof(m: Materials): GroupMap {
  const G: GroupMap = {};

  /* ---------- roof_main：主东坡＋主西坡（老虎窗子 Group 随西半坡联动） ---------- */
  {
    const g = new THREE.Group();
    g.name = "roof_main";
    g.position.y = 0;
    g.userData = { fullH: 1, baseY: 0 };
    G.roof_main = g;

    const east = new THREE.Group();
    east.name = "roof_main_e";
    east.userData = { fullH: 1, baseY: 0 };
    G.roof_main_e = east;
    const west = new THREE.Group();
    west.name = "roof_main_w";
    west.userData = { fullH: 1, baseY: 0 };
    G.roof_main_w = west;
    g.add(east, west);
    const beadsE = new BeadSet();
    const beadsW = new BeadSet();

    const ridgeX = LAYOUT.ridgeX, ridgeY = LAYOUT.ridgeY;
    // 东坡：脊 x=1.875 y=7.98 → 东檐 x=3.85 y≈6.00（坡度与西坡对称 1.0029）
    // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（面宽 6.0m、坡长约 2.90m），扇贝宽约 0.30m
    const eLen = Math.hypot(3.85 - ridgeX, 7.98 - 6.0);
    const eAng = Math.atan2(7.98 - 6.0, 3.85 - ridgeX); // 东坡向下向东
    const eSlope = slopeX(m, eLen + 0.1, 6.0, -eAng, (ridgeX + 3.85) / 2, (7.98 + 6.0) / 2, 0, roofMat(m, eLen + 0.1, 6.0));
    east.add(eSlope);
    // 东坡内衬（剖面可见面）
    const eInner = slopeX(m, eLen, 5.9, -eAng, (ridgeX + 3.85) / 2, (7.98 + 6.0) / 2 - 0.06, 0, m.roofInner);
    east.add(eInner);
    // 西坡：脊 → 西檐 x=-0.05（出檐 +0.125，越过西膝墙外皮 x=0.075 封漏缝）；老虎窗带只留檐口段＋五边形洞
    const wAng = Math.atan2(7.98 - 6.175, ridgeX - 0.075);
    const mkWest = (z0: number, z1: number, x0: number) => {
      const len = Math.hypot(ridgeX - x0, 7.98 - mainWestRoofY(x0));
      // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（坡长约 2.81m、宽 z1-z0），扇贝宽约 0.30m
      const seg = slopeX(m, len + 0.08, z1 - z0, wAng, (ridgeX + x0) / 2, (7.98 + mainWestRoofY(x0)) / 2, (z0 + z1) / 2, roofMat(m, len + 0.08, z1 - z0));
      west.add(seg);
      // 西坡内衬（P1-15）
      west.add(slopeX(m, len, z1 - z0 - 0.1, wAng, (ridgeX + x0) / 2, (7.98 + mainWestRoofY(x0)) / 2 - 0.06, (z0 + z1) / 2, m.roofInner));
    };
    mkWest(-2.9, -2.65, -0.05); // 老虎窗北侧
    mkWest(-1.3, 2.9, -0.05); // 老虎窗南侧
    // 老虎窗带：Shape + hole 真挖五边形洞（檐咬主坡 x=1.097、脊咬主坡 x=1.546），
    // z -2.65~-1.30 保留 x 0.075~0.40 檐口段（P0-7）
    {
      const cosW = Math.cos(wAng), sinW = Math.sin(wAng);
      const sxFor = (x: number) => (ridgeX - x) / cosW; // 沿坡距脊的距离
      const L = sxFor(-0.05); // 老虎窗带檐口段同样出檐 +0.125
      const outer = new THREE.Shape();
      outer.moveTo(-0.04, -2.65);
      outer.lineTo(L + 0.04, -2.65);
      outer.lineTo(L + 0.04, -1.3);
      outer.lineTo(-0.04, -1.3);
      outer.closePath();
      const hole = new THREE.Path();
      hole.moveTo(sxFor(0.4), -2.65);
      hole.lineTo(sxFor(1.097), -2.65);
      hole.lineTo(sxFor(1.546), -1.975);
      hole.lineTo(sxFor(1.097), -1.3);
      hole.lineTo(sxFor(0.4), -1.3);
      hole.closePath();
      outer.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(outer, { depth: 0.1, bevelEnabled: false });
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(-cosW, -sinW, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(-sinW, cosW, 0),
      );
      basis.setPosition(new THREE.Vector3(ridgeX + 0.05 * sinW, ridgeY - 0.05 * cosW, 0));
      geo.applyMatrix4(basis);
      west.add(new THREE.Mesh(geo, m.roof));
      const inner = new THREE.Mesh(geo, m.roofInner);
      inner.position.y = -0.06;
      // 黑圈修（2026-12-11）：内衬 z 向南移 0.025——内衬与外层共用同一几何，
      // 其南北端面原先与外层端面同在 z=-2.65 / -1.30、同向（法向 ±z），
      // 在老虎窗带两端抢深度；南移后内衬端面在 z=-2.625 / -1.275，
      // 与外层脱离 0.025；内衬是藏在坡下的内表面（仅阁楼内可见），0.025 位移不可见
      inner.position.z = 0.025;
      west.add(inner);
    }
    // x=0.40 处奶油白泛水板，封 y 6.50~6.60 缝（P0-7）
    west.add(box(0.05, 0.12, 1.35, m.trim, 0.4, 6.55, -1.975));
    // 屋脊白圆珠边＋东西檐口白圆珠边，各归其坡（P1-16）
    beadsE.line(ridgeX, ridgeY + 0.05, -2.9, ridgeX, ridgeY + 0.05, 2.9);
    beadsE.line(3.85, 6.02, -2.9, 3.85, 6.02, 2.9);
    beadsW.line(-0.05, mainWestRoofY(-0.05) + 0.03, -2.9, -0.05, mainWestRoofY(-0.05) + 0.03, 2.9);
    // 西檐封檐板：沿新檐口 x=-0.05 的奶油白竖板，封坡面与膝墙间缝
    west.add(box(0.05, 0.16, 5.8, m.trim, -0.05, mainWestRoofY(-0.05) - 0.05, 0));
    beadsE.build(m, east);
    beadsW.build(m, west);

    /* 老虎窗（子 Group，归入主西坡，随日常半剖联动，勘误 S3） */
    const dm = LAYOUT.dormer;
    const dormer = new THREE.Group();
    dormer.name = "dormer";
    west.add(dormer);
    const beadsD = new BeadSet();
    // 西立面：居中并列双联小拱窗（2 扇 0.38×0.55H 白拱框，B 类变体）
    const front = new THREE.Group();
    front.position.set(dm.x0, 0, 0);
    dormer.add(front);
    // 山墙面：五边形（x=0.40 平面，z -2.65~-1.30，底 y=6.60，檐 y=7.20，顶 y=7.65），
    // Shape + holes 真挖两个拱洞，不再是实心三角（P0-6③；五边形顶边与人字顶斜面重合）
    const triShape = new THREE.Shape();
    triShape.moveTo(-2.65, 6.6);
    triShape.lineTo(-1.3, 6.6);
    triShape.lineTo(-1.3, 7.2);
    triShape.lineTo(-1.975, 7.65);
    triShape.lineTo(-2.65, 7.2);
    triShape.closePath();
    triShape.holes.push(dormerArchHole(-2.375), dormerArchHole(-1.575));
    const tri = new THREE.Mesh(
      new THREE.ExtrudeGeometry(triShape, { depth: 0.12, bevelEnabled: false }), m.trim,
    );
    tri.rotation.y = -Math.PI / 2;
    tri.position.set(0.12, 0, 0);
    tri.castShadow = true;
    front.add(tri);
    for (const s of [-1, 1]) {
      const cz = -1.975 + s * 0.4;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.55), m.glassDark); // v15：老虎窗玻璃 3 档熄灯暗态
      win.rotation.y = -Math.PI / 2;
      win.position.set(-0.02, 6.875, cz);
      win.renderOrder = 10;
      front.add(win);
      front.add(dormerArchFrame(m, cz));
    }
    // 人字顶两片斜瓦：按主西坡交线裁成梯形（檐 x=1.097、脊 x=1.546），不捅进 3F（P0-6④）；
    // 北坡向北下倾、南坡向南下倾，消灭 V 形谷（P0-6①）
    const dLen = Math.hypot(0.675, 0.45); // 半宽 0.675，升 0.45
    const dAng = Math.atan2(0.45, 0.675);
    const sA = Math.sin(dAng), cA = Math.cos(dAng);
    const dormerPanel = (north: boolean) => {
      const shape = new THREE.Shape();
      if (north) {
        // 形内 y 自脊量向檐：脊边 x 0.40~1.546，檐边 x 0.40~1.097
        shape.moveTo(0.4, 0);
        shape.lineTo(1.546, 0);
        shape.lineTo(1.097, dLen);
        shape.lineTo(0.4, dLen);
      } else {
        // 形内 y 自檐量向脊：檐边 x 0.40~1.097，脊边 x 0.40~1.546
        shape.moveTo(0.4, 0);
        shape.lineTo(1.097, 0);
        shape.lineTo(1.546, dLen);
        shape.lineTo(0.4, dLen);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(1, 0, 0),
        north ? new THREE.Vector3(0, -sA, -cA) : new THREE.Vector3(0, sA, -cA),
        north ? new THREE.Vector3(0, cA, -sA) : new THREE.Vector3(0, cA, sA),
      );
      // 板厚 0.08 沿外法向，下沉 0.03 使板面居中于名义坡面（顶面≈+0.05，与原盒一致，圆珠半嵌）
      const ny = north ? 7.65 - 0.03 * cA : 7.2 - 0.03 * cA;
      const nz = north ? -1.975 + 0.03 * sA : -1.3 - 0.03 * sA;
      basis.setPosition(new THREE.Vector3(0, ny, nz));
      geo.applyMatrix4(basis);
      return geo;
    };
    const pNGeo = dormerPanel(true);
    const pSGeo = dormerPanel(false);
    dormer.add(new THREE.Mesh(pNGeo, m.roof));
    dormer.add(new THREE.Mesh(pSGeo, m.roof));
    // 人字顶内衬（P1-15）
    const pNInner = new THREE.Mesh(pNGeo, m.roofInner);
    pNInner.position.y = -0.05;
    dormer.add(pNInner);
    const pSInner = new THREE.Mesh(pSGeo, m.roofInner);
    pSInner.position.y = -0.05;
    dormer.add(pSInner);
    // 人字顶脊与两斜檐补缩小版白圆珠边：斜檐为两条斜线，不画水平线（P1-16）
    beadsD.line(0.4, 7.68, -1.975, 1.546, 7.68, -1.975, 0.25, true);
    beadsD.line(0.4, 7.2, -2.65, 0.4, 7.65, -1.975, 0.25, true);
    beadsD.line(0.4, 7.65, -1.975, 0.4, 7.2, -1.3, 0.25, true);
    beadsD.build(m, dormer);
    // 侧壁：五边形（顶边贴主西坡交线，檐 x=1.097、脊 x=1.546），不捅进 3F（P0-6④）
    const cheekShape = () => {
      const s = new THREE.Shape();
      s.moveTo(0.4, 6.6);
      s.lineTo(1.546, 6.6);
      s.lineTo(1.546, 7.63);
      s.lineTo(1.097, 7.18);
      s.lineTo(0.4, 7.2);
      s.closePath();
      return s;
    };
    for (const z of [-2.7, -1.35]) {
      const cheek = new THREE.Mesh(
        new THREE.ExtrudeGeometry(cheekShape(), { depth: 0.1, bevelEnabled: false }), m.trim,
      );
      cheek.position.set(0, 0, z);
      dormer.add(cheek);
    }
  }

  /* ---------- roof_west_low：西低坡南北两坡（B2 方案 A：脊 6.175，东沿止 x=0.075） ---------- */
  {
    const g = new THREE.Group();
    g.name = "roof_west_low";
    g.userData = { fullH: 1, baseY: 0 };
    G.roof_west_low = g;
    const north = new THREE.Group();
    north.name = "roof_west_low_n";
    north.userData = { fullH: 1, baseY: 0 };
    G.roof_west_low_n = north;
    const south = new THREE.Group();
    south.name = "roof_west_low_s";
    south.userData = { fullH: 1, baseY: 0 };
    G.roof_west_low_s = south;
    g.add(north, south);
    const beadsN = new BeadSet();
    const beadsS = new BeadSet();

    const wl = LAYOUT.westLow;
    const ridgeZ = wl ? -1.25 : -1.25;
    const ridgeY = 6.175;
    const eaveY = westLowRoofY(-2.9); // 5.475
    const ang = Math.atan2(ridgeY - eaveY, 1.65);
    // 黑圈修（2026-12-11）：西低坡西沿各件西端 -3.60→-3.575（内收 0.025）——
    // 坡面（外坡＋内衬）与檐口压条的西端面原先都在 x=-3.600，与工作室南墙／
    // 2F 北墙西端面（x=-3.600）精确共面、同向（法向 -x），在 y 5.32~5.55 抢深度；
    // 内收后坡沿仍在墙厚（x -3.675~-3.525）内，外面看不见，只脱离共面
    // 北坡 z -3.025~-1.25（北檐出檐 +0.125，越过北墙外皮 z=-2.975）＋内衬（P1-15）
    // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（面宽 3.65m、坡长约 2.01m），扇贝宽约 0.30m
    const nEaveY = westLowRoofY(-3.025);
    const nLen = Math.hypot(1.775, ridgeY - nEaveY);
    north.add(slopeZ(m, 3.65, nLen + 0.08, -ang, (-3.575 + 0.075) / 2, (ridgeY + nEaveY) / 2, (-3.025 + ridgeZ) / 2, roofMat(m, 3.65, nLen + 0.08)));
    north.add(slopeZ(m, 3.65, nLen, -ang, (-3.575 + 0.075) / 2, (ridgeY + nEaveY) / 2 - 0.06, (-3.025 + ridgeZ) / 2, m.roofInner));
    // 北檐封檐板
    north.add(box(3.65, 0.16, 0.05, m.trim, (-3.575 + 0.075) / 2, nEaveY - 0.05, -3.025));
    // 南坡 z -1.25~0.40：天窗开口 x -1.58~-0.02 × z -1.18~+0.28 真挖空，分条拼；
    // 南坡朝 +z 向下倾斜（P0-5：+a），每条带内侧补内衬（P1-15）
    const mkSouthStrip = (x0: number, x1: number, z0: number, z1: number) => {
      const cz = (z0 + z1) / 2;
      const cy = (westLowRoofY(z0) + westLowRoofY(z1)) / 2;
      const len = Math.hypot(z1 - z0, westLowRoofY(z0) - westLowRoofY(z1));
      const a = Math.atan2(westLowRoofY(z0) - westLowRoofY(z1), z1 - z0);
      // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（宽 x1-x0、坡长约 len），扇贝宽约 0.30m
      south.add(slopeZ(m, x1 - x0, len + 0.06, a, (x0 + x1) / 2, cy, cz, roofMat(m, x1 - x0, len + 0.06)));
      south.add(slopeZ(m, x1 - x0, len, a, (x0 + x1) / 2, cy - 0.06, cz, m.roofInner));
    };
    // 南檐出檐 +0.125 至 z=0.525（越过工作室南墙外皮 z=0.475）
    mkSouthStrip(-3.575, -1.58, -1.25, 0.525); // 天窗以西（西端 -3.575，黑圈修见北坡注释）
    mkSouthStrip(-0.02, 0.075, -1.25, 0.525); // 天窗以东
    mkSouthStrip(-1.58, -0.02, -1.25, -1.18); // 天窗以北
    mkSouthStrip(-1.58, -0.02, 0.28, 0.525); // 天窗以南
    // 南檐封檐板
    south.add(box(3.65, 0.16, 0.05, m.trim, (-3.575 + 0.075) / 2, westLowRoofY(0.525) - 0.05, 0.525));
    // 玻璃天窗：玻璃面抬离南坡 0.02＋奶油白空心框＋六格窗棂（P0-13）
    const skyY = (westLowRoofY(-1.18) + westLowRoofY(0.28)) / 2;
    const skyAng = Math.atan2(westLowRoofY(-1.18) - westLowRoofY(0.28), 0.28 - -1.18);
    // 天窗玻璃抬到坡面 +0.02 且四边各内收 0.01，防与坡面 z-fighting
    const skyGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 1.44), m.glass);
    skyGlass.rotation.x = -Math.PI / 2 + skyAng;
    skyGlass.position.set(-0.8, skyY + 0.02, -0.45);
    skyGlass.renderOrder = 10;
    south.add(skyGlass);
    // 空心框：四条细边框（原 1.64×1.50 实心 skyFrame 已删）
    south.add(box(1.64, 0.04, 0.05, m.trim, -0.8, westLowRoofY(-1.2) + 0.01, -1.2));
    south.add(box(1.64, 0.04, 0.05, m.trim, -0.8, westLowRoofY(0.3) + 0.01, 0.3));
    south.add(slopeZ(m, 0.05, 1.5, skyAng, -1.6, skyY + 0.01, -0.45, m.trim));
    south.add(slopeZ(m, 0.05, 1.5, skyAng, 0.0, skyY + 0.01, -0.45, m.trim));
    // 两条竖棂（3 列）＋一条沿 x 水平中棂（2 行）＝ 3×2 六格
    for (let i = 0; i < 2; i++) {
      const bar = slopeZ(m, 0.03, 1.46, skyAng, -1.2 + i * 0.8, skyY + 0.01, -0.45, m.trim);
      south.add(bar);
    }
    south.add(box(1.56, 0.03, 0.03, m.trim, -0.8, westLowRoofY(-0.45) + 0.01, -0.45));
    // 奶油白闭环天窗井：自天窗洞口向下落至 2F 天花板附近（P0-13）。
    // 天窗南沿屋面 y=5.517 已低于 2F 天花板 5.55，井底取 y=5.45 使四面闭环。
    {
      const wellY = 5.45;
      const wellX0 = -1.58, wellX1 = -0.02, wellZ0 = -1.18, wellZ1 = 0.28;
      south.add(box(wellX1 - wellX0, westLowRoofY(wellZ0) - wellY, 0.06, m.trim,
        (wellX0 + wellX1) / 2, (westLowRoofY(wellZ0) + wellY) / 2, wellZ0));
      south.add(box(wellX1 - wellX0, westLowRoofY(wellZ1) - wellY, 0.06, m.trim,
        (wellX0 + wellX1) / 2, (westLowRoofY(wellZ1) + wellY) / 2, wellZ1));
      for (const wx of [wellX0, wellX1]) {
        const s = new THREE.Shape();
        s.moveTo(wellZ0, westLowRoofY(wellZ0));
        s.lineTo(wellZ1, westLowRoofY(wellZ1));
        s.lineTo(wellZ1, wellY);
        s.lineTo(wellZ0, wellY);
        s.closePath();
        const wall = new THREE.Mesh(
          new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), m.trim,
        );
        wall.rotation.y = -Math.PI / 2;
        wall.position.set(wx === wellX0 ? wx : wx + 0.06, 0, 0);
        south.add(wall);
      }
    }
    // 西低坡脊＋檐口白圆珠边，各归其坡（P1-16；脊归北坡）
    beadsN.line(-3.6, 6.2, -1.25, 0.075, 6.2, -1.25);
    beadsN.line(-3.6, westLowRoofY(-3.025) + 0.03, -3.025, 0.075, westLowRoofY(-3.025) + 0.03, -3.025);
    beadsS.line(-3.6, westLowRoofY(0.525) + 0.03, 0.525, 0.075, westLowRoofY(0.525) + 0.03, 0.525);
    beadsN.build(m, north);
    beadsS.build(m, south);
    // 檐口压条（遮 5.475~5.55 缝；西端 -3.575，黑圈修见北坡注释）
    north.add(box(3.65, 0.09, 0.08, m.trim, -1.75, 5.51, -2.9));
    south.add(box(3.65, 0.09, 0.08, m.trim, -1.75, 5.51, 0.4));
  }

  /* ---------- roof_orangerie：2F 花房采光顶拉平（勘误 B1 改：水平平顶 y=5.55 收口） ---------- */
  {
    const g = new THREE.Group();
    g.name = "roof_orangerie";
    g.userData = { fullH: 1, baseY: 0 };
    G.roof_orangerie = g;
    const beadsO = new BeadSet();
    const o = LAYOUT.orangerie;
    const cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2;
    const w = o.x1 - o.x0, d = o.z1 - o.z0;
    // 平铺玻璃 y=5.58（四边本来全在 y=5.55 齐平，直接拉平，不再斜坡＋三角封头）
    const glass = box(w, 0.03, d, m.glass, cx, 5.58, cz);
    glass.renderOrder = 10;
    glass.castShadow = false;
    g.add(glass);
    // 格栅减为 2×3 根细条：沿 z 2 根＋沿 x 3 根，贴玻璃面
    for (let i = 1; i <= 2; i++) {
      const bar = box(0.03, 0.03, d, m.trim, o.x0 + (w * i) / 3, 5.6, cz);
      bar.castShadow = false;
      g.add(bar);
    }
    for (let i = 1; i <= 3; i++) {
      const bar = box(w, 0.03, 0.03, m.trim, cx, 5.6, o.z0 + (d * i) / 4);
      bar.castShadow = false;
      g.add(bar);
    }
    // 水平檐口线脚：四边奶油白压条收口（南/北沿 x，西/东沿 z）；P1-5：压条关投影
    g.add(box(w + 0.06, 0.07, 0.07, m.trim, cx, 5.58, o.z1, false));
    g.add(box(w + 0.06, 0.07, 0.07, m.trim, cx, 5.58, o.z0, false));
    g.add(box(0.07, 0.07, d, m.trim, o.x0, 5.58, cz, false));
    g.add(box(0.07, 0.07, d, m.trim, o.x1, 5.58, cz, false));
    // 缩小版白圆珠挂落：西沿＋南沿水平排布
    beadsO.line(o.x0, 5.62, o.z0, o.x0, 5.62, o.z1, 0.25, true);
    beadsO.line(o.x0, 5.62, o.z1, o.x1, 5.62, o.z1, 0.25, true);
    beadsO.build(m, g);
  }

  return G;
}
