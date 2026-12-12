import * as THREE from "three";
import { LAYOUT, VILLA_COLORS, mainWestRoofY, westLowRoofY } from "./villaConfig";
import { box, roofMat, roofTexture, type Materials } from "./materials";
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

/** 斜坡板：沿 z 方向倾斜（绕 x 轴）。thick 为板厚，默认 0.10（屋顶坡板）；
 *  天窗细框／竖棂传 0.04 收薄（框顶离坡面 0.03＞0.025，不触发共面门）。 */
function slopeZ(
  m: Materials, lenX: number, lenZ: number, angle: number,
  cx: number, cy: number, cz: number, mat?: THREE.Material, thick = 0.1,
): THREE.Mesh {
  const mesh = box(lenX, thick, lenZ, mat ?? m.roof, cx, cy, cz);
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
      const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k + 0.02, z = z0 + (z1 - z0) * k;
      // 相邻珠线共用端点，不能再实例化一颗完全重叠的球。
      if ((i === 0 || i === n) && arr.some(p => Math.hypot(p[0]-x, p[1]-y, p[2]-z) < 1e-6)) continue;
      arr.push([x, y, z]);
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
    // 西坡：脊 → 西檐 x=-0.05（出檐 +0.125，越过西膝墙外皮 x=0.075 封漏缝），
    // 南北延至 z=±3.00 与东坡对称并包住 3F 南北山墙外皮（z=±2.975）；老虎窗带只留檐口段＋五边形洞
    const wAng = Math.atan2(7.98 - 6.175, ridgeX - 0.075);
    /** 细泛水压条（m.windowTrim）：沿 A→B 线段放一条奶油白压条；长轴贴合线段，厚向沿主西坡
     *  外法向，沿法向抬 0.04（厚 0.02 → 底面离坡面 0.03＞0.025，不触发共面门）。 */
    const flashingSeg = (a: [number, number, number], b: [number, number, number], w = 0.07) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
      const dir = vb.clone().sub(va);
      const len = dir.length();
      const yAxis = dir.clone().normalize();
      const zAxis = new THREE.Vector3(-Math.sin(wAng), Math.cos(wAng), 0); // 主西坡外法向
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      const z2 = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
      const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, z2);
      const t = 0.02, off = 0.04;
      const mid = va.clone().add(vb).multiplyScalar(0.5).addScaledVector(z2, off);
      const geo = new THREE.BoxGeometry(w, len, t);
      geo.applyMatrix4(basis);
      const mesh = new THREE.Mesh(geo, m.windowTrim);
      mesh.position.copy(mid);
      mesh.castShadow = false;
      return mesh;
    };
    const mkWest = (z0: number, z1: number, x0: number) => {
      const len = Math.hypot(ridgeX - x0, 7.98 - mainWestRoofY(x0));
      // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（坡长约 2.81m、宽 z1-z0），扇贝宽约 0.30m
      const seg = slopeX(m, len + 0.08, z1 - z0, wAng, (ridgeX + x0) / 2, (7.98 + mainWestRoofY(x0)) / 2, (z0 + z1) / 2, roofMat(m, len + 0.08, z1 - z0));
      west.add(seg);
      // 西坡内衬：收在 3F 山墙内皮（z=±2.80）与老虎窗洞口内侧，既不穿出山墙也不与外坡端面共面
      const iz0 = Math.max(z0 + 0.05, -2.8);
      const iz1 = Math.min(z1 - 0.05, 2.8);
      if (iz1 > iz0) {
        west.add(slopeX(m, len, iz1 - iz0, wAng, (ridgeX + x0) / 2, (7.98 + mainWestRoofY(x0)) / 2 - 0.06, (iz0 + iz1) / 2, m.roofInner));
      }
    };
    mkWest(-3.025, -2.65, -0.05); // 老虎窗北侧（延至 z=-3.025 盖严北山墙且与东坡 -3.00 错开 0.025 防共面）
    mkWest(-1.3, 3.025, -0.05); // 老虎窗南侧（延至 z=+3.025 盖严南山墙且与东坡 +3.00 错开 0.025 防共面）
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
    // 屋谷＋采光顶泛水：主西坡面上沿 x=0.075 的通长细压条，盖住主西坡与西低坡的屋谷缝
    // （z -2.9~+0.4）及与 2F 采光顶东沿的交接缝（z +0.4~+3.0），收掉两片瓦面直角硬切
    west.add(flashingSeg([0.075, mainWestRoofY(0.075), -2.9], [0.075, mainWestRoofY(0.075), 3.0]));
    // 屋脊白圆珠边＋东西檐口白圆珠边，各归其坡（P1-16）
    beadsE.line(ridgeX, ridgeY + 0.05, -2.9, ridgeX, ridgeY + 0.05, 2.9);
    beadsE.line(3.85, 6.02, -2.9, 3.85, 6.02, 2.9);
    beadsW.line(-0.05, mainWestRoofY(-0.05) + 0.03, 0.4, -0.05, mainWestRoofY(-0.05) + 0.03, 2.9); // 屋谷段（z -2.9~+0.4）删：这段西檐圆珠悬在西低坡屋谷缝里；只留悬空外露的南段 z +0.4~+2.9
    // 西檐封檐板：沿新檐口 x=-0.05 的奶油白竖板，收在 z=±2.975（对齐山墙外皮，与外坡 ±3.00 错开 0.025 零共面）
    west.add(box(0.05, 0.16, 5.95, m.trim, -0.05, mainWestRoofY(-0.05) - 0.05, 0));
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
      // 板厚 0.08 沿外法向，下沉 0.03 使板面居中于名义坡面（顶面≈+0.05，与原盒一致，圆珠半嵌）；
      // 2026-12-11 系统性防闪：整板东移 0.05（x 0.40→0.45），西缘面埋进山墙（x 0.40~0.52）内，
      // 距山墙西面（x=0.40）0.05、距拱框东面（x=0.425）0.025，两处都不共面；
      // （只移 0.025 会撞上拱框东面 x=0.425，仍共面，故取 0.05）
      const ny = north ? 7.65 - 0.03 * cA : 7.2 - 0.03 * cA;
      const nz = north ? -1.975 + 0.03 * sA : -1.3 - 0.03 * sA;
      basis.setPosition(new THREE.Vector3(0.05, ny, nz));
      geo.applyMatrix4(basis);
      return geo;
    };
    const pNGeo = dormerPanel(true);
    // 北坡扇贝翻转：ExtrudeGeometry 的 UV v 沿形内 y（脊→檐），贴图圆弧凸向 v=0（脊侧），
    // 与南坡反了 180°；把 v 取负镜像，圆弧改朝檐（下坡），与全屋一致。内衬用同一几何但
    // 是纯色 m.roofInner、无贴图，翻 UV 对它无影响
    {
      const uvAttr = pNGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uvAttr.count; i++) uvAttr.setY(i, -uvAttr.getY(i));
    }
    const pSGeo = dormerPanel(false);
    // 老虎窗瓦片单格统一（2026-12-11 屋顶返修 P1 观察项）：两片斜瓦原先共用 m.roof
    // （repeat 3,3），形内 UV 是米制坐标（x 0.4~1.546、y 0~0.811），扇贝只有约 0.083m，
    // 比主屋顶 0.30m 密得多。单开一枚 repeat 1/1.2 的瓦片材质（1.2m 一组 → 扇贝
    // 0.30×0.24H，与全屋一致），只换两片外板的材质，不动几何、不动收口（泛水／
    // 圆珠位置不变）；内衬仍用 m.roofInner。克隆件记入 m.roofClones，吃 P1 背光提亮。
    // P0 的北坡 v 翻转在几何 UV 上，换材质不影响它。
    const dormerRoofTex = roofTexture(1 / 1.2, 1 / 1.2);
    dormerRoofTex.anisotropy = m.roof.map!.anisotropy;
    m.textures.push(dormerRoofTex);
    const dormerRoof = new THREE.MeshStandardMaterial({
      map: dormerRoofTex, roughness: 0.85,
      emissive: VILLA_COLORS.tileRoof, emissiveIntensity: 0.06,
    });
    m.roofClones.push(dormerRoof);
    dormer.add(new THREE.Mesh(pNGeo, dormerRoof));
    dormer.add(new THREE.Mesh(pSGeo, dormerRoof));
    // 人字顶内衬（P1-15）；2026-12-11 系统性防闪：内衬东移 0.025（x+0.025），
    // 西缘面（x=0.475）与外板西缘面（x=0.45）拉开 0.025，不再共面
    const pNInner = new THREE.Mesh(pNGeo, m.roofInner);
    pNInner.position.set(0.025, -0.05, 0);
    dormer.add(pNInner);
    const pSInner = new THREE.Mesh(pSGeo, m.roofInner);
    pSInner.position.set(0.025, -0.05, 0);
    dormer.add(pSInner);
    // 人字顶脊与两斜檐补正常版白圆珠边（r=0.055，步距 0.3，看得见的白边；斜檐为两条斜线，不画水平线，P1-16）；
    // 2026-12-11：主人~说屋顶白边没加上——原先这里是缩小版（r=0.04）太不显眼，改正常尺寸；
    // 脊线随人字顶板东移 0.05（0.45→1.596），两斜檐仍贴山墙顶边（x=0.4）
    // 2026-12-11 屋顶返修 P0：三条圆珠线都提前收尾，绝不插进主坡瓦面——脊线东端收至 x=1.45
    // （原 1.596 已埋进主坡面下，x＞1.576 处圆珠底低于主坡面）；两斜檐下端各收 0.2
    // （北 z -2.65→-2.45、南 z -1.3→-1.5），不顶到檐角、不叠主坡
    beadsD.line(0.45, 7.68, -1.975, 1.45, 7.68, -1.975, 0.3);
    beadsD.line(0.4, 7.333, -2.45, 0.4, 7.65, -1.975, 0.3);
    beadsD.line(0.4, 7.65, -1.975, 0.4, 7.333, -1.5, 0.3);
    beadsD.build(m, dormer);
    // 五边形交界泛水：老虎窗斜坡与主屋顶西坡的五边形交界斜线上补细奶油白压条，
    // 盖住瓦片锯齿硬切（北/南各一条，沿面板东沿与主坡的交线）
    dormer.add(flashingSeg([1.097, 7.2, -2.65], [1.546, 7.65, -1.975]));
    dormer.add(flashingSeg([1.097, 7.2, -1.3], [1.546, 7.65, -1.975]));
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
    // 西低坡西沿出挑至 x=-3.725（越过 2F 西墙外皮 -3.675 共 0.05，严丝合缝盖住西山墙且远离 -3.600/-3.675 墙面防共面），
    // 东沿微嵌西膝墙内至 x=+0.100 封死接缝；内衬收在墙内皮 x=-3.500~+0.050，与外坡端面错开 ≥0.025。
    // 北坡 z -3.025~-1.25（北檐出檐 +0.125，越过北墙外皮 z=-2.975）＋内衬
    // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（面宽 3.825m、坡长约 2.01m），扇贝宽约 0.30m
    const wlX0 = -3.725, wlX1 = 0.1;
    const wlTrimX0 = -3.7, wlTrimX1 = 0.075; // 封檐板与檐口压条西端 -3.700（越过墙外皮 0.025、距外坡 0.025 零共面）
    const wlInX0 = -3.5, wlInX1 = 0.05; // 南坡内衬收在室内（距西墙内皮 -3.525 及外坡端面均 ≥0.025）
    const wlInNX0 = -3.475, wlInNX1 = 0.025; // 北坡内衬再内收 0.025，与南坡内衬脊端零共面
    const nEaveY = westLowRoofY(-3.025);
    const nLen = Math.hypot(1.775, ridgeY - nEaveY);
    north.add(slopeZ(m, wlX1 - wlX0, nLen + 0.08, -ang, (wlX0 + wlX1) / 2, (ridgeY + nEaveY) / 2, (-3.025 + ridgeZ) / 2, roofMat(m, wlX1 - wlX0, nLen + 0.08, true))); // 北坡翻转：圆弧改朝下顺坡流水（原先倒贴 180° 朝上顶屋脊）
    north.add(slopeZ(m, wlInNX1 - wlInNX0, nLen, -ang, (wlInNX0 + wlInNX1) / 2, (ridgeY + nEaveY) / 2 - 0.06, (-3.025 + ridgeZ) / 2, m.roofInner));
    // 北檐封檐板
    north.add(box(wlTrimX1 - wlTrimX0, 0.16, 0.05, m.trim, (wlTrimX0 + wlTrimX1) / 2, nEaveY - 0.05, -3.025));
    // 南坡 z -1.25~0.40：天窗开口 x -1.58~-0.02 × z -1.09~+0.28 真挖空，分条拼；
    // （2026-12-11 屋顶返修 P1：天窗北沿下退 0.09，z -1.18→-1.09，离脊圆珠 0.14，
    //  北侧瓦带加宽到 0.16，不再顶进脊圆珠）
    // 南坡朝 +z 向下倾斜（P0-5：+a），每条带内侧补内衬（内衬收在墙内皮，不与外坡端面共面）
    const mkSouthStrip = (x0: number, x1: number, z0: number, z1: number) => {
      const cz = (z0 + z1) / 2;
      const cy = (westLowRoofY(z0) + westLowRoofY(z1)) / 2;
      const len = Math.hypot(z1 - z0, westLowRoofY(z0) - westLowRoofY(z1));
      const a = Math.atan2(westLowRoofY(z0) - westLowRoofY(z1), z1 - z0);
      // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（宽 x1-x0、坡长约 len），扇贝宽约 0.30m
      south.add(slopeZ(m, x1 - x0, len + 0.06, a, (x0 + x1) / 2, cy, cz, roofMat(m, x1 - x0, len + 0.06)));
      // 清闪（2026-12-11）：内衬 x 向两端各内收 0.025——内衬边原先与外坡边同在
      // x=-1.58 / -0.02（天窗洞边），同向边面精确共面闪烁；内收后内衬边面与
      // 外坡边面脱离 0.025，天窗井壁盖住 0.025 缝，阁楼内不可见
      const ix0 = Math.max(x0 + 0.025, wlInX0);
      const ix1 = Math.min(x1 - 0.025, wlInX1);
      if (ix1 > ix0) {
        south.add(slopeZ(m, ix1 - ix0, len, a, (ix0 + ix1) / 2, cy - 0.06, cz, m.roofInner));
      }
    };
    // 南檐出檐 +0.125 至 z=0.525（越过工作室南墙外皮 z=0.475）
    mkSouthStrip(wlX0, -1.58, -1.25, 0.525); // 天窗以西（出挑至 -3.725 盖严西山墙）
    mkSouthStrip(-0.02, wlX1, -1.25, 0.525); // 天窗以东（微嵌至 +0.100 封死膝墙接缝）
    mkSouthStrip(-1.58, -0.02, -1.25, -1.09); // 天窗以北（P1：北沿下退 0.09，瓦带 0.07→0.16）
    mkSouthStrip(-1.58, -0.02, 0.28, 0.525); // 天窗以南
    // 南檐封檐板
    south.add(box(wlTrimX1 - wlTrimX0, 0.16, 0.05, m.trim, (wlTrimX0 + wlTrimX1) / 2, westLowRoofY(0.525) - 0.05, 0.525));
    // 玻璃天窗：玻璃面抬离南坡 0.02＋奶油白空心框＋六格窗棂（P0-13）
    // （2026-12-11 屋顶返修 P1：外框收薄——东西框与竖棂由 0.10 厚改 0.04 厚，
    //  框顶由坡面 +0.06 降到 +0.03（仅比玻璃 +0.02 高 0.01），深凹框感消除；
    //  框顶离坡面 0.03＞0.025，不触发共面门；竖棂顶 +0.05，离玻璃 0.03＞0.025）
    const skyY = (westLowRoofY(-1.09) + westLowRoofY(0.28)) / 2;
    const skyAng = Math.atan2(westLowRoofY(-1.09) - westLowRoofY(0.28), 0.28 - -1.09);
    // 天窗玻璃抬到坡面 +0.02。
    // 洞口深度是水平投影，玻璃和顺坡压条必须使用斜长，避免天窗南北透天。
    const skyLength = 1.37 / Math.cos(skyAng);
    const skyGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, skyLength), m.glass);
    skyGlass.rotation.x = -Math.PI / 2 + skyAng;
    skyGlass.position.set(-0.8, skyY + 0.02, -0.405);
    skyGlass.renderOrder = 10;
    south.add(skyGlass);
    // 空心框：四条细边框（原 1.64×1.50 实心 skyFrame 已删）
    south.add(box(1.64, 0.04, 0.05, m.trim, -0.8, westLowRoofY(-1.11) + 0.01, -1.11));
    south.add(box(1.64, 0.04, 0.05, m.trim, -0.8, westLowRoofY(0.3) + 0.01, 0.3));
    south.add(slopeZ(m, 0.05, skyLength, skyAng, -1.6, skyY + 0.01, -0.405, m.trim, 0.04));
    south.add(slopeZ(m, 0.05, skyLength, skyAng, 0.0, skyY + 0.01, -0.405, m.trim, 0.04));
    // 两条竖棂（3 列）＋一条沿 x 水平中棂（2 行）＝ 3×2 六格
    for (let i = 0; i < 2; i++) {
      const bar = slopeZ(m, 0.03, skyLength, skyAng, -1.2 + i * 0.8, skyY + 0.03, -0.405, m.trim, 0.04);
      south.add(bar);
    }
    south.add(box(1.56, 0.03, 0.03, m.trim, -0.8, westLowRoofY(-0.405) + 0.01, -0.405));
    // 奶油白闭环天窗井：自天窗洞口向下落至 2F 天花板附近（P0-13）。
    // 天窗南沿屋面 y=5.517 已低于 2F 天花板 5.55，井底取 y=5.45 使四面闭环。
    // （2026-12-11 屋顶返修 P1：井北沿随天窗北沿下退，z -1.18→-1.09）
    {
      const wellY = 5.45;
      const wellX0 = -1.58, wellX1 = -0.02, wellZ0 = -1.09, wellZ1 = 0.28;
      south.add(box(wellX1 - wellX0 - 0.06, westLowRoofY(wellZ0) - wellY, 0.06, m.trim,
        (wellX0 + wellX1) / 2, (westLowRoofY(wellZ0) + wellY) / 2, wellZ0));
      south.add(box(wellX1 - wellX0 - 0.06, westLowRoofY(wellZ1) - wellY, 0.06, m.trim,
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
        // 井壁沿洞口各向内压 0.03，瓦片断面与井壁内侧不再同面。
        wall.position.set(wx + 0.03, 0, 0);
        south.add(wall);
      }
    }
    // 西低坡脊＋南北檐口白圆珠边：檐口圆珠严格对齐在 z=-2.90/+0.40 奶油白檐口压条线上（中心 y=5.60，嵌入线顶 5.555）
    beadsN.line(-3.675, 6.2, -1.25, 0.075, 6.2, -1.25);
    beadsN.line(-3.675, 5.58, -2.9, 0.075, 5.58, -2.9);
    // 白边恢复（2026-12-11 主人~澄清）：南檐圆珠延至 x=0.075，整条 z=0.4 屋顶边连续收口；
    // x=-1.35~0.075 一段抬到 y=5.62（高于花房北压条顶 5.615，不被吞掉），
    // 花房北沿 beadsO 大圆珠已删（主人~打叉：玻璃顶框上不应该有球）
    beadsS.line(-3.675, 5.58, 0.4, -1.35, 5.58, 0.4);
    beadsS.line(-1.35, 5.62, 0.4, 0.075, 5.62, 0.4);
    beadsN.build(m, north);
    beadsS.build(m, south);
    // 檐口压条（位置 y=5.51 / z=-2.90,+0.40 不动，西端延至 -3.700 封住西墙转角）
    north.add(box(wlTrimX1 - wlTrimX0, 0.09, 0.08, m.trim, (wlTrimX0 + wlTrimX1) / 2, 5.51, -2.9));
    south.add(box(wlTrimX1 - wlTrimX0, 0.09, 0.08, m.trim, (wlTrimX0 + wlTrimX1) / 2, 5.51, 0.4));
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
    // 平铺玻璃 y=5.58（四边本来全在 y=5.55 齐平，直接拉平，不再斜坡＋三角封头）；
    // 2026-12-11 系统性防闪：改单面 PlaneGeometry（遵循 §2.2 玻璃一律不用盒体防 4 层自叠），
    // 四边各内收 0.06（w/d 各减 0.12），坐在压条框口内，玻璃顶面与压条顶面（5.615）拉开 0.035
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, d - 0.12), m.glass);
    glass.rotation.x = -Math.PI / 2;
    glass.position.set(cx, 5.58, cz);
    glass.renderOrder = 10;
    glass.userData.glassLayer = "outer";
    glass.castShadow = false;
    glass.receiveShadow = false;
    g.add(glass);
    // 格栅减为 2×3 根细条：沿 z 2 根＋沿 x 3 根，贴玻璃面；
    // 2026-12-11 系统性防闪：格栅各缩短 0.2（收在玻璃框口内，不伸到压条上、也不探出玻璃边，
    // 避开与压条顶面 5.615 共面；只缩 0.1 时条端会探出玻璃边 0.01、与玻璃边面近共面），
    // 抬到 y=5.61（底面正好落在玻璃顶面 5.595 上，不再嵌进玻璃 0.01）
    for (let i = 1; i <= 2; i++) {
      const bar = box(0.03, 0.03, d - 0.2, m.trim, o.x0 + (w * i) / 3, 5.61, cz);
      bar.castShadow = false;
      g.add(bar);
    }
    // 横条止于纵条侧面，避免十字交点重复绘制顶面。
    const x1 = o.x0 + w / 3, x2 = o.x1 - w / 3;
    for (let i = 1; i <= 3; i++) {
      for (const [left, right] of [[o.x0+0.1, x1-0.015], [x1+0.015, x2-0.015], [x2+0.015, o.x1-0.1]] as const) {
        g.add(box(right-left, 0.03, 0.03, m.trim, (left+right)/2, 5.61, o.z0 + (d*i)/4, false));
      }
    }
    // 水平檐口线脚：四边奶油白压条收口（南/北沿 x，西/东沿 z）；P1-5：压条关投影
    g.add(box(w + 0.06, 0.07, 0.07, m.trim, cx, 5.58, o.z1, false));
    g.add(box(w + 0.06, 0.07, 0.07, m.trim, cx, 5.58, o.z0, false));
    // 2026-12-11 屋顶返修 P1：花房北沿压条向西补至天窗西沿 x=-1.58（与天窗西框对齐），
    // 补齐西低坡南檐（z=0.40）与花房采光顶北沿交界的屋檐分界线——两块玻璃顶之间
    // 有一条连续的奶油白檐线；与北沿压条同高同深、东端贴合 x=-1.38（反向法向内贴，不共面）；
    // 坐在南檐压条（顶 5.555）上，相交 0.01。注：x=-1.575 处一颗南檐圆珠会被它多埋 0.015，
    // 露出约 0.04（其余圆珠露 0.08~0.10），属同一根圆珠线的自然半嵌，接受。
    g.add(box(0.2, 0.07, 0.07, m.trim, -1.48, 5.58, o.z0, false));
    g.add(box(0.07, 0.07, d - 0.07, m.trim, o.x0, 5.58, cz, false));
    g.add(box(0.07, 0.07, d - 0.07, m.trim, o.x1, 5.58, cz, false));
    // 白圆珠挂落：西沿＋南沿小圆珠水平排布；北沿不画（2026-12-11 主人~打叉：玻璃顶框上不应该有球），
    // z=0.4 这条边改由西低坡南檐 beadsS 收口（见 roof_west_low）
    beadsO.line(o.x0, 5.62, o.z0 + 0.26, o.x0, 5.62, o.z1, 0.25, true);
    beadsO.line(o.x0, 5.62, o.z1, o.x1, 5.62, o.z1, 0.25, true);
    beadsO.build(m, g);
  }

  return G;
}
