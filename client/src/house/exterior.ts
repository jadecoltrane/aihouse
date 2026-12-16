import { buildMalibuNeighborhood } from "./malibu";
import {buildEastCoastBench} from "./eastCoastBench";
import * as THREE from "three";
import { box, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 外观：延伸石巷、邻里远景和保留的微缩基座（唯一视图）。
 * 西南象限（x < -6.8, z > +5.0）严禁放高度 ＞0.6H 的树/墙/邻屋
 * （默认观赏主视角在西南象限朝东北望）。
 */
export function buildExterior(m: Materials): GroupMap {
  const G = {} as GroupMap;

  // 托盘组：核桃木托盘外框＋两级倒角框（由 courtyard 移入；底面平地留在 courtyard 共享）
  const trayGroup = new THREE.Group();
  trayGroup.name = "exterior_tray";
  trayGroup.userData = { fullH: 1, baseY: 0 };
  trayGroup.add(box(12.8, 0.08, 15.0, m.walnut, -0.55, -0.06, 0.15)); // 外框顶面 y=-0.02，低于庭院托盘顶面 0 防 z-fighting
  trayGroup.add(box(12.65, 0.08, 14.85, m.wood, -0.55, -0.05, 0.15, false)); // P0-1：二级木框下沉 0.03，顶面 +0.02→-0.01，与草坪/铺装顶 +0.025 拉开 0.035H，关投影
  G.exterior_tray = trayGroup;

  G.exterior_neighborhood = buildMalibuNeighborhood();
  G.exterior_neighborhood.add(buildEastCoastBench(m));

  // Scene.background supplies the daylight palette; the miniature no longer
  // needs a low-contrast sky dome or an opaque repeating skyline cylinder.

  return G;
}
