import { addStairLights } from "./entryLights";
import { buildManorSteps } from "./porchSteps";
import { facadeFoundationFlowers } from "./facadeAccents";
import { pergolaReadingBook, porchAccents, verandaAccents } from "./nearHouse";
import { plant } from "./botanical";
import { easedSlab } from "./diningDesign";
import { makeGardenWaterfall } from "./gardenWaterfall";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAYOUT, Z_EPS } from "./villaConfig";
import { parterreFence } from "./parterreFence";
import { flowerBox, roseVine, type GroupMap } from "./shell";
import { box, cyl, projectPitchedRoof, type Materials } from "./materials";

/**
 * 庭院与室外（A7）：围栏闭环＋院门、木托盘底面、铺装三色分区＋法式草坪、
 * 主门平台＋3 级台阶、西侧粉瓦坡棚＋西侧高架原木侧廊、
 * 茶室北门台阶、喷泉水塘＋石雕喷泉、主道与弧形步道、
 * 西翼北墙墙脚花境＋西北后院花架长椅（v13）。
 * 勘误 S3 底座避让已真做：平台/侧廊底座 y 0~0.33 段按 Z_EPS 错开基座，
 * 顶板含压顶 y 0.33~0.45 延回搭接墙脚。托盘外框与两级倒角框已移入 exterior_tray。
 */
