import * as THREE from "three";
import { LAYOUT, Z_EPS } from "./villaConfig";
import { balusterMesh, roseVine, type GroupMap } from "./shell";
import { box, cyl, type Materials } from "./materials";

/**
 * 庭院与室外（A7）：围栏闭环＋院门、木托盘底面、铺装三色分区＋法式草坪、
 * 主门平台＋3 级台阶、西棚格栅平棚＋西侧高架原木侧廊、
 * 茶室北门台阶、喷泉水塘＋石雕喷泉、50 块汀步（InstancedMesh）、
 * 西翼北墙墙脚花境＋西北后院花架长椅（v13）。
 * 勘误 S3 底座避让已真做：平台/侧廊底座 y 0~0.33 段按 Z_EPS 错开基座，
 * 顶板 y 0.33~0.45 延回搭接墙脚。托盘外框与两级倒角框已移入 exterior_tray。
 */
export function buildCourtyard(m: Materials): GroupMap {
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
    base.rotation.x = Math.PI / 2; // shape y → 世界 -z？见下修正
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

    // 全院平地铺装三色分区（y=0.00 上方按 Z_EPS 错开，禁冷灰）
    const pave = (x0: number, x1: number, z0: number, z1: number, mat: THREE.Material, y: number) => {
      const p = box(x1 - x0, 0.02, z1 - z0, mat, (x0 + x1) / 2, y, (z0 + z1) / 2);
      p.castShadow = false;
      g.add(p);
    };
    pave(-6.45, 5.35, 3.95, 7.15, m.paveWarm, Z_EPS); // 前院暖米白硬质铺装（中心 0.015、顶 0.025）
    pave(2.18, 5.2, 4.0, 7.0, m.pavePink, 0.04); // 东南用餐区藕粉菱形拼花（地面，中心 0.04、顶 0.05）
    // 柔和法式草坪（v11 庭院底图）：围栏内除铺装/基座/廊面外全覆草坪，不露核桃木底板
    pave(-6.45, 5.35, -6.85, -5.3, m.lawn, Z_EPS); // 北侧草坪带（南延至基座北沿 -5.30）
    pave(-6.45, -3.6, -5.3, 3.95, m.lawn, Z_EPS); // 西草坪带
    pave(3.6, 5.35, -5.3, 3.95, m.lawn, Z_EPS); // 东草坪带
    pave(-3.6, 0, -5.3, -2.9, m.lawn, Z_EPS); // 西北后院草坪 8.64㎡（v13：替换原东北草坪，随茶室东移对调）
    pave(-3.6, -1.2, 0.5, 2.9, m.lawn, Z_EPS); // 西南花房弧外草坪
    pave(-3.6, 3.6, 2.9, 3.95, m.lawn, Z_EPS); // 主楼南侧绿地
    // 米白路缘石 0.05H 窄条 z 3.95~4.00，分两段（主门段断开）
    // P2-1：铺装分层步进 0.015→0.025（顶 0.025/0.05/0.075）
    pave(-6.45, -0.05, 3.95, 4.0, m.paveEdge, 0.065);
    pave(1.15, 5.35, 3.95, 4.0, m.paveEdge, 0.065);

    // 围栏：四面框式白竖栏杆（上下横梁＋细密白方竖条 InstancedMesh）
    const balPos: [number, number, number][] = [];
    const rail = (x0: number, x1: number, z0: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const alongX = Math.abs(z1 - z0) < 0.01;
      g.add(box(alongX ? len : 0.06, 0.06, alongX ? 0.06 : len, m.fence, cx, 0.68, cz));
      g.add(box(alongX ? len : 0.06, 0.06, alongX ? 0.06 : len, m.fence, cx, 0.08, cz));
      const n = Math.floor(len / 0.15);
      for (let i = 1; i < n; i++) {
        const k = i / n;
        balPos.push([x0 + (x1 - x0) * k, 0.08, z0 + (z1 - z0) * k]);
      }
    };
    rail(f.x0, f.x1, f.z0, f.z0); // 北
    rail(f.x0, -0.05, f.z1, f.z1); // 南（院门断开段 x -0.05~1.15 不铺横梁）
    rail(1.15, f.x1, f.z1, f.z1); // 南（院门东段）
    rail(f.x0, f.x0, f.z0, f.z1); // 西
    rail(f.x1, f.x1, f.z0, f.z1); // 东
    // 院门断开段 x -0.05~1.15：南栏杆该段竖条移除（门扇替代）
    const gateBal = balPos.filter((p) => !(p[2] > 7.1 && p[0] > -0.05 && p[0] < 1.15));
    g.add(balusterMesh(gateBal, 0.6, m.fence));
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
    }
    // 右柱外挂粉色小信箱（围栏线外，不挡院门开合）
    g.add(box(0.16, 0.2, 0.12, m.pinkDoor, 1.32, 0.85, f.z1 + 0.1));

    // 主门平台＋南下 3 级台阶（平台 x -0.25~1.35 × z 2.975~3.95，y=0.45）
    // P1-3 勘误 S3 真避让：底座 y 0~0.33 段自 z=3.05+Z_EPS 起建，
    // 顶板 y 0.33~0.45 延回 z=2.975 搭接墙脚
    g.add(box(1.6, 0.33, 0.885, m.stone, 0.55, 0.165, 3.5075));
    g.add(box(1.6, 0.12, 0.975, m.stone, 0.55, 0.39, 3.4625));
    g.add(box(1.6, 0.04, 0.975, m.stoneCap, 0.55, 0.47, 3.4625));
    // P1-12 实心台阶：3 级踏面顶 0.3375 / 0.225 / 0.1125，底座整段落底 y=0，
    // 上两级为薄板叠在底座上，侧面无共面重叠；南下 3 级至 z=4.51
    g.add(box(1.6, 0.1125, 0.56, m.stone, 0.55, 0.05625, 4.23));
    g.add(box(1.6, 0.1125, 0.42, m.stone, 0.55, 0.16875, 4.16));
    g.add(box(1.6, 0.1125, 0.28, m.stone, 0.55, 0.28125, 4.09));
    // 两侧 0.15H 边坎
    g.add(box(0.15, 0.45, 0.56, m.stone, -0.325, 0.225, 4.23));
    g.add(box(0.15, 0.45, 0.56, m.stone, 1.425, 0.225, 4.23));
    // 门廊：两侧鲜奶油白细圆柱＋微拱挑檐（顶 y=2.90）＋v17 拱顶与前檐边缘暖黄色小串灯
    // P1-4：柱高 2.33，中心 y=0.45+2.33/2=1.615，底落平台 y=0.45，顶接挑檐底 2.78
    for (const x of [-0.05, 1.15]) {
      g.add(cyl(0.07, 0.07, 2.33, m.fence, x, 1.615, 3.75, 10));
    }
    g.add(box(1.5, 0.12, 0.95, m.fence, 0.55, 2.84, 3.375));
    const arch = cyl(0.75, 0.75, 0.1, m.fence, 0.55, 2.9, 3.375, 16);
    arch.rotation.x = Math.PI / 2;
    arch.scale.set(1, 0.5, 1);
    g.add(arch);
    // v17：门廊拱顶边缘＋前檐一圈柔和暖黄色小串灯（细金灯线＋20 颗柔和暖黄小灯泡，关投影零共面）
    {
      const wireArc = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.008, 6, 28, Math.PI), m.brassMatte);
      wireArc.position.set(0.55, 2.9, 3.435);
      wireArc.castShadow = false;
      g.add(wireArc);
      const bulbPts: [number, number, number][] = [];
      // 拱顶外沿 11 颗暖黄小串灯
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (0.06 + (i / 10) * 0.88);
        bulbPts.push([0.55 + 0.76 * Math.cos(a), 2.9 + 0.76 * Math.sin(a), 3.445]);
      }
      // 挑檐前沿 9 颗波浪暖黄小串灯（z=3.88 离挑檐前面 3.85 留 0.03）
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const bx = -0.14 + t * 1.38;
        const by = 2.755 - 0.035 * Math.abs(Math.sin(t * 2 * Math.PI));
        bulbPts.push([bx, by, 3.88]);
      }
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 8, 6), m.lampWarm, bulbPts.length);
      const m4 = new THREE.Matrix4();
      bulbPts.forEach((p, i) => {
        m4.makeTranslation(p[0], p[1], p[2]);
        bulbs.setMatrixAt(i, m4);
      });
      bulbs.castShadow = false;
      bulbs.receiveShadow = false;
      g.add(bulbs);
    }

    // 西棚格栅平棚：x -5.12~-3.675 × z -2.90~+0.40，顶 y=2.85；22 根横向白木条
    const slatGeo = new THREE.BoxGeometry(1.445, 0.05, 0.12);
    const slats = new THREE.InstancedMesh(slatGeo, m.trim, 22);
    {
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 22; i++) {
        const z = -2.9 + 0.075 + i * 0.15;
        m4.makeTranslation(-4.3975, 2.85, z);
        slats.setMatrixAt(i, m4);
      }
    }
    slats.castShadow = false; // P1-5：西棚格栅 22 根 0.05 薄条关投影，消条纹阴影闪烁
    g.add(slats);
    // 纵梁西挑 0.12H 至 x=-5.12 包奶油白封檐板
    g.add(box(0.08, 0.12, 3.3, m.trim, -5.12, 2.79, -1.25));
    g.add(box(0.08, 0.12, 3.3, m.trim, -3.675, 2.79, -1.25));
    // 外侧 3 根 0.10×0.10 白方柱 x=-4.95（v12：4 柱改 3 柱等跨 z -2.85/-1.25/+0.35）
    for (const z of [-2.85, -1.25, 0.35]) {
      g.add(box(0.1, 2.85, 0.1, m.trim, -4.95, 1.425, z));
      g.add(box(0.16, 0.08, 0.16, m.trim, -4.95, 0.04, z));
      // M5 柱顶简化斜撑：西向撑至封檐梁＋纵向撑至棚内侧（25°，顶端抵 y=2.85 棚面）
      const braceW = box(0.05, 0.4, 0.05, m.trim, -5.035, 2.67, z);
      braceW.rotation.z = 0.44;
      g.add(braceW);
      const leanSouth = z < -1;
      const braceZ = box(0.05, 0.4, 0.05, m.trim, -4.95, 2.67, z + (leanSouth ? 0.085 : -0.085));
      braceZ.rotation.x = leanSouth ? 0.44 : -0.44;
      g.add(braceZ);
    }
    // 南端过渡柱（柱中心西移 0.054H 贴外皮放 x -3.775~-3.675，勘误 B3 附带）
    g.add(box(0.1, 2.85, 0.1, m.trim, -3.725, 1.425, 0.4));

    // 西棚玫瑰藤（v12＋v14）：缠北柱 z=-2.85／中柱 z=-1.25／南柱 z=+0.35＋顶西梁
    // v14：厨房西窗已删，北柱不再留白，藤延至北柱
    roseVine(g, m,
      [[-5.03, 1.1, -2.85, 2.2], [-5.03, 1.1, -1.25, 2.2], [-5.03, 1.1, 0.35, 2.2]],
      [
        [-5.03, 0.8, -2.95], [-5.03, 1.2, -2.75], [-5.03, 1.6, -2.95],
        [-5.03, 2.0, -2.75], [-5.03, 0.6, -2.75], [-5.03, 1.9, -2.95],
        [-5.03, 0.8, -1.35], [-5.03, 1.2, -1.15], [-5.03, 1.6, -1.35],
        [-5.03, 2.0, -1.15], [-5.03, 0.6, -1.15], [-5.03, 1.9, -1.35],
        [-5.03, 0.8, 0.25], [-5.03, 1.2, 0.45], [-5.03, 1.6, 0.25],
        [-5.03, 2.0, 0.45], [-5.03, 0.6, 0.45], [-5.03, 1.9, 0.25],
      ]);
    // 顶西梁横藤：贴梁西面（x=-5.18），y=2.79，z -2.85~+0.35（v14：延至 3.20），配 6 朵粉蔷薇
    {
      const beam = cyl(0.018, 0.018, 3.2, m.wood, -5.18, 2.79, -1.25, 6);
      beam.rotation.x = Math.PI / 2;
      g.add(beam);
      const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), m.shutterPink, 6);
      const m4 = new THREE.Matrix4();
      ([[-5.18, 2.79, -2.6], [-5.18, 2.79, -2.05], [-5.18, 2.79, -1.5], [-5.18, 2.79, -1.0], [-5.18, 2.79, -0.45], [-5.18, 2.79, 0.1]] as [number, number, number][]).forEach((p, i) => {
        m4.makeTranslation(p[0], p[1], p[2]);
        inst.setMatrixAt(i, m4);
      });
      inst.castShadow = false;
      g.add(inst);
    }

    // 西侧高架原木侧廊：x -5.05~-3.675 × z -2.95~+0.45，y=0.45；南北两端各 3 级台阶
    // P1-3 勘误 S3 真避让：底座 y 0~0.33 段止于 x=-3.75-Z_EPS，顶板 y 0.33~0.45 延至 x=-3.675
    g.add(box(1.285, 0.33, 3.4, m.wood, -4.4075, 0.165, -1.25));
    g.add(box(1.375, 0.12, 3.4, m.wood, -4.3625, 0.39, -1.25));
    g.add(box(1.475, 0.05, 3.5, m.stoneCap, -4.3625, 0.475, -1.25));
    // P1-12 两端实心台阶：踏面顶 0.3375 / 0.225 / 0.1125，落底 y=0（南端 z 0.45→1.01，北端 z -2.95→-3.51）
    g.add(box(0.93, 0.1125, 0.56, m.stone, -4.585, 0.05625, 0.73));
    g.add(box(0.93, 0.1125, 0.42, m.stone, -4.585, 0.16875, 0.66));
    g.add(box(0.93, 0.1125, 0.28, m.stone, -4.585, 0.28125, 0.59));
    g.add(box(1.3, 0.1125, 0.56, m.stone, -4.4, 0.05625, -3.23));
    g.add(box(1.3, 0.1125, 0.42, m.stone, -4.4, 0.16875, -3.16));
    g.add(box(1.3, 0.1125, 0.28, m.stone, -4.4, 0.28125, -3.09));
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
      mesh.position.x = x + 0.03;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    cheek(0.45, 1.01, -5.05); // 南端西侧
    cheek(0.45, 1.01, -4.12); // 南端东侧
    cheek(-2.95, -3.51, -5.05); // 北端西侧
    cheek(-2.95, -3.51, -3.75); // 北端东侧

    // 茶室北门台阶（v13 镜像至 x=+1.80）：门槛平段 z -5.225~-5.375，第 1 踏 z -5.375~-5.655，第 2 踏 z -5.655~-5.935
    // P1-12：踏面顶 0.30 / 0.15，实心落底 y=0（原公式超限 0.14H 且与门槛重叠）
    g.add(box(1.3, 0.15, 0.56, m.stone, 1.8, 0.075, -5.655));
    g.add(box(1.3, 0.15, 0.28, m.stone, 1.8, 0.225, -5.515));
    g.add(box(1.3, 0.15, 0.15, m.stoneCap, 1.8, 0.375, -5.3));

    // 喷泉水塘：圆形 Ø2.5H，中心 (-2.8, 5.6)；中央微缩法式双层石雕叠水喷泉
    const fp = LAYOUT.fountain;
    const basin = cyl(fp.r, fp.r, 0.18, m.stone, fp.cx, 0.09, fp.cz, 32);
    basin.castShadow = false;
    g.add(basin);
    const water = cyl(fp.r - 0.15, fp.r - 0.15, 0.04, m.water, fp.cx, 0.18, fp.cz, 32); // 水面顶 y=0.20，高出石池顶 0.18 防 z-fighting
    water.castShadow = false;
    g.add(water);
    g.add(cyl(0.08, 0.12, 0.85, m.stoneCap, fp.cx, 0.55, fp.cz, 12));
    g.add(cyl(0.45, 0.35, 0.08, m.stoneCap, fp.cx, 0.85, fp.cz, 16));
    g.add(cyl(0.3, 0.22, 0.08, m.stoneCap, fp.cx, 1.0, fp.cz, 16));
    g.add(cyl(0.05, 0.05, 0.12, m.stoneCap, fp.cx, 1.08, fp.cz, 8));

    // 西翼 1F 北墙墙脚花境（v13）：封实奶油墙（x -3.6~0）北侧墙脚
    // 一条低花境，石边收口＋深灰绿叶丛＋粉蔷薇，与墙面石膏线框/
    // 暖光壁灯成套；不挡汀步北段（z≈-4.5 一线）。
    {
      g.add(box(3.6, 0.12, 0.06, m.stoneCap, -1.8, 0.06, -3.44));
      g.add(box(3.6, 0.08, 0.34, m.leaf, -1.8, 0.04, -3.24));
      const leafPts: [number, number, number][] = [];
      const bloomPts: [number, number, number][] = [];
      for (let i = 0; i < 9; i++) {
        const x = -3.4 + i * 0.4;
        leafPts.push([x, 0.16, -3.24]);
        bloomPts.push([x - 0.1, 0.26, -3.3], [x + 0.12, 0.24, -3.16]);
      }
      const m4 = new THREE.Matrix4();
      const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 6, 4), m.leaf, leafPts.length);
      leafPts.forEach((p, i) => {
        m4.makeScale(1.25, 0.7, 1);
        m4.setPosition(p[0], p[1], p[2]);
        leaves.setMatrixAt(i, m4);
      });
      leaves.castShadow = false;
      g.add(leaves);
      const blooms = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), m.shutterPink, bloomPts.length);
      bloomPts.forEach((p, i) => {
        m4.makeTranslation(p[0], p[1], p[2]);
        blooms.setMatrixAt(i, m4);
      });
      blooms.castShadow = false;
      g.add(blooms);
    }

    // 花架＋长椅（v13 移到西北后院，中心 (-1.80,-6.30)）：奶油白
    // 四柱花架＋顶部横梁格栅＋柱身粉蔷薇藤，架下原木长椅朝南；
    // 汀步北段自其东侧绕过，不穿架下。
    {
      for (const x of [-2.6, -1.0]) {
        for (const z of [-6.65, -5.95]) {
          g.add(box(0.09, 1.95, 0.09, m.trim, x, 0.975, z));
          g.add(box(0.15, 0.08, 0.15, m.trim, x, 0.04, z));
        }
      }
      // 顶部：南北两道主梁＋东西向格栅条
      for (const z of [-6.65, -5.95]) g.add(box(1.85, 0.08, 0.08, m.trim, -1.8, 1.99, z));
      for (let i = 0; i < 7; i++) {
        g.add(box(0.06, 0.05, 0.95, m.trim, -2.6 + i * (1.6 / 6), 2.05, -6.3));
      }
      // 长椅：原木座面＋靠背（北侧）＋奶油白椅腿
      g.add(box(1.4, 0.07, 0.42, m.wood, -1.8, 0.45, -6.32));
      g.add(box(1.4, 0.4, 0.06, m.wood, -1.8, 0.72, -6.52));
      for (const x of [-2.42, -1.18]) {
        for (const z of [-6.48, -6.16]) g.add(box(0.07, 0.42, 0.07, m.trim, x, 0.21, z));
      }
      // 粉蔷薇藤缠西侧两柱＋顶梁西段
      roseVine(g, m,
        [[-2.66, 0.95, -6.65, 1.9], [-2.66, 0.95, -5.95, 1.9]],
        [
          [-2.66, 0.6, -6.72], [-2.66, 1.1, -6.58], [-2.66, 1.6, -6.72],
          [-2.66, 0.6, -6.02], [-2.66, 1.1, -5.88], [-2.66, 1.6, -6.02],
          [-2.4, 2.08, -6.65], [-2.0, 2.08, -6.65], [-1.6, 2.08, -6.65],
        ]);
    }

    // 汀步：共 50 块（环线 48 ＋ 主轴 2），InstancedMesh
    // P1-10：沿游园环线闭合折线（含绕水塘弧段与路缘石平镶段）按弧长等距
    // 均匀采样 48 个互异点（环线总长约 38.86H，间距 0.81H ≤ 1.0H）；前院硬质铺装段
    // （z>3.95）用方形嵌边步道，其余草坪段保留圆石汀步；主轴 2 块为方形。
    // v13：北段 #16~#31 重排（绕新茶室北台阶与西北花架，重排段最大间距 0.85H），其余不动
    const RING: [number, number][] = [
      [0.55, 6.6], [-0.4, 6.3], [-0.85, 5.55], [-0.53, 5.0], [-0.7, 4.3],
      [-0.7, 3.6], [-1.5, 3.66], [-2.25, 3.52], [-3.0, 3.25], [-3.5, 3.1],
      [-3.9, 2.75], [-4.35, 2.2], [-4.5, 1.75], [-4.35, 1.3], [-4.35, -3.8],
      [-3.75, -4.35], [-3.0, -4.55], [-2.2, -4.7], [-1.35, -4.75], [-0.65, -5.2],
      [-0.2, -5.9], [0.4, -6.35], [1.1, -6.4], [1.8, -6.4], [2.6, -6.35],
      [3.4, -6.3], [3.95, -5.85], [4.2, -5.25], [4.35, -4.65], [4.35, -4.1],
      [4.35, -3.55], [4.35, -3.0], [4.24, -2.4], [4.27, -1.8], [4.25, -1.1],
      [4.35, -0.5], [4.35, 0.0], [4.35, 1.0], [4.35, 1.5], [4.35, 2.0],
      [4.35, 3.0], [3.6, 3.4], [2.7, 3.5], [1.9, 3.67], [1.75, 4.42],
      [1.6, 5.1], [1.75, 5.9], [1.3, 6.6],
    ];
    const ringPts: [number, number][] = (() => {
      const segs: number[] = [];
      let total = 0;
      for (let i = 0; i < RING.length; i++) {
        const a = RING[i]!, b = RING[(i + 1) % RING.length]!;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        segs.push(d);
        total += d;
      }
      const pts: [number, number][] = [];
      let acc = 0, si = 0;
      for (let k = 0; k < 48; k++) {
        const target = (k * total) / 48;
        while (target > acc + segs[si]!) {
          acc += segs[si]!;
          si = (si + 1) % RING.length;
        }
        const a = RING[si]!, b = RING[(si + 1) % RING.length]!;
        const t = (target - acc) / segs[si]!;
        pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
      return pts;
    })();
    const roundPts = ringPts.filter(([, z]) => z <= 3.95);
    const squarePts = ringPts.filter(([, z]) => z > 3.95);
    // 主轴：院门 (0.55,6.60) → (0.55,5.75)、(0.55,4.90) → 主门南台阶脚 (0.55,4.51)
    squarePts.push([0.55, 5.75], [0.55, 4.9]);
    const place = (mesh: THREE.InstancedMesh, pts: [number, number][], y: number) => {
      const m4 = new THREE.Matrix4();
      pts.forEach((p, i) => {
        m4.makeTranslation(p[0], y, p[1]);
        mesh.setMatrixAt(i, m4);
      });
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    // 草坪段圆石汀步（v11 石径 r=0.22H）
    place(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 10), m.paveEdge, roundPts.length), roundPts, 0.025);
    // 前院硬质铺装段方形嵌边步道（0.44H 方，中心 y=0.045、顶面 0.055，高出铺装顶 0.025 防 z-fighting）
    place(new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.02, 0.44), m.paveEdge, squarePts.length), squarePts, 0.045);
  }
  return G;
}
