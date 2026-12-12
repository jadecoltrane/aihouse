import * as THREE from "three";
import { FLOOR_Y, LAYOUT } from "./villaConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 鸟笼电梯（风格 S0-1）：井道三层统一 x 0.45~1.35 × z -2.60~-1.35，不挪不缩。
 * 1F/2F 南开、3F 东开；井道按层分段建组，单层视图只显示本层井段。
 * 法式化＋去脚手架（Gemini 最推荐方案）：四角主柱 0.07 立骨（柱脚坐落
 * 楼板面、柱头收口），独立材质 m.elevatorTrim 夜景微暖自发光；北侧导轨
 * 收回井道内（z=-2.55，浅香槟金细轨），删全部外挂横拉杆，不再穿楼板、
 * 3F 完整通到 7.15（勘误 B3 从根源消除）；3F 顶两级矩形法式阶梯檐冠，
 * 总顶止于 7.15（P1-8）；腰线避让厅门侧、金斜条压回门腰以下。
 * 全井道 castShadow=false，斜纹阴影不投进花房。结构/坐标不变。
 */
export function buildElevator(m: Materials): GroupMap {
  const G: GroupMap = {};
  const el = LAYOUT.elevator;
  const cx = (el.x0 + el.x1) / 2; // 0.90
  const cz = (el.z0 + el.z1) / 2; // -1.975
  const w = el.x1 - el.x0; // 0.90
  const d = el.z1 - el.z0; // 1.25

  const floors = [
    { name: "elevator_f1", y0: FLOOR_Y.f1, y1: FLOOR_Y.f2 },
    { name: "elevator_f2", y0: FLOOR_Y.f2, y1: FLOOR_Y.f3 },
    { name: "elevator_f3", y0: FLOOR_Y.f3, y1: 7.15 },
  ];
  for (const f of floors) {
    const g = new THREE.Group();
    g.name = f.name;
    g.position.y = f.y0;
    g.userData = { fullH: f.y1 - f.y0, baseY: f.y0, segment: true };
    G[f.name] = g;
    const h = f.y1 - f.y0;
    const isF3 = f.name === "elevator_f3";
    // 四角主柱 0.07×0.07 立骨（坐于柱脚顶 0.05 至柱头底 capitalTop-0.04，与柱脚/柱头/顶框零共面重叠）
    const capitalTop = isF3 ? 1.52 : h - 0.035;
    const pillarH = capitalTop - 0.09;
    for (const [x, z] of [
      [el.x0, el.z0], [el.x1, el.z0], [el.x0, el.z1], [el.x1, el.z1],
    ] as const) {
      g.add(box(0.07, pillarH, 0.07, m.elevatorTrim, x, 0.05 + pillarH / 2, z));
      g.add(box(0.11, 0.05, 0.11, m.elevatorTrim, x, 0.025, z));
      g.add(box(0.1, 0.04, 0.1, m.elevatorTrim, x, capitalTop - 0.02, z));
    }
    // 横档净长止于两侧柱身内缘，不在四角重复绘制水平面。
    // 腰线 0.03（rel 0.35），避让厅门侧：1F/2F 南开只做北/西/东，
    // 3F 东开只做北/西/南；门侧由厅门腰横档同高闭环。
    g.add(box(w - 0.07, 0.03, 0.03, m.elevatorTrim, cx, 0.35, el.z0)); // 北
    g.add(box(0.03, 0.03, d - 0.07, m.elevatorTrim, el.x0, 0.35, cz)); // 西
    if (isF3) {
      g.add(box(w - 0.07, 0.03, 0.03, m.elevatorTrim, cx, 0.35, el.z1)); // 南
    } else {
      g.add(box(0.03, 0.03, d - 0.07, m.elevatorTrim, el.x1, 0.35, cz)); // 东
    }
    // 腰上全透玻璃（四面，独立电梯玻璃材质，P1-14）
    const glassS = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.35), m.glassElevator);
    glassS.position.set(cx, 0.35 + (h - 0.35) / 2, el.z1);
    glassS.renderOrder = 12;
    glassS.userData.glassLayer = "elevator";
    g.add(glassS);
    const glassN = new THREE.Mesh(new THREE.PlaneGeometry(w, h - 0.35), m.glassElevator);
    glassN.position.set(cx, 0.35 + (h - 0.35) / 2, el.z0);
    glassN.rotation.y = Math.PI;
    glassN.renderOrder = 12;
    glassN.userData.glassLayer = "elevator";
    g.add(glassN);
    const glassE = new THREE.Mesh(new THREE.PlaneGeometry(d, h - 0.35), m.glassElevator);
    glassE.rotation.y = Math.PI / 2;
    glassE.position.set(el.x1, 0.35 + (h - 0.35) / 2, cz);
    glassE.renderOrder = 12;
    glassE.userData.glassLayer = "elevator";
    g.add(glassE);
    const glassW = new THREE.Mesh(new THREE.PlaneGeometry(d, h - 0.35), m.glassElevator);
    glassW.rotation.y = -Math.PI / 2;
    glassW.position.set(el.x0, 0.35 + (h - 0.35) / 2, cz);
    glassW.renderOrder = 12;
    glassW.userData.glassLayer = "elevator";
    g.add(glassW);
    // 顶框 0.03（3F 由檐冠收口，不再叠一层埋进冠内的框）
    if (!isF3) {
      g.add(box(w + 0.03, 0.03, 0.03, m.elevatorTrim, cx, h - 0.02, el.z1));
      g.add(box(w + 0.03, 0.03, 0.03, m.elevatorTrim, cx, h - 0.02, el.z0));
      g.add(box(0.03, 0.03, d - 0.07, m.elevatorTrim, el.x0, h - 0.02, cz));
      g.add(box(0.03, 0.03, d - 0.07, m.elevatorTrim, el.x1, h - 0.02, cz));
    }
  }

  // 厅门：边框/中缝 0.03，每扇腰下 2 根 0.02 浅金斜条压在
  // rel 0.02~0.35 内，rel 0.35 门腰横档与腰线齐平闭环。
  const latticeSouth = (g: THREE.Group, doorW: number, doorH: number) => {
    const cols = 2;
    const cw = doorW / cols;
    const diagLen = Math.hypot(cw, 0.33);
    const diagAng = Math.atan2(cw, 0.33);
    for (let c = 0; c < cols; c++) {
      const px = cx - doorW / 2 + cw * (c + 0.5);
      for (const sgn of [-1, 1]) {
        const bar = box(0.02, diagLen, 0.02, m.gold, px, 0.185, el.z1 + 0.01);
        bar.rotation.z = sgn * diagAng;
        g.add(bar);
      }
    }
    // 边框＋中缝＋分跨横档（横档净跨夹在竖挺之间，消除十字交叉前后共面）
    for (const fx of [cx - doorW / 2, cx, cx + doorW / 2]) {
      g.add(box(0.03, doorH, 0.03, m.elevatorTrim, fx, doorH / 2, el.z1 + 0.01));
    }
    const paneW = doorW / 2 - 0.03;
    for (const fy of [0.02, 0.35, doorH - 0.02]) {
      for (const sgn of [-1, 1]) {
        g.add(box(paneW, 0.03, 0.03, m.elevatorTrim, cx + sgn * (doorW / 4), fy, el.z1 + 0.01));
      }
    }
  };
  // 1F/2F 南开（z=-1.35，净宽 0.70H）
  for (const name of ["elevator_f1", "elevator_f2"] as const) {
    const g = G[name]!;
    latticeSouth(g, 0.7, 1.85);
    // 法式微拱门楣饰框
    g.add(box(0.8, 0.08, 0.05, m.elevatorTrim, 0.9, 1.9, el.z1 + 0.01));
  }
  // 3F 东开（x=1.35，净宽 0.75H）。P1-8：3F 井段净高仅 1.60H，
  // 门高 1.50H、门楣中心 rel 1.55（顶 7.14H ≤7.15），不捅主西坡。
  {
    const g = G.elevator_f3!;
    const doorW = 0.75, doorH = 1.5, cols = 2;
    const cw = doorW / cols;
    const diagLen = Math.hypot(cw, 0.33);
    const diagAng = Math.atan2(cw, 0.33);
    for (let c = 0; c < cols; c++) {
      const pz = cz - doorW / 2 + cw * (c + 0.5);
      for (const sgn of [-1, 1]) {
        const bar = box(0.02, diagLen, 0.02, m.gold, el.x1 + 0.01, 0.185, pz);
        bar.rotation.x = sgn * diagAng;
        g.add(bar);
      }
    }
    for (const fz of [cz - doorW / 2, cz, cz + doorW / 2]) {
      g.add(box(0.03, doorH, 0.03, m.elevatorTrim, el.x1 + 0.01, doorH / 2, fz));
    }
    const paneW3 = doorW / 2 - 0.03;
    for (const fy of [0.02, 0.35, doorH - 0.02]) {
      for (const sgn of [-1, 1]) {
        g.add(box(0.03, 0.03, paneW3, m.elevatorTrim, el.x1 + 0.01, fy, cz + sgn * (doorW / 4)));
      }
    }
    g.add(box(0.05, 0.08, 0.85, m.elevatorTrim, el.x1 + 0.01, 1.55, -1.975));
  }

  // 北侧导轨收回井道内：2 根 0.03 浅香槟金细轨 z=-2.55、x=0.70/1.10
  // （距角柱 0.25），落入老虎窗范围及楼板洞口内，不穿楼板；
  // 无外挂横拉杆，3F 止于檐冠底面 y=7.07。
  for (const f of floors) {
    const g = G[f.name]!;
    const h = f.y1 - f.y0 - (f.name === "elevator_f3" ? 0.08 : 0);
    for (const rx of [0.7, 1.1]) {
      g.add(box(0.03, h, 0.03, m.gold, rx, h / 2, -2.55));
    }
  }

  // 轿厢（1F 井段内）：立柱 0.03 内收至 ±0.37/±0.55，与 0.07 角柱
  // 留净缝，不再紧贴成双柱重影。奶油白框架（无重复玻璃壁）。
  {
    const g = G.elevator_f1!;
    const car = new THREE.Group();
    car.position.set(cx, 0, cz);
    for (const [x, z] of [[-0.37, -0.55], [0.37, -0.55], [-0.37, 0.55], [0.37, 0.55]] as const) {
      // 轿厢立柱夹在底板顶 0.06 与顶框底 1.84 之间，消 y=0/1.90 精确共面
      car.add(box(0.03, 1.78, 0.03, m.elevatorTrim, x, 0.95, z));
    }
    car.add(box(0.85, 0.06, 1.2, m.elevatorTrim, 0, 0.03, 0)); // 底板
    car.add(box(0.85, 0.06, 1.2, m.elevatorTrim, 0, 1.87, 0)); // 顶框
    car.add(box(0.85, 0.05, 0.05, m.elevatorTrim, 0, 0.35, 0.55));
    car.add(box(0.85, 0.05, 0.05, m.elevatorTrim, 0, 0.35, -0.55));
    // 轿厢不再装重复玻璃（井道四面玻璃已够，叠两层只增雾感）
    g.add(car);
  }

  // 3F 两级矩形法式阶梯檐冠（删圆形檐冠）：下级收口冠框
  // 0.96×0.04×1.31（rel 1.54，y 7.07~7.11）压住 4 根角柱，
  // 上级内收顶盖 0.80×0.04×1.15（rel 1.58，总顶 7.15，P1-8）；
  // 2700K 暖灯 r 0.11、高 0.03，镶在 rel 1.51 底面中央。
  {
    const g = G.elevator_f3!;
    g.add(box(0.96, 0.04, 1.31, m.elevatorTrim, cx, 1.54, cz));
    g.add(box(0.8, 0.04, 1.15, m.elevatorTrim, cx, 1.58, cz));
    g.add(cyl(0.11, 0.11, 0.03, m.lampElevatorCrown, cx, 1.51, cz, 16)); // 独立材质，夜里 0.7，不跟壁灯共用 lampWarm
  }

  // 井道总组（永不压矮；单层视图由 views.ts 按段显隐）
  const shaft = new THREE.Group();
  shaft.name = "elevator_shaft";
  shaft.userData = { fullH: 1, baseY: 0, neverCut: true };
  shaft.add(G.elevator_f1!, G.elevator_f2!, G.elevator_f3!);
  // 全井道不投阴影：一处统一关，合批时桶内无 castShadow=true 可覆回，
  // 斜条/骨架的斜纹阴影不再投进花房
  shaft.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = false;
  });
  G.elevator_shaft = shaft;
  return G;
}
