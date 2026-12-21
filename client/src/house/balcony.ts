import * as THREE from "three";
import { box, cyl, type Materials } from "./materials";

/** South balcony center also locates the matching glazed doorway. */
export const SOUTH_BALCONY = {x:2.35,z:2.9,guardRadius:.78} as const;

/** v17 法式圆润细圆柱竖栏：替代单薄铁丝感方条，用于 2F 阳台护栏。 */
export function roundBalusterMesh(
  positions: [number, number, number][], h: number, mat: THREE.Material,
  radius = 0.016,
): THREE.InstancedMesh {
  const geo = new THREE.CylinderGeometry(radius, radius, h, 8);
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1] + h / 2, p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  inst.receiveShadow = true;
  return inst;
}

/** The walkable platform, tread and safety guard stay when the style kit is hidden. */
export function addSouthBalcony(g:THREE.Group,m:Materials,decor=true,lights=true) {
  const {x,z,guardRadius}=SOUTH_BALCONY;
  // 东南法式半圆阳台：洁净瓷白阶梯雕花底座（告别棕色厚底），上层微嵌奶油石踏面，整体融入奶油白立面
  // One instanced arc, one bulb at each station; no duplicated segment
  // endpoints and no lamps floating beyond the balcony moulding.
  if(decor && lights){
    const count=21,beads=new THREE.InstancedMesh(new THREE.SphereGeometry(.022,6,4),m.lampWarm,count);
    const halos=new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.17),m.halo,count);
    const matrix=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),scale=new THREE.Vector3(1,1,1);
    for(let i=0;i<count;i++){
      const a=-Math.PI/2+.045+(Math.PI-.09)*i/(count-1);
      p.set(x+.815*Math.sin(a),.075,z+.815*Math.cos(a));
      beads.setMatrixAt(i,matrix.makeTranslation(p.x,p.y,p.z));
      p.x+=.027*Math.sin(a);p.z+=.027*Math.cos(a);
      q.setFromAxisAngle(new THREE.Vector3(0,1,0),a);
      halos.setMatrixAt(i,matrix.compose(p,q,scale));
    }
    beads.name="facade_fairy_beads";halos.name="facade_fairy_halos";
    beads.castShadow=beads.receiveShadow=halos.castShadow=halos.receiveShadow=false;
    halos.renderOrder=13;beads.userData.skipVillaPicking=halos.userData.skipVillaPicking=true;
    g.add(beads,halos);
  }
  const se = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.78, 0.082, 24, 1, false, -Math.PI / 2, Math.PI), m.windowTrim);
  se.position.set(x, 0.058, z);
  se.castShadow = true; se.receiveShadow = true;
  se.name="south_balcony_slab"; g.add(se);
  if(decor){
    const seCornice = new THREE.Mesh(new THREE.CylinderGeometry(0.825, 0.815, 0.024, 24, 1, false, -Math.PI / 2, Math.PI), m.windowTrim);
    seCornice.position.set(x, 0.098, z);
    seCornice.castShadow = false; seCornice.receiveShadow = true;
    seCornice.name="south_balcony_cornice";g.add(seCornice);
    const seSoffit = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.68, 0.036, 24, 1, false, -Math.PI / 2, Math.PI), m.windowTrim);
    seSoffit.position.set(x, 0.002, z);
    seSoffit.castShadow = false; seSoffit.receiveShadow = true;
    g.add(seSoffit);
  }
  const sePad = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), m.stoneCap);
  sePad.position.set(x, 0.111, z);
  sePad.castShadow = false; sePad.receiveShadow = true;
  sePad.name="south_balcony_tread"; g.add(sePad);
  // 精致巴黎风弧形护栏：14 根纤细瓷白立柱＋细浅香槟金双横栏＋精致菱形雕花腰带（去掉粗笨椭圆和大粉球）
  const seCount = 14;
  const sePos: [number, number, number][] = [];
  const seMid: [number, number, number][] = [];
  for (let i = 0; i <= seCount; i++) {
    const a = -Math.PI / 2 + (i / seCount) * Math.PI;
    sePos.push([x + guardRadius * Math.sin(a), 0.13, z + guardRadius * Math.cos(a)]);
    if (i < seCount) {
      const am = -Math.PI / 2 + ((i + 0.5) / seCount) * Math.PI;
      seMid.push([x + guardRadius * Math.sin(am), 0.70, z + guardRadius * Math.cos(am)]);
    }
  }
  g.add(roundBalusterMesh(sePos, 0.70, m.windowTrim, 0.0115));
  const cm4 = new THREE.Matrix4();
  if(decor){
    // 立柱中段精致浅金小圆环装饰
    const collarGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.022, 8);
    const collars = new THREE.InstancedMesh(collarGeo, m.gold, sePos.length);
    sePos.forEach((p, i) => { cm4.makeTranslation(p[0], 0.43, p[2]); collars.setMatrixAt(i, cm4); });
    collars.castShadow = false;
    g.add(collars);
  }
  // 两端贴墙修长法式端柱＋小金顶珠
  for (const postX of [x-guardRadius,x+guardRadius]) {
    const post = cyl(0.024, 0.026, 0.73, m.windowTrim, postX, 0.485, z, 10);
    post.castShadow = false;
    post.name="south_balcony_guard_post";
    g.add(post);
    if(decor){
      const cap=new THREE.Mesh(new THREE.SphereGeometry(.022,8,6),m.gold);
      cap.position.set(postX,.865,z);g.add(cap);
    }
  }
  // 纤细雅致瓷白顶扶手＋双细浅香槟金饰线＋底栏
  const seRail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.026, 10, 32, Math.PI), m.windowTrim);
  seRail.rotation.x = Math.PI / 2;
  seRail.position.set(x, 0.835, z);
  seRail.castShadow = false;
  seRail.name="south_balcony_guard_top"; g.add(seRail);
  if(decor) for (const fy of [0.745, 0.655]) {
    const frieze = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.009, 6, 30, Math.PI), m.gold);
    frieze.rotation.x = Math.PI / 2;
    frieze.position.set(x, fy, z);
    frieze.castShadow = false;
    g.add(frieze);
  }
  const seBotRail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.018, 8, 28, Math.PI), m.windowTrim);
  seBotRail.rotation.x = Math.PI / 2;
  seBotRail.position.set(x, 0.145, z);
  seBotRail.castShadow = false;
  seBotRail.name="south_balcony_guard_base"; g.add(seBotRail);
  if(decor){
    // 顶带精致浅金菱形花饰（纤巧通透，绝不抢眼）
    const diamondGeo = new THREE.OctahedronGeometry(0.024, 0);
    const diamonds = new THREE.InstancedMesh(diamondGeo, m.gold, seMid.length);
    seMid.forEach((p, i) => {
      cm4.makeScale(0.95, 1.35, 0.55);
      cm4.setPosition(p[0], p[1], p[2]);
      diamonds.setMatrixAt(i, cm4);
    });
    diamonds.castShadow = false;
    diamonds.name="south_balcony_diamonds";g.add(diamonds);
    // 瓷白细弧线托边＋精致端托块
    const seBracket = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.016, 8, 28, Math.PI), m.windowTrim);
    seBracket.rotation.x = Math.PI / 2;
    seBracket.position.set(x, -0.008, z);
    seBracket.castShadow = false;
    g.add(seBracket);
    for (const postX of [x-guardRadius,x+guardRadius]) g.add(box(0.048, 0.072, 0.048, m.windowTrim, postX, 0.005, z, false));
  }
}
