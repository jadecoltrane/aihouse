import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAYOUT, Z_EPS } from "./villaConfig";
import { balusterMesh, flowerBox, roseVine, type GroupMap } from "./shell";
import { box, cyl, type Materials } from "./materials";

/**
 * 庭院与室外（A7）：围栏闭环＋院门、木托盘底面、铺装三色分区＋法式草坪、
 * 主门平台＋3 级台阶、西棚格栅平棚＋西侧高架原木侧廊、
 * 茶室北门台阶、喷泉水塘＋石雕喷泉、主道与弧形步道、
 * 西翼北墙墙脚花境＋西北后院花架长椅（v13）。
 * 勘误 S3 底座避让已真做：平台/侧廊底座 y 0~0.33 段按 Z_EPS 错开基座，
 * 顶板含压顶 y 0.33~0.45 延回搭接墙脚。托盘外框与两级倒角框已移入 exterior_tray。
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
        const nx = -dz / len, nz = dx / len;
        // 汇入主道西缘 x=-0.25 时截齐，消除与主道同高 y=0.05 的共面重叠
        left.push([Math.min(-0.25, x + (nx * W) / 2), z + (nz * W) / 2]);
        right.push([Math.min(-0.25, x - (nx * W) / 2), z - (nz * W) / 2]);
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

    // 围栏：四面框式白竖栏杆（上下横梁＋细密白方竖条 InstancedMesh）
    const balPos: [number, number, number][] = [];
    const rail = (x0: number, x1: number, z0: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const alongX = Math.abs(z1 - z0) < 0.01;
      g.add(box(alongX ? len - 0.18 : 0.06, 0.06, alongX ? 0.06 : len - 0.18, m.fence, cx, 0.68, cz));
      g.add(box(alongX ? len - 0.18 : 0.06, 0.06, alongX ? 0.06 : len - 0.18, m.fence, cx, 0.08, cz));
      const n = Math.floor(len / 0.15);
      for (let i = 1; i < n; i++) {
        const k = i / n;
        balPos.push([x0 + (x1 - x0) * k, 0.11, z0 + (z1 - z0) * k]);
      }
    };
    rail(f.x0, f.x1, f.z0, f.z0); // 北
    rail(f.x0, -0.05, f.z1, f.z1); // 南（院门断开段 x -0.05~1.15 不铺横梁）
    rail(1.15, f.x1, f.z1, f.z1); // 南（院门东段）
    rail(f.x0, f.x0, f.z0, f.z1); // 西
    rail(f.x1, f.x1, f.z0, f.z1); // 东
    // 院门断开段 x -0.05~1.15：南栏杆该段竖条移除（门扇替代）
    const gateBal = balPos.filter((p) => !(p[2] > 7.1 && p[0] > -0.05 && p[0] < 1.15));
    g.add(balusterMesh(gateBal, 0.54, m.fence, 0.05, false));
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
    // 院门双开栅栏门（断开段 x -0.05~1.15）：门心板上下各内收 0.025（高 0.55），与竖框（高 0.60）顶底脱离共面
    for (const s of [-1, 1]) {
      const mx = 0.55 + s * 0.3;
      g.add(box(0.56, 0.55, 0.04, m.fence, mx, 0.38, f.z1));
      g.add(box(0.04, 0.6, 0.05, m.fence, mx - 0.2, 0.38, f.z1));
      g.add(box(0.04, 0.6, 0.05, m.fence, mx + 0.2, 0.38, f.z1));
    }
    // 右柱外挂粉色小信箱（围栏线外，不挡院门开合）
    g.add(box(0.16, 0.2, 0.12, m.pinkDoor, 1.32, 0.85, f.z1 + 0.1));

    // 主门平台＋南下 3 级台阶（平台 x -0.25~1.35 × z 2.975~3.95，y=0.45）
    // P1-3 勘误 S3 真避让：底座 y 0~0.33 段自 z=3.05+Z_EPS 起建，
    // 顶板 y 0.33~0.45 延回 z=2.975 搭接墙脚
    g.add(box(1.6, 0.33, 0.885, m.stone, 0.55, 0.165, 3.5075));
    g.add(box(1.6, 0.08, 0.975, m.stone, 0.55, 0.37, 3.4625));
    g.add(box(1.6, 0.04, 0.975, m.stoneCap, 0.55, 0.43, 3.4625));
    // P1-12 实心台阶：3 级踏面顶 0.3375 / 0.225 / 0.1125，底座整段落底 y=0，
    // 上两级为薄板叠在底座上，侧面无共面重叠；南下 3 级至 z=4.51
    g.add(box(1.6, 0.1125, 0.56, m.stone, 0.55, 0.05625, 4.23));
    g.add(box(1.6, 0.1125, 0.42, m.stone, 0.55, 0.16875, 4.16));
    g.add(box(1.6, 0.1125, 0.28, m.stone, 0.55, 0.28125, 4.09));
    // 两侧 0.15H 边坎
    g.add(box(0.15, 0.45, 0.56, m.stone, -0.325, 0.225, 4.23));
    g.add(box(0.15, 0.45, 0.56, m.stone, 1.425, 0.225, 4.23));
    // v19 P0-1：正面主门廊重构为单一干净微拱挑檐（顶高严格锁死 y=2.90，平底 y=2.74 零穿破、零倒挂遮门），
    // 给上方 2F 圆形甜品招牌留出 >1.10H 净空；只保留前檐沿单圈暖黄小串灯
    // 门廊双圆柱：底落平台 y=0.45，顶紧接微拱挑檐底面 y=2.74（高 2.29，中心 y=1.595）
    for (const x of [-0.05, 1.15]) {
      g.add(cyl(0.07, 0.07, 2.29, m.fence, x, 1.595, 3.75, 10));
    }
    {
      const porchCx = 0.55;
      const halfW = 0.75; // 宽 1.50（x -0.20~1.30）
      const zBack = 2.9;
      const zFront = 3.85;
      const yBot = 2.74;
      const ySide = 2.79;
      const yPeakBody = 2.875;
      const yPeakRoof = 2.9; // 顶高严格锁死 y=2.90
      // 1. 一体化奶油白微拱挑檐主体（平底 y=2.74，顶沿平缓二次曲线峰值 y=2.875，挤出 z 2.90~3.85）
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(-halfW, yBot);
      bodyShape.lineTo(halfW, yBot);
      bodyShape.lineTo(halfW, ySide);
      bodyShape.quadraticCurveTo(0, 2 * yPeakBody - ySide, -halfW, ySide);
      bodyShape.closePath();
      const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, { depth: zFront - zBack, bevelEnabled: false, curveSegments: 20 });
      const bodyMesh = new THREE.Mesh(bodyGeo, m.fence);
      bodyMesh.position.set(porchCx, 0, zBack);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      g.add(bodyMesh);

      // 2. 顶部柔和粉白条纹微拱顶罩薄壳（贴于主体顶上方 0.025，最高点严格 y=2.90，绝不向下穿出底板）
      const segs = 20;
      const roofHalfW = halfW + 0.015;
      const roofZ0 = zBack;
      const roofZ1 = zFront + 0.015;
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const s = u * 2 - 1; // -1 ~ +1
        const rx = porchCx + s * roofHalfW;
        const ry = ySide + 0.025 + (yPeakRoof - (ySide + 0.025)) * (1 - s * s);
        pos.push(rx, ry, roofZ0, rx, ry, roofZ1);
        uvs.push(u, 0, u, 1);
        if (i < segs) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, b, d, a, d, c);
        }
      }
      const canopyGeo = new THREE.BufferGeometry();
      canopyGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      canopyGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      canopyGeo.setIndex(idx);
      canopyGeo.computeVertexNormals();
      const canopyMesh = new THREE.Mesh(canopyGeo, m.porchCanopy);
      canopyMesh.castShadow = false;
      canopyMesh.receiveShadow = true;
      g.add(canopyMesh);

      // 3. 仅保留前檐沿单圈暖黄色小串灯（细金灯线＋11 颗柔光小灯泡沿微拱前檐，z=3.875 离前缘留 0.025）
      const bulbPts: [number, number, number][] = [];
      const wirePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const s = (i / 20) * 2 - 1;
        const wx = porchCx + s * (halfW - 0.02);
        const wy = ySide + (yPeakBody - ySide) * (1 - s * s) - 0.012;
        wirePts.push(new THREE.Vector3(wx, wy, zFront + 0.022));
      }
      const wireCurve = new THREE.CatmullRomCurve3(wirePts);
      const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 24, 0.008, 6, false), m.brassMatte);
      wireMesh.castShadow = false;
      g.add(wireMesh);
      for (let i = 0; i < 11; i++) {
        const s = (i / 10) * 2 - 1;
        const bx = porchCx + s * (halfW - 0.04);
        const by = ySide + (yPeakBody - ySide) * (1 - s * s) - 0.028;
        bulbPts.push([bx, by, zFront + 0.028]);
      }
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.032, 8, 6), m.lampWarm, bulbPts.length);
      const m4 = new THREE.Matrix4();
      bulbPts.forEach((p, i) => {
        m4.makeTranslation(p[0], p[1], p[2]);
        bulbs.setMatrixAt(i, m4);
      });
      bulbs.castShadow = false;
      bulbs.receiveShadow = false;
      g.add(bulbs);
    }

    // 删正面 1F 左窗后墙边点缀：一盆小绿植（奶油白陶盆＋薄荷绿叶丛，落南侧绿地 y=0，避开 z≥3.6 入户汀步）
    g.add(cyl(0.09, 0.07, 0.14, m.windowTrim, -0.7, 0.07, 3.25, 10));
    g.add(cyl(0.075, 0.075, 0.02, m.walnut, -0.7, 0.145, 3.25, 10));
    for (const [dx, dy, dz, r] of [[0, 0.24, 0, 0.11], [-0.07, 0.19, 0.03, 0.08], [0.07, 0.2, -0.02, 0.085]] as const) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m.mintLeaf);
      leaf.position.set(-0.7 + dx, dy, 3.25 + dz);
      leaf.castShadow = false;
      g.add(leaf);
    }

    // 西棚格栅平棚：x -5.12~-3.675 × z -2.90~+0.40，顶 y=2.85；22 根横向白木条
    const slatGeo = new THREE.BoxGeometry(1.405, 0.05, 0.12);
    const slats = new THREE.InstancedMesh(slatGeo, m.trim, 22);
    {
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 22; i++) {
        const z = -2.9 + 0.075 + i * 0.15;
        m4.makeTranslation(-4.4175, 2.85, z);
        slats.setMatrixAt(i, m4);
      }
    }
    slats.castShadow = false; // P1-5：西棚格栅 22 根 0.05 薄条关投影，消条纹阴影闪烁
    g.add(slats);
    // 纵梁西挑 0.12H 至 x=-5.12 包奶油白封檐板；东梁外移至 x=-3.715（贴 1F 西墙外皮 -3.675 不穿墙）
    g.add(box(0.08, 0.12, 3.3, m.trim, -5.12, 2.79, -1.25));
    g.add(box(0.08, 0.12, 3.3, m.trim, -3.715, 2.79, -1.25));
    // 外侧 3 根 0.10×0.10 白方柱 x=-4.95（坐于侧廊柱脚顶 y=0.53、止于格栅底 y=2.825，零共面重叠）
    for (const z of [-2.85, -1.25, 0.35]) {
      g.add(box(0.1, 2.295, 0.1, m.trim, -4.95, 1.6775, z));
      g.add(box(0.16, 0.08, 0.16, m.trim, -4.95, 0.49, z));
      // M5 柱顶简化斜撑：西向撑至封檐梁＋纵向撑至棚内侧（25°，顶端抵 y=2.85 棚面）
      const braceW = box(0.05, 0.4, 0.05, m.trim, -5.035, 2.67, z);
      braceW.rotation.z = 0.44;
      g.add(braceW);
      const leanSouth = z < -1;
      const braceZ = box(0.05, 0.4, 0.05, m.trim, -4.95, 2.67, z + (leanSouth ? 0.085 : -0.085));
      braceZ.rotation.x = leanSouth ? 0.44 : -0.44;
      g.add(braceZ);
    }
    // 南端过渡柱（贴墙外皮 x -3.775~-3.675，顶止于东纵梁底 y=2.73，消 y=2.85 共面）
    g.add(box(0.1, 2.28, 0.1, m.trim, -3.725, 1.59, 0.4));

    // 西棚玫瑰藤已删（主人~嫌丑）：原 3 根竖杆藤（x=-5.03，缠北／中／南柱）＋18 朵花已整段拿掉，棚柱与顶梁横藤保留。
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

    // 喷泉水塘（放回）：圆形 Ø2.0H（缩小 20%，r=1.0），中心 (-3.35, 5.55) 左草坪居中；
    // 弧形步道已改道走左草坪北边让开水池。中央微缩法式双层石雕叠水喷泉（4 件石雕合批 1 网格省 Draw call）
    {
      const fp = LAYOUT.fountain;
      const basin = cyl(fp.r, fp.r, 0.18, m.stone, fp.cx, 0.09, fp.cz, 32);
      basin.castShadow = false;
      g.add(basin);
      const water = cyl(fp.r - 0.15, fp.r - 0.15, 0.04, m.water, fp.cx, 0.18, fp.cz, 32); // 水面顶 y=0.20，高出石池顶 0.18 防 z-fighting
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
      g.add(fountain);
    }

    // 西翼 1F 北墙墙脚花境（v13）：封实奶油墙（x -3.6~0）北侧墙脚
    // 一条低花境，石边收口＋深灰绿叶丛＋粉蔷薇，与墙面石膏线框/
    // 暖光壁灯成套；不挡汀步北段（z≈-4.5 一线）。
    {
      g.add(box(3.425, 0.12, 0.06, m.stoneCap, -1.8625, 0.06, -3.44));
      g.add(box(3.425, 0.08, 0.34, m.leaf, -1.8625, 0.04, -3.24));
      const leafPts: [number, number, number][] = [];
      const bloomPts: [number, number, number][] = [];
      for (let i = 0; i < 9; i++) {
        const x = -3.38 + i * 0.38;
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

    // 茶室改造第 4 步：茶室东墙墙脚花境（北墙花境同款，沿东墙外立面 z -5.0~-3.2）：
    // 石边收口（外沿）＋深灰绿叶丛＋粉蔷薇，柔化东墙硬墙角；贴草坪，离基座东沿 0.03
    {
      g.add(box(0.06, 0.12, 1.8, m.stoneCap, 4.15, 0.06, -4.1));
      g.add(box(0.34, 0.08, 1.8, m.leaf, 3.95, 0.04, -4.1));
      const leafPts: [number, number, number][] = [];
      const bloomPts: [number, number, number][] = [];
      for (let i = 0; i < 5; i++) {
        const z = -4.9 + i * 0.4;
        leafPts.push([3.95, 0.16, z]);
        bloomPts.push([3.85, 0.26, z - 0.06], [4.05, 0.24, z + 0.08]);
      }
      const m4 = new THREE.Matrix4();
      const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 6, 4), m.leaf, leafPts.length);
      leafPts.forEach((p, i) => {
        m4.makeScale(1, 0.7, 1.25);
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
          // 柱身坐于侧廊柱脚顶 y=0.53 至主梁底 y=1.95，消柱脚底面 y=0 共面
          g.add(box(0.09, 1.87, 0.09, m.trim, x, 1.015, z));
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
      // v19 P2-2：四柱攀援藤蔓＋顶梁横藤＋丰盈绿叶丛与粉白蔷薇花簇，增强北侧花架包裹感
      roseVine(g, m,
        [
          [-2.66, 0.98, -6.65, 1.92], [-2.66, 0.98, -5.95, 1.92],
          [-0.94, 0.98, -6.65, 1.92], [-0.94, 0.98, -5.95, 1.92],
        ],
        [
          [-2.66, 0.55, -6.68], [-2.66, 1.05, -6.60], [-2.66, 1.55, -6.68], [-2.62, 1.92, -6.64],
          [-2.66, 0.62, -5.98], [-2.66, 1.12, -5.91], [-2.66, 1.62, -5.98], [-2.62, 1.92, -5.96],
          [-0.94, 0.68, -6.62], [-0.94, 1.25, -6.68], [-0.94, 1.72, -6.62],
          [-0.94, 0.78, -5.92], [-0.94, 1.38, -5.98], [-0.94, 1.78, -5.94],
        ]);
      // 顶部两道横藤＋丰盈绿叶丛与粉白花簇覆顶
      for (const z of [-6.65, -5.95]) {
        const hVine = cyl(0.026, 0.026, 1.82, m.leaf, -1.8, 2.04, z, 7);
        hVine.rotation.z = Math.PI / 2;
        hVine.castShadow = false;
        g.add(hVine);
      }
      {
        const canopyLeafPts: [number, number, number, number, number][] = [
          [-2.55, 2.09, -6.62, 1.35, 0.75], [-2.18, 2.11, -6.58, 1.45, 0.78],
          [-1.78, 2.10, -6.64, 1.4, 0.76], [-1.38, 2.11, -6.59, 1.45, 0.78],
          [-1.02, 2.08, -6.63, 1.3, 0.74],
          [-2.52, 2.09, -5.98, 1.35, 0.75], [-2.12, 2.10, -5.94, 1.4, 0.78],
          [-1.70, 2.11, -6.00, 1.45, 0.76], [-1.28, 2.09, -5.95, 1.35, 0.75],
          [-0.98, 2.08, -5.98, 1.25, 0.74],
          [-2.35, 2.10, -6.30, 1.3, 0.72], [-1.80, 2.11, -6.28, 1.4, 0.74],
          [-1.25, 2.09, -6.32, 1.3, 0.72],
        ];
        const m4 = new THREE.Matrix4();
        const canopyLeaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.145, 7, 5), m.leaf, canopyLeafPts.length);
        canopyLeafPts.forEach(([x, y, z, sx, sy], i) => {
          m4.makeScale(sx, sy, 1.1);
          m4.setPosition(x, y, z);
          canopyLeaves.setMatrixAt(i, m4);
        });
        canopyLeaves.castShadow = false;
        g.add(canopyLeaves);

        const pinkBlooms: [number, number, number][] = [
          [-2.48, 2.16, -6.64], [-2.05, 2.18, -6.56], [-1.62, 2.17, -6.65], [-1.15, 2.16, -6.58],
          [-2.42, 2.16, -5.94], [-1.92, 2.18, -5.99], [-1.42, 2.16, -5.93], [-1.05, 2.15, -6.00],
          [-2.25, 2.16, -6.32], [-1.72, 2.17, -6.26],
        ];
        const whiteBlooms: [number, number, number][] = [
          [-2.28, 2.17, -6.60], [-1.82, 2.18, -6.61], [-1.35, 2.17, -6.62],
          [-2.18, 2.17, -5.96], [-1.66, 2.17, -5.95], [-1.22, 2.16, -5.98],
          [-1.45, 2.16, -6.30],
        ];
        const pInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.056, 6, 4), m.shutterPink, pinkBlooms.length);
        pinkBlooms.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); pInst.setMatrixAt(i, m4); });
        pInst.castShadow = false;
        g.add(pInst);
        const wInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.048, 6, 4), m.windowTrim, whiteBlooms.length);
        whiteBlooms.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); wInst.setMatrixAt(i, m4); });
        wInst.castShadow = false;
        g.add(wInst);
      }
    }

    // 汀步已全部移除（前院地面重构）：原 50 块环线汀步（环线 48＋主轴 2）动线混乱，
    // 由笔直入户主道＋弧形窄步道替代；前院及全院不再保留零碎踏步。
  }
  return G;
}
