import { plant, type PlantForm } from "./botanical";
import { createCollection, collectionOutdoorChair, type MemberFinish } from "./collectionPieces";
import * as THREE from "three";
import { cyl, type Materials } from "./materials";
import { FURNITURE_COLORS, SEAT_HEIGHTS, seatsOf, seatRotation } from "./furnitureConfig";
import type { GroupMap } from "./shell";

/**
 * 庭院精装与法式花园（furn_courtyard）：
 * 参考 IMG_0316 2.JPG 的轻盈繁花庭院——
 * - 4 棵纤细枝干繁花树（InstancedMesh 微缩花簇＋橄榄小叶，告别臃肿大圆球）
 * - 右侧硬质平台法式粉白条纹遮阳伞＋雕花茶桌＋4 把蝴蝶结软垫餐椅＋双层甜品架
 * - 门廊保留少量法式圆冠；院门与草坪用叶形和高度不同的植物
 * 全件植物与小装饰 castShadow = false，平行面间距 ≥ 0.028 严守防闪门禁。
 */
export function buildCourtyardDecor(m: Materials, fullCollection = false): { groups: GroupMap; extraMaterials: THREE.Material[] } {
  const G: GroupMap = {};
  const g = new THREE.Group();
  g.name = "furn_courtyard";
  g.userData = { fullH: 1, baseY: 0 };
  G.furn_courtyard = g;

  const extraMaterials: THREE.Material[] = [];
  const collection = fullCollection ? createCollection(extraMaterials) : undefined;
  const mkMat = (color: number, roughness = 0.82, metalness = 0.0) => {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    extraMaterials.push(mat);
    return mat;
  };

  const barkMat = mkMat(FURNITURE_COLORS.walnutSoft, 0.9);
  const blossomCream = mkMat(0xfff5ee, 0.85);
  const blossomPink = mkMat(0xf4becb, 0.85);
  const leafOlive = mkMat(FURNITURE_COLORS.oliveLeaf, 0.88);
  const leafMint = mkMat(FURNITURE_COLORS.mintFoliage, 0.88);
  const lavenderBloom = mkMat(0x9376ae), irisBloom = mkMat(0x788bb6);
  const urnStone = mkMat(0xf3eadc, 0.8);
  const cushionPink = mkMat(FURNITURE_COLORS.blushPink, 0.85);
  const cakeGold = mkMat(FURNITURE_COLORS.brassAntique, 0.4, 0.25);

  /* ---------- 1. 4 棵纤细法式繁花庭院树（InstancedMesh 细腻花枝） ---------- */
  const addInstancedSpheres = (
    pts: [number, number, number, number][],
    r: number,
    mat: THREE.Material,
    parent = g,
  ) => {
    if (!pts.length) return;
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 7, 5), mat, pts.length);
    const m4 = new THREE.Matrix4();
    pts.forEach(([x, y, z, sc], i) => {
      m4.makeScale(sc * 1.1, sc * 0.82, sc * 1.05);
      m4.setPosition(x, y, z);
      im.setMatrixAt(i, m4);
    });
    im.castShadow = false;
    im.receiveShadow = true;
    parent.add(im);
  };
  const treeSpecs = [
    { x: -5.15, z: -5.55, scale: 1, h: 2.35, r: 0.95, seed: 11 },
    { x: 4.55, z: -5.95, scale: 0.86, h: 2.15, r: 0.85, seed: 23 },
    { x: -5.42, z: 5.95, scale: 1.04, h: 2.25, r: 0.9, seed: 37 },
    { x: 4.93, z: 6.42, scale: 0.48, h: 2.05, r: 0.8, seed: 53 },
  ];
  for (const t of treeSpecs) {
    const tree = new THREE.Group();
    tree.position.set(t.x, 0, t.z);
    tree.scale.setScalar(t.scale);
    if (t.seed === 23 || t.seed === 53) { tree.scale.x *= .91; tree.scale.z *= .91; }
    g.add(tree);
    const creamPts: [number, number, number, number][] = [];
    const pinkPts: [number, number, number, number][] = [];
    const leafPts: [number, number, number, number][] = [];
    // 纤细主干（底部略粗，顶部自然收细）
    const trunk = cyl(0.055, 0.095, t.h * 0.56, barkMat, 0, t.h * 0.28, 0, 8);
    trunk.castShadow = true;
    tree.add(trunk);

    // 3 根分叉斜枝，撑起轻盈舒展树冠（参考 IMG_0316 2.JPG）
    const branchAngles = [0.2, 2.3, 4.35];
    const branchTips: [number, number, number][] = [[0, t.h * 0.88, 0]];
    branchAngles.forEach((ang, idx) => {
      const len = t.h * (0.34 + (idx % 2) * 0.06);
      const tilt = 0.52 + (idx % 2) * 0.1;
      const bx = Math.cos(ang) * len * Math.sin(tilt) * 0.5;
      const bz = Math.sin(ang) * len * Math.sin(tilt) * 0.5;
      const by = t.h * 0.48 + len * Math.cos(tilt) * 0.5;
      const br = cyl(0.028, 0.045, len, barkMat, bx, by, bz, 6);
      br.rotation.z = -Math.cos(ang) * tilt;
      br.rotation.x = Math.sin(ang) * tilt;
      br.castShadow = false;
      tree.add(br);
      branchTips.push([
        Math.cos(ang) * len * Math.sin(tilt),
        t.h * 0.48 + len * Math.cos(tilt),
        Math.sin(ang) * len * Math.sin(tilt),
      ]);
    });

    // 围绕树梢与分叉点散布细碎花团＋嫩绿小叶（确定性伪随机，构建稳定）
    let s = t.seed;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (const [cx, cy, cz] of branchTips) {
      for (let i = 0; i < 16; i++) {
        const a = rand() * Math.PI * 2;
        const elev = (rand() - 0.35) * Math.PI * 0.75;
        const dist = (0.10 + rand() * 0.44) * t.r;
        const px = cx + Math.cos(a) * Math.cos(elev) * dist;
        const py = cy + Math.sin(elev) * dist * 0.72 + 0.12;
        const pz = cz + Math.sin(a) * Math.cos(elev) * dist;
        const sc = 0.75 + rand() * 0.65;
        const pick = i % 3;
        if (pick === 0) creamPts.push([px, py, pz, sc]);
        else if (pick === 1) pinkPts.push([px, py, pz, sc * 0.92]);
        else leafPts.push([px, py - 0.04, pz, sc * 1.05]);
      }
    }
    // Front specimen trees read as flowering branches rather than moss balls.
    // The two rear trees keep visibly different greener silhouettes.
    const leafGeometry = new THREE.OctahedronGeometry(1);
    const leaves = new THREE.InstancedMesh(leafGeometry, leafOlive, leafPts.length);
    const q=new THREE.Quaternion(), pos=new THREE.Vector3(), size=new THREE.Vector3(), model=new THREE.Matrix4();
    for(const [i,[x,y,z,sc]] of leafPts.entries()){
      q.setFromEuler(new THREE.Euler(.28+rand()*.6,rand()*6.28,rand()*.8-.4));
      pos.set(x,y,z);size.set(.126*sc,.035*sc,.075*sc);
      leaves.setMatrixAt(i,model.compose(pos,q,size));
    }
    leaves.castShadow=false;leaves.receiveShadow=true;tree.add(leaves);
    if (t.seed === 11 || t.seed === 37){
      addInstancedSpheres(creamPts,.063,blossomCream,tree);
      addInstancedSpheres(pinkPts,.057,blossomPink,tree);
    }
    else {
      for(const [i,[cx,cy,cz]] of branchTips.entries()){
        tree.add(plant("olive",cx*.86,cy-.14,cz*.89,.58,.34,t.seed+i*33,{leaf:leafOlive,tip:leafMint}));
      }
    }
  }

  /* ---------- 2. 右侧硬质平台：粉白条纹遮阳伞＋法式下午茶桌椅 ---------- */
  {
    const cx = 3.35, cz = 5.55, yFloor = 0.05;
    // 遮阳伞石底座（y 0.05~0.12）
    const uBase = cyl(0.22, 0.25, 0.07, urnStone, cx, yFloor + 0.035, cz, 12);
    uBase.castShadow = false;
    g.add(uBase);
    if(collection){
      // Pierced metal tabletop seats the existing umbrella through a real aperture.
      const shape=new THREE.Shape();shape.absarc(0,0,.56,0,Math.PI*2);
      const hole=new THREE.Path();hole.absarc(0,0,.038,0,Math.PI*2,true);shape.holes.push(hole);
      const top=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.036,curveSegments:24,bevelEnabled:false}),collection.sage);
      top.rotation.x=-Math.PI/2;top.position.set(cx,yFloor+.484,cz);top.name="collection_garden_table";g.add(top);
      const lip=new THREE.Mesh(new THREE.TorusGeometry(.540,.014,7,32),collection.sageDark);
      lip.rotation.x=Math.PI/2;lip.position.set(cx,yFloor+.480,cz);g.add(lip);
      for(let i=0;i<4;i++){
        const a=(i+.5)*Math.PI/2,x=Math.cos(a),z=Math.sin(a);
        const path=new THREE.CatmullRomCurve3([new THREE.Vector3(cx+.364*x,yFloor+.017,cz+.364*z),
          new THREE.Vector3(cx+.337*x,yFloor+.12,cz+.337*z),new THREE.Vector3(cx+.268*x,yFloor+.32,cz+.268*z),
          new THREE.Vector3(cx+.369*x,yFloor+.494,cz+.369*z)]);
        const leg=new THREE.Mesh(new THREE.TubeGeometry(path,14,.018,8,false),collection.sageDark);g.add(leg);
        g.add(cyl(.021,.022,.018,collection.brass,cx+x*.364,yFloor+.009,cz+z*.364,9));
      }
    }else{
      // 圆餐桌（高 0.56，顶面 y = 0.61，半径 0.56）
      const tblTop = cyl(0.56, 0.56, 0.048, m.windowTrim, cx, yFloor + 0.536, cz, 20);
      tblTop.castShadow = true;
      g.add(tblTop);
      const tblApron = cyl(0.46, 0.46, 0.045, m.windowTrim, cx, yFloor + 0.49, cz, 16);
      tblApron.castShadow = false;
      g.add(tblApron);
      // 4 条法式桌腿（略内缩，避开中心伞杆）
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const leg = cyl(0.024, 0.018, 0.4675, m.windowTrim, cx + 0.36 * Math.cos(a), yFloor + 0.23375, cz + 0.36 * Math.sin(a), 8);
        leg.castShadow = false;
        g.add(leg);
      }

    }

    // 遮阳伞杆：垂直居中穿过餐桌中心 (cx, cz)（y 0.12 → 2.38）
    const pole = cyl(0.026, 0.028, 2.26, m.windowTrim, cx, yFloor + 1.20, cz, 10);
    pole.castShadow = true;
    g.add(pole);

    // 10 瓣粉白交替遮阳伞顶（带轻微弧垂与顶部圆珠）
    const panels = 10;
    const umbrellaR = 1.12;
    const apexY = yFloor + 2.36;
    const eaveY = yFloor + 1.94;
    for (let i = 0; i < panels; i++) {
      const a0 = (i / panels) * Math.PI * 2;
      const a1 = ((i + 1) / panels) * Math.PI * 2;
      const geo = new THREE.BufferGeometry();
      const verts = new Float32Array([
        cx, apexY, cz,
        cx + Math.cos(a0) * umbrellaR, eaveY, cz + Math.sin(a0) * umbrellaR,
        cx + Math.cos(a1) * umbrellaR, eaveY, cz + Math.sin(a1) * umbrellaR,
      ]);
      geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      const mat = i % 2 === 0 ? m.awningPink : m.windowTrim;
      // DoubleSide 伞瓣从下往上看也有暖色面
      const panelMat = mat.clone();
      panelMat.side = THREE.DoubleSide;
      extraMaterials.push(panelMat);
      const tri = new THREE.Mesh(geo, panelMat);
      tri.castShadow = false;
      tri.receiveShadow = true;
      g.add(tri);
    }
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cakeGold);
    finial.position.set(cx, apexY + 0.04, cz);
    finial.castShadow = false;
    g.add(finial);

    // 桌上双层点心架＋茶壶＋两只茶杯
    const tY = yFloor + (collection ? .52 : .56);
    g.add(cyl(0.14, 0.14, 0.018, urnStone, cx + 0.14, tY + 0.04, cz - 0.1, 14));
    g.add(cyl(0.09, 0.09, 0.016, urnStone, cx + 0.14, tY + 0.13, cz - 0.1, 14));
    g.add(cyl(0.012, 0.016, 0.16, cakeGold, cx + 0.14, tY + 0.085, cz - 0.1, 8));
    // 马卡龙小圆点
    for (const [dx, dz, col] of [[-0.04, 0.02, blossomPink], [0.05, -0.02, blossomCream], [0.01, 0.04, leafMint]] as const) {
      const mac = cyl(0.028, 0.028, 0.022, col, cx + 0.14 + dx, tY + 0.062, cz - 0.1 + dz, 8);
      mac.castShadow = false;
      g.add(mac);
    }
    const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), urnStone);
    teapot.position.set(cx - 0.15, tY + 0.068, cz + 0.08);
    teapot.castShadow = false;
    g.add(teapot);

    // 4 把法式圆背餐椅（环绕圆桌）
    for (const [i, slot] of seatsOf("courtyard_meeting_table").entries()) {
      if(collection){
        const tint=(["chii","gemini","gpt","grok"] as MemberFinish[])[i]!;
        const chair=collectionOutdoorChair(collection,"garden_"+tint,slot.x,slot.z,seatRotation(slot),tint);
        chair.position.y=slot.y;g.add(chair);continue;
      }
      const chair = new THREE.Group();
      chair.position.set(slot.x, slot.y, slot.z);
      chair.rotation.y = seatRotation(slot);
      const sh = SEAT_HEIGHTS.chair;
      // 座框＋粉软垫
      chair.add(cyl(0.17, 0.16, 0.036, m.windowTrim, 0, sh - 0.046, 0, 14));
      const pad = cyl(0.125, 0.125, 0.028, cushionPink, 0, sh - 0.014, 0, 14);
      pad.castShadow = false;
      chair.add(pad);
      // 4 根细腿
      for (const [lx, lz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]] as const) {
        const leg = cyl(0.016, 0.012, sh - 0.064, m.windowTrim, lx, (sh - 0.064) / 2, lz, 6);
        leg.castShadow = false;
        chair.add(leg);
      }
      // 圆拱镂空椅背
      const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 18), m.windowTrim);
      backRing.position.set(0, sh + 0.32, -0.145);
      backRing.castShadow = false;
      chair.add(backRing);
      for (const sx of [-0.12, 0.12]) {
        const post = cyl(0.014, 0.014, 0.348, m.windowTrim, sx, sh + 0.146, -0.145, 6);
        post.castShadow = false;
        chair.add(post);
      }
      g.add(chair);
    }
  }

  /* ---------- 3. 门廊保留圆冠，庭院用立叶、羽状叶和花穗 ---------- */
  for (const [i,[ux, uz, base]] of ([
    [fullCollection ? -.552 : -.05, fullCollection ? 3.64 : 3.35, fullCollection ? .025 : .45],
    [fullCollection ? 1.655 : 1.15, fullCollection ? 3.64 : 3.35, fullCollection ? .025 : .45],
    [-0.52, 6.72, 0.025], [1.62, 6.72, 0.025],
  ] as const).entries()) {
    g.add(cyl(0.16, 0.12, 0.06, urnStone, ux, base + 0.03, uz, 12));
    g.add(cyl(0.08, 0.1, 0.14, urnStone, ux, base + 0.13, uz, 12));
    g.add(cyl(0.2, 0.13, 0.16, urnStone, ux, base + 0.28, uz, 12));
    if(i<2){
      const stem = cyl(0.025,0.03,.25,barkMat,ux,base+.47,uz,6);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(.162,11,8),leafOlive);
      crown.name="botanical_clipped_accent";
      crown.scale.set(.96,1.09,.96); crown.position.set(ux,base+.65,uz);
      stem.castShadow=crown.castShadow=false;g.add(stem,crown);
    }else{
      const soil = cyl(.17,.17,.018,barkMat,ux,base+.355,uz,12);
      soil.castShadow=false;g.add(soil);
      g.add(i===2 ?
        plant("lavender",ux,base+.359,uz,.40,.54,23,{leaf:leafOlive,tip:leafMint,bloom:lavenderBloom}) :
        plant("iris",ux,base+.359,uz,.37,.51,53,{leaf:leafOlive,tip:leafMint,bloom:irisBloom,heart:blossomCream}));
    }
  }

  const borders: [number,number,PlantForm,number,number][] = [
    [-5.8,2.6,"lavender",.68,.43],[-5.8,3.5,"hydrangea",.75,.37],
    [4.75,3.4,"iris",.62,.51],[4.75,4.1,"fern",.67,.32],
    [-2.0,6.6,"rose",.72,.36],[2.4,6.75,"lavender",.67,.44],
    [-4.8,6.65,"fern",.62,.30],
  ];
  for(const [i,[x,z,form,w,h]] of borders.entries()){
    const bloom=form==="lavender"?lavenderBloom:form==="iris"?irisBloom:blossomPink;
    g.add(plant(form,x,.009,z,w,h,19+i*41,{leaf:leafOlive,tip:leafMint,bloom,heart:blossomCream}));
  }

  return { groups: G, extraMaterials };
}
