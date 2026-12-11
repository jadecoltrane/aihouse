import * as THREE from "three";
import { box, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 外观：木托盘＋虚化远景穹顶（唯一视图，不再有街景/托盘切换）。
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

  // 远景：半径 50H 渐变天空球＋欧式屋顶剪影环带（R=42~55H），虚化显示
  (m.skyline as THREE.MeshBasicMaterial).opacity = 0.35;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), m.sky);
  sky.name = "sky_dome";
  sky.renderOrder = -10;
  const skyline = new THREE.Mesh(new THREE.CylinderGeometry(48, 48, 9, 48, 1, true), m.skyline);
  skyline.position.y = 4.5;
  skyline.renderOrder = -9;
  const vista = new THREE.Group();
  vista.name = "exterior_vista";
  vista.userData = { fullH: 1, baseY: 0 };
  vista.add(sky, skyline);
  G.exterior_vista = vista;

  return G;
}