export function buildCourtyard(m: Materials, fullCollection = false): GroupMap {
  const G: GroupMap = {};

  /* ---------- plinth_base：异形基座（＋3 处室外台阶底座） ---------- */
  {
    const g = new THREE.Group();
    g.name = "plinth_base";
    g.userData = { fullH: 0.45, baseY: 0 };
    G.plinth_base = g;
    // 异形基座：贴建筑轮廓，西南角按花房弧 R=2.62 切掉；底面 y=0，顶 y=0.33
    // v13：北凸段镜像至东侧（x -0.15~+3.75 × z -5.30~-3.05），西主楼北沿退回 z=-3.05
    const shape = new THREE.Shape();
    shape.moveTo(3.75, -5.3);
    shape.lineTo(-0.15, -5.3);
    shape.lineTo(-0.15, -3.05);
    shape.lineTo(-3.75, -3.05);
    shape.lineTo(-3.75, 1.1);
    // 西南角按花房弧 R=2.62 切掉：圆心 (-1.2,0.5)，从西缘 (-3.75,1.10) 顺时针到南缘 (-1.80,3.05)
    shape.absarc(-1.2, 0.5, 2.62, 2.91, 1.8, true);
    shape.lineTo(-1.8, 3.05);
    shape.lineTo(3.75, 3.05);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.33, bevelEnabled: false });
    const base = new THREE.Mesh(geo, m.stone);
    base.rotation.x = Math.PI / 2; // shape y → 世界 +z，挤出朝下
    base.position.y = 0.33;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    // 原整块 cap 与基座顶面同为 y=0.33 共面打架（z-fighting），已去掉，只留底座
  }

  /* ---------- courtyard：围栏＋院门＋托盘＋铺装＋台阶＋西棚＋侧廊＋喷泉＋汀步 ---------- */
  {
    const g = new THREE.Group();
    g.name = "courtyard";
    g.userData = { fullH: 1, baseY: 0 };
    G.courtyard = g;
    const f = LAYOUT.fence;

    // 木底板托盘底面（核桃木，x -6.80~5.70 × z -7.20~7.50，厚 0.30H，平地共享）；
    // 外框与两级倒角框已移入 exterior_tray
    const tray = box(12.5, 0.3, 14.7, m.walnut, -0.55, -0.15, 0.15);
    tray.receiveShadow = true;
    g.add(tray);

    // 前院地面重构（白模）：草坪做底，硬地只做功能区（主道＋弧形步道＋右侧平台）
    // 前院＋右侧窄边道整体底面为平整连续草坪；房子、门廊台阶、弧形露台直接落草坪上；
    // 取消绕墙细绿带与 z=3.95 路缘石分界，前院与南侧绿地连成一片。
    // P2-1：铺装分层步进，草坪顶 0.025／硬地顶 0.05／路缘石顶 0.08
    const pave = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, y: number) => {
      const p = box(x1 - x0, 0.02, z1 - z0, mat, (x0 + x1) / 2, y, (z0 + z1) / 2);
      p.castShadow = false;
      g.add(p);
    };
    pave(-6.45, 5.35, 3.95, 7.15, m.lawn, Z_EPS); // 前院整块连续草坪（取代原米白硬地＋东南藕粉用餐区）
    // 柔和法式草坪（v11 庭院底图）：围栏内除铺装/基座/廊面外全覆草坪，不露核桃木底板
    pave(-6.45, 5.35, -6.85, -5.3, m.lawn, Z_EPS); // 北侧草坪带（南延至基座北沿 -5.30）
    pave(-6.45, -3.6, -5.3, 3.95, m.lawn, Z_EPS); // 西草坪带
    pave(3.6, 5.35, -5.3, 3.95, m.lawn, Z_EPS); // 东草坪带＝右侧窄边道（与前院草坪连成一片）
    pave(-3.6, 0, -5.3, -2.9, m.lawn, Z_EPS); // 西北后院草坪 8.64㎡（v13：替换原东北草坪，随茶室东移对调）
    pave(-3.6, -1.2, 0.5, 2.9, m.lawn, Z_EPS); // 西南花房弧外草坪
    pave(-3.6, 3.6, 2.9, 3.95, m.lawn, Z_EPS); // 主楼南侧绿地（与前院草坪连成一片）
    // （删 z=3.95 两段米白路缘石：前院已是连续草坪，不再需要分界）

    // 入户主道：笔直硬质，宽 1.6 与正门台阶同宽（x -0.25~1.35），院门 (0.55,7.15) → 主门南台阶脚 (0.55,4.51)
    pave(-0.25, 1.35, 4.51, 7.15, m.paveWarm, 0.04); // 主道（中心 0.04、顶 0.05）
    // 主道两侧浅色路缘石收边（0.08 宽、底 0.03、顶 0.08）；弧形步道汇入处（西 z 5.05~5.55）与
    // 平台连接通道处（东 z 5.3~5.8）各断开一段
    g.add(box(0.08, 0.05, 0.54, m.paveEdge, -0.29, 0.055, 4.78)); // 西路缘石北段 z 4.51~5.05
    g.add(box(0.08, 0.05, 1.6, m.paveEdge, -0.29, 0.055, 6.35)); // 西路缘石南段 z 5.55~7.15
    g.add(box(0.08, 0.05, 0.79, m.paveEdge, 1.39, 0.055, 4.905)); // 东路缘石北段 z 4.51~5.3
    g.add(box(0.08, 0.05, 1.35, m.paveEdge, 1.39, 0.055, 6.475)); // 东路缘石南段 z 5.8~7.15

    // 弧形窄步道：自西侧廊南端台阶落脚处 (-4.585,1.02) 起，二次贝塞尔弧线汇入主道西缘 (-0.25,5.3)，
    // 控制点改到 (-4.585,3.6) 走左草坪北边、让开水池（改道前控制点 (-4.585,5.3) 压水池北缘仅余 0.2H），
    // 宽 0.5，硬质铺装（底 0.03、顶 0.05），与主道＋露台台阶形成通行闭环
    {
      const P0 = { x: -4.585, z: 1.02 }, P1 = { x: -4.585, z: 3.6 }, P2 = { x: -0.25, z: 5.3 };
      const W = 0.5, N = 24;
      const left: [number, number][] = [];
      const right: [number, number][] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, mt = 1 - t;
        const x = mt * mt * P0.x + 2 * mt * t * P1.x + t * t * P2.x;
        const z = mt * mt * P0.z + 2 * mt * t * P1.z + t * t * P2.z;
        const dx = 2 * mt * (P1.x - P0.x) + 2 * t * (P2.x - P1.x);
        const dz = 2 * mt * (P1.z - P0.z) + 2 * t * (P2.z - P1.z);
        const len = Math.hypot(dx, dz) || 1;
        const nx = i===N ? 0 : -dz / len, nz = i===N ? 1 : dx / len;
        left.push([x + (nx * W) / 2, z + (nz * W) / 2]);
        right.push([x - (nx * W) / 2, z - (nz * W) / 2]);
      }
      // Shape 坐标 (x, -z)，rotation.x=-PI/2 后落回世界；挤出 0.02，底 y=0.03、顶 0.05
      const s = new THREE.Shape();
      s.moveTo(left[0]![0], -left[0]![1]);
      for (const [x, z] of left.slice(1)) s.lineTo(x, -z);
      for (let i = right.length - 1; i >= 0; i--) s.lineTo(right[i]![0], -right[i]![1]);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, m.paveWarm);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.03;
      mesh.receiveShadow = true;
      g.add(mesh);
    }

    // 右侧硬质活动平台：圆角矩形 x 2.2~4.5 × z 4.7~6.4（圆角 r=0.3），
    // 四周草坪边距 0.75~0.85（右围栏 0.85／前围栏 0.75／主道 0.85／北缘 0.75），硬质铺装（底 0.03、顶 0.05）
    {
      const x0 = 2.2, x1 = 4.5, z0 = 4.7, z1 = 6.4, r = 0.3;
      const y0 = -z1, y1 = -z0; // Shape y=-z
      const s = new THREE.Shape();
      s.moveTo(x0 + r, y0);
      s.lineTo(x1 - r, y0);
      s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
      s.lineTo(x1, y1 - r);
      s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
      s.lineTo(x0 + r, y1);
      s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
      s.lineTo(x0, y0 + r);
      s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, m.paveWarm);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.03;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    pave(1.35, 2.2, 5.3, 5.8, m.paveWarm, 0.04); // 平台→主道短连接通道（中心 0.04、顶 0.05）

    g.add(parterreFence(m));
    // 四角加粗白方柱＋方形阶梯柱帽；院门双柱加高
    for (const [x, z] of [[f.x0, f.z0], [f.x1, f.z0], [f.x0, f.z1], [f.x1, f.z1]] as const) {
      g.add(box(0.18, 0.95, 0.18, m.fence, x, 0.475, z));
      g.add(box(0.26, 0.08, 0.26, m.trim, x, 0.99, z));
      g.add(box(0.2, 0.06, 0.2, m.trim, x, 1.05, z));
    }
    for (const x of [-0.05, 1.15]) {
      g.add(box(0.18, 1.1, 0.18, m.fence, x, 0.55, f.z1));
      g.add(box(0.26, 0.08, 0.26, m.trim, x, 1.14, f.z1));
      g.add(box(0.2, 0.06, 0.2, m.trim, x, 1.2, f.z1));
      // 门柱灯（夜晚自发光）
      const lamp = cyl(0.05, 0.05, 0.12, m.lampWarm, x, 1.28, f.z1, 8);
      lamp.castShadow = false;
      g.add(lamp);
    }
    // 院门双开栅栏门（断开段 x -0.05~1.15）
    for (const s of [-1, 1]) {
      const mx = 0.55 + s * 0.3;
      g.add(box(0.56, 0.6, 0.04, m.fence, mx, 0.38, f.z1));
      g.add(box(0.04, 0.6, 0.05, m.fence, mx - 0.2, 0.38, f.z1));
      g.add(box(0.04, 0.6, 0.05, m.fence, mx + 0.2, 0.38, f.z1));
      // Shallow moulding within each original leaf; leave the centre seam open.
      for (const side of [-1, 1]) {
        g.add(box(.34, .50, .029, m.stone, mx, .38, f.z1 + side*.0345, false));
        g.add(box(.287, .44, .028, m.fence, mx, .38, f.z1 + side*.063, false));
        const lozenge = box(.104, .104, .014, m.gold, mx, .39, f.z1 + side*.084, false);
        lozenge.rotation.z = Math.PI / 4;
        g.add(lozenge);
        const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(.052), m.shutterPink);
        jewel.position.set(mx,.39,f.z1 + side*.091);
        jewel.scale.z = .55;
        g.add(jewel);
      }
    }
    // 右柱外挂粉色小信箱（围栏线外，不挡院门开合）
    g.add(box(0.16, 0.2, 0.12, m.pinkDoor, 1.32, 0.85, f.z1 + 0.1));

    // 东侧泳池花园拱门（z 1.65~3.10）＋北侧后院蔷薇拱门（x -2.50~-1.10）：打通泳池平台与海滨步道动线
    const addRoseGate = (cx: number, cz: number, span: number, alongZ: boolean, name: string) => {
      const gate = new THREE.Group();
      gate.name = name;
      gate.position.set(cx, 0, cz);
      if (alongZ) gate.rotation.y = Math.PI / 2;
      const half = span / 2;
      for (const s of [-1, 1]) {
        gate.add(box(0.16, 0.98, 0.16, m.fence, s * half, 0.49, 0));
        gate.add(box(0.22, 0.06, 0.22, m.trim, s * half, 1.01, 0));
        gate.add(cyl(0.022, 0.026, 0.98, m.windowTrim, s * (half - 0.02), 1.48, 0, 8));
      }
      const archPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, a = Math.PI * (1 - t);
        archPts.push(new THREE.Vector3(Math.cos(a) * (half - 0.02), 1.94 + Math.sin(a) * 0.56, 0));
      }
      const archCurve = new THREE.CatmullRomCurve3(archPts);
      gate.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 20, 0.026, 6, false), m.windowTrim));
      // Climbing rose clusters along the arch
      for (let i = 1; i < 16; i += 2) {
        const pt = archPts[i]!;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), i % 4 === 1 ? m.leaf : m.mintLeaf);
        leaf.scale.set(1.2, 0.78, 0.9);
        leaf.position.set(pt.x, pt.y, (i % 4 === 1 ? 0.04 : -0.04));
        leaf.castShadow = false;
        gate.add(leaf);
        const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), i % 3 === 0 ? m.windowTrim : m.shutterPink);
        bloom.position.set(pt.x + (i % 2 ? 0.02 : -0.02), pt.y + 0.02, 0.065);
        bloom.castShadow = false;
        gate.add(bloom);
      }
      // Subtle warm lantern finial on each gate pier
      for (const s of [-1, 1]) {
        const lantern = cyl(0.036, 0.036, 0.085, m.lampWarm, s * half, 1.08, 0, 8);
        lantern.castShadow = false;
        gate.add(lantern);
      }
      g.add(gate);
    };
    addRoseGate(f.x1, 2.375, 1.45, true, "east_pool_rose_gate");
    addRoseGate(-1.8, f.z0, 1.40, false, "north_pergola_rose_gate");
    // Warm cream stepping stones through east rose gate toward pool terrace & through north gate to rose walk
    for (const sx of [4.25, 4.82, 5.38, 5.98, 6.62]) {
      const stone = cyl(0.24, 0.25, 0.024, m.paveWarm, sx, 0.037, 2.375 + (sx % 2 ? 0.04 : -0.04), 12);
      stone.castShadow = false;
      g.add(stone);
    }
    for (const sz of [-6.85, -7.42, -8.02]) {
      const stone = cyl(0.23, 0.24, 0.024, m.paveWarm, -1.8, 0.037, sz, 12);
      stone.castShadow = false;
      g.add(stone);
    }

    if (fullCollection) g.add(porchAccents(m), verandaAccents(m));

    // Broad welcome landing and tapered stone cheek walls.
    g.add(buildManorSteps(m));
    addStairLights(g,m);
    // The two remaining front beds flank the porch, clear of the walk.
    g.add(facadeFoundationFlowers(m));

    // 西侧粉瓦坡棚：贴墙高边咬入外皮，向西泄水，柱脚及通行位置不变。
    const slope = Math.atan2(.425,1.53);
    const leanTo = box(Math.hypot(1.53,.425),.066,3.44,m.roof,-4.421,2.8225,-1.25);
    leanTo.name = "west_tiled_canopy";
    leanTo.rotation.z = slope;
    projectPitchedRoof(leanTo,"x",slope);
    g.add(leanTo);
    const fascia=box(1.581,.078,3.412,m.windowTrim,-4.412,2.756,-1.25);
    fascia.rotation.z=slope;
    g.add(fascia);
    // Projecting lip over a recessed beam. The beam runs across all three
    // posts, not beside them; the two terminal braces turn into the span.
    g.add(box(.194,.126,3.35,m.trim,-5.018,2.524,-1.25));
    g.add(box(.086,.053,3.414,m.windowTrim,-5.142,2.529,-1.25));
    g.add(box(.106,.118,3.3,m.trim,-3.725,2.88,-1.25));
    // 西棚立柱/斜撑不投影也不受影（主人 2026-12-14 定）：细柱子不再往
    // 粉墙和门廊地面泼脏影，柱身也不被屋檐影切成黑灰一截。
    for (const z of [-2.85, -1.25, .35]) {
      const post = box(.1,1.94,.1,m.trim,-4.95,1.50,z);
      post.castShadow = false; post.receiveShadow = false;
      g.add(post);
      const postBase = box(.16,.08,.16,m.trim,-4.95,.49,z);
      postBase.castShadow = false;
      g.add(postBase);
      const brace = box(.054,.39,.054,m.trim,-4.95,2.335,z+(z<0?.102:-.102));
      brace.rotation.x=z<0?.61:-.61;
      brace.castShadow = false; brace.receiveShadow = false;
      g.add(brace);
    }
    const wallPost = box(.1,2.38,.1,m.trim,-3.725,1.64,.4);
    wallPost.castShadow = false; wallPost.receiveShadow = false;
    g.add(wallPost);

    // 门廊与侧廊均把压顶计入 0.45 完成面，避免门口再高出 0.04/0.05。
    // 西侧高架原木侧廊：x -5.05~-3.675 × z -2.95~+0.45，y=0.45；南北两端各 3 级台阶
    // P1-3 勘误 S3 真避让：底座 y 0~0.33 段止于 x=-3.75-Z_EPS，顶板 y 0.33~0.45 延至 x=-3.675
    g.add(box(1.285, 0.33, 3.4, m.wood, -4.4075, 0.165, -1.25));
    g.add(box(1.375, 0.07, 3.4, m.wood, -4.3625, 0.365, -1.25));
    g.add(box(1.425, 0.05, 3.5, m.stoneCap, -4.3875, 0.425, -1.25));
    // P1-12 两端实心台阶：踏面顶 0.3375 / 0.225 / 0.1125，落底 y=0（南端 z 0.45→1.01，北端 z -2.95→-3.51）
    g.add(box(0.93, 0.1125, 0.56, m.stone, -4.585, 0.05625, 0.73));
    g.add(box(0.93, 0.1125, 0.42, m.stone, -4.585, 0.16875, 0.66));
    g.add(box(0.93, 0.1125, 0.28, m.stone, -4.585, 0.28125, 0.59));
    g.add(box(1.24, 0.1125, 0.56, m.stone, -4.43, 0.05625, -3.23));
    g.add(box(1.24, 0.1125, 0.42, m.stone, -4.43, 0.16875, -3.16));
    g.add(box(1.24, 0.1125, 0.28, m.stone, -4.43, 0.28125, -3.09));
    // P1-12 两端两侧三角形奶油石颊板（取代原西侧单边矩形）
    const cheek = (zDeck: number, zToe: number, x: number) => {
      const s = new THREE.Shape();
      s.moveTo(zDeck, 0);
      s.lineTo(zToe, 0);
      s.lineTo(zDeck, 0.45);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, m.stoneCap);
      mesh.rotation.y = -Math.PI / 2; // 形 x→世界 z，挤出沿世界 -x
      mesh.position.x = x + 0.06;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    cheek(0.45, 1.01, -5.11); // 南端西侧
    cheek(0.45, 1.01, -4.12); // 南端东侧
    cheek(-2.95, -3.51, -5.11); // 北端西侧
    cheek(-2.95, -3.51, -3.81); // 北端东侧

    // 茶室北门台阶（v13 镜像至 x=+1.80）：门槛平段 z -5.225~-5.375，第 1 踏 z -5.375~-5.655，第 2 踏 z -5.655~-5.935
    // P1-12：踏面顶 0.30 / 0.15，实心落底 y=0（原公式超限 0.14H 且与门槛重叠）
    g.add(box(1.3, 0.15, 0.56, m.stone, 1.8, 0.075, -5.655));
    g.add(box(1.3, 0.15, 0.28, m.stone, 1.8, 0.225, -5.515));
    g.add(box(1.3, 0.15, 0.15, m.stoneCap, 1.8, 0.375, -5.3));

    // 喷泉水塘＋圆形暖石广场＋矮花境＋法式铁艺长椅（让喷泉真正融入庭院景观）
    {
      const fp = LAYOUT.fountain;
      // Radial warm limestone plaza ring beneath the fountain
      const apron = cyl(fp.r + 0.54, fp.r + 0.58, 0.026, m.paveWarm, fp.cx, 0.038, fp.cz, 32);
      apron.castShadow = false;
      apron.receiveShadow = true;
      g.add(apron);
      const curb = new THREE.Mesh(new THREE.TorusGeometry(fp.r + 0.55, 0.032, 6, 36), m.paveEdge);
      curb.rotation.x = Math.PI / 2;
      curb.position.set(fp.cx, 0.052, fp.cz);
      curb.receiveShadow = true;
      g.add(curb);
      const basin = cyl(fp.r, fp.r, 0.18, m.stone, fp.cx, 0.09, fp.cz, 32);
      basin.castShadow = false;
      g.add(basin);
      const water = cyl(fp.r - 0.15, fp.r - 0.15, 0.04, m.water, fp.cx, 0.18, fp.cz, 32); // 水面顶 y=0.20，高出石池顶 0.18 防 z-fighting
      m.water.name = "manor_fountain_water";
      water.castShadow = false;
      g.add(water);
      const fountainGeos = [
        new THREE.CylinderGeometry(0.08, 0.12, 0.85, 12).translate(fp.cx, 0.55, fp.cz),
        new THREE.CylinderGeometry(0.45, 0.35, 0.08, 16).translate(fp.cx, 0.85, fp.cz),
        new THREE.CylinderGeometry(0.3, 0.22, 0.08, 16).translate(fp.cx, 1.0, fp.cz),
        new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8).translate(fp.cx, 1.08, fp.cz),
      ];
      const fountain = new THREE.Mesh(mergeGeometries(fountainGeos, false), m.stoneCap);
      fountain.castShadow = true;
      fountain.receiveShadow = true;
      g.add(fountain, makeGardenWaterfall(fp.cx, fp.cz, fp.r - .15));
      // Low floral border accents tucked on the outer rim of the fountain terrace
      for (const [i, ang] of [2.15, 2.75, 3.35, 3.95].entries()) {
        const fx = fp.cx + Math.cos(ang) * (fp.r + 0.72);
        const fz = fp.cz + Math.sin(ang) * (fp.r + 0.72);
        g.add(plant(i % 2 === 0 ? "rose" : "hydrangea", fx, 0.028, fz, 0.32, 0.26, 71 + i * 19,
          { leaf: m.leaf, tip: m.mintLeaf, bloom: i % 2 === 0 ? m.shutterPink : m.windowTrim }, 0.32));
      }
      // Petite French cream wrought-iron bench tucked cleanly on the SE lawn rim facing the fountain (zero walkway blockage)
      const fb = new THREE.Group();
      fb.name = "fountain_french_bench";
      fb.position.set(fp.cx + 1.48, 0.04, fp.cz + 0.92);
      fb.rotation.y = Math.PI * 0.68;
      fb.add(easedSlab(0.84, 0.34, 0.04, 0.05, 0.004, m.windowTrim, 0, 0.34, 0));
      fb.add(easedSlab(0.76, 0.28, 0.032, 0.04, 0.004, m.mintLeaf, 0, 0.376, 0.01));
      for (const sx of [-0.36, 0.36]) {
        for (const sz of [-0.12, 0.12]) fb.add(cyl(0.015, 0.013, 0.32, m.windowTrim, sx, 0.16, sz, 6));
        fb.add(cyl(0.014, 0.014, 0.56, m.windowTrim, sx, 0.28, -0.14, 6));
      }
      const arc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36, 0.54, -0.14),
        new THREE.Vector3(0, 0.65, -0.14),
        new THREE.Vector3(0.36, 0.54, -0.14),
      ]);
      fb.add(new THREE.Mesh(new THREE.TubeGeometry(arc, 14, 0.014, 6, false), m.windowTrim));
      for (const bx of [-0.18, 0, 0.18]) fb.add(cyl(0.008, 0.008, 0.24, m.windowTrim, bx, 0.46, -0.14, 6));
      g.add(fb);
    }

    // 西翼 1F 北墙墙脚花境（v13）：封实奶油墙（x -3.6~0）北侧墙脚
    // 一条低花境，石边收口＋深灰绿叶丛＋粉蔷薇，与墙面石膏线框/
    // 暖光壁灯成套；不挡汀步北段（z≈-4.5 一线）。
    {
      g.add(box(3.425, 0.12, 0.06, m.stoneCap, -1.8625, 0.06, -3.44));
      g.add(box(3.425, 0.08, 0.34, m.leaf, -1.8625, 0.04, -3.24));
      for(let i=0;i<9;i++){
        const x=-3.38+i*.38;
        g.add(plant(i%3===0?"rose":i%3===1?"fern":"iris",x,.08,-3.24,.35,.25+(i%3)*.055,37+i*31,
          {leaf:m.leaf,tip:m.mintLeaf,bloom:i%3===0?m.shutterPink:undefined},.27));
      }
    }

    // 茶室改造第 4 步：茶室东墙墙脚花境（北墙花境同款，沿东墙外立面 z -5.0~-3.2）：
    // 石边收口（外沿）＋深灰绿叶丛＋粉蔷薇，柔化东墙硬墙角；贴草坪，离基座东沿 0.03
    {
      g.add(box(0.06, 0.12, 1.8, m.stoneCap, 4.15, 0.06, -4.1));
      g.add(box(0.34, 0.08, 1.8, m.leaf, 3.95, 0.04, -4.1));
      for(let i=0;i<5;i++){
        const z=-4.84+i*.37;
        g.add(plant(i%2===0?"hydrangea":"fern",3.95,.08,z,.27,.26+(i%2)*.075,53+i*23,
          {leaf:m.leaf,tip:m.mintLeaf,bloom:m.shutterPink},.36));
      }
    }

    // 茶室改造第 5 步：茶室北墙／西墙护墙裙外侧奶油白矮花箱（薄荷绿枝叶＋粉白小花），把茶室“种”进草坪；
    // 北墙两只（对齐东西两段玻璃）、西墙一只；落北侧／西侧草坪（草坪顶 0.025），离基座边 0.04
    flowerBox(g, m, 0.66, 0.13, -5.47, 1.1, 0.21, 0.22, true, -1);
    flowerBox(g, m, 2.95, 0.13, -5.47, 1.1, 0.21, 0.22, true, -1);
    flowerBox(g, m, -0.32, 0.13, -4.0, 1.6, 0.21, 0.22, false, -1);

    // 花架＋长椅（v13 移到西北后院，中心 (-1.80,-6.30)）：奶油白
    // 四柱花架＋顶部横梁格栅＋柱身粉蔷薇藤，架下原木长椅朝南；
    // 汀步北段自其东侧绕过，不穿架下。
    {
      for (const x of [-2.6, -1.0]) {
        for (const z of [-6.65, -5.95]) {
          // 柱身坐于柱脚顶 y=0.08 至主梁底 y=1.95，消柱脚底面 y=0 共面
          g.add(box(0.09, 1.87, 0.09, m.trim, x, 1.015, z));
          g.add(box(0.15, 0.08, 0.15, m.trim, x, 0.04, z));
        }
      }
      // 顶部：南北两道主梁＋东西向格栅条
      for (const z of [-6.65, -5.95]) g.add(box(1.85, 0.08, 0.08, m.trim, -1.8, 1.99, z));
      for (let i = 0; i < 7; i++) {
        g.add(box(0.06, 0.05, 0.95, m.trim, -2.6 + i * (1.6 / 6), 2.05, -6.3));
      }
      if(fullCollection){
        const bench=new THREE.Group();bench.name="collection_garden_bench";bench.position.set(-1.8,0,-6.32);
        bench.add(easedSlab(1.40,.42,.055,.075,.005,m.wood,0,.390,0));
        for(const x of [-.58,.58])for(const z of [-.14,.14])bench.add(cyl(.022,.018,.34,m.windowTrim,x,.17,z,8));
        for(const x of [-.595,.595])bench.add(cyl(.020,.023,.60,m.windowTrim,x,.30,-.169,8));
        const backCurve=new THREE.CatmullRomCurve3([[-.59,.56,-.17],[-.37,.672,-.17],[0,.703,-.17],
          [.37,.672,-.17],[.59,.56,-.17]].map(([x,y,z])=>new THREE.Vector3(x,y,z)));
        bench.add(new THREE.Mesh(new THREE.TubeGeometry(backCurve,24,.019,8,false),m.windowTrim));
        // Fit each spindle from the seat to the actual arched upper rail.
        for(const [x,top] of [[-.44,.649],[-.22,.689],[0,.704],[.22,.689],[.44,.649]] as const) {
          bench.add(cyl(.012,.012,top-.373,m.trim,x,(top+.373)/2,-.170,8));
        }
        bench.add(easedSlab(1.21,.299,.044,.061,.004,m.shutterPink,0,.434,.007));
        if(m.sunlitLook) bench.add(pergolaReadingBook(m));
        g.add(bench);
      }else{
        // 长椅：原木座面＋靠背（北侧）＋奶油白椅腿
        g.add(box(1.4, 0.07, 0.42, m.wood, -1.8, 0.45, -6.32));
        g.add(box(1.4, 0.4, 0.06, m.wood, -1.8, 0.72, -6.52));
        for (const x of [-2.42, -1.18]) {
          for (const z of [-6.48, -6.16]) g.add(box(0.07, 0.42, 0.07, m.trim, x, 0.21, z));
        }
      }
      // One small climbing accent on the free-standing rear arbour only.
      roseVine(g, m, [[-2.65, 1.36, -6.65, 1.12]], [
        [-2.66, 1.06, -6.65], [-2.64, 1.43, -6.69], [-2.63, 1.73, -6.65], [-2.61, 1.91, -6.66],
      ]);
    }

    // 汀步已全部移除（前院地面重构）：原 50 块环线汀步（环线 48＋主轴 2）动线混乱，
    // 由笔直入户主道＋弧形窄步道替代；前院及全院不再保留零碎踏步。
  }
  return G;
}
