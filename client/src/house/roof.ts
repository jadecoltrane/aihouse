import { addChimney, roofLace } from "./roofLace";
import * as THREE from "three";
import { LAYOUT, mainWestRoofY, westLowRoofY } from "./villaConfig";
import { box, projectPitchedRoof, projectRoofTiles, type Materials } from "./materials";
import type { GroupMap } from "./shell";
import { frenchDormer, roofLight } from "./roofOpenings";

/** 斜坡板：沿 x 方向倾斜的薄盒，中心 (cx, cy, cz)，沿 x 长 lenX，沿 z 宽 lenZ，坡度角 rad（绕 z 轴）。 */
function slopeX(
  m: Materials, lenX: number, lenZ: number, angle: number,
  cx: number, cy: number, cz: number, mat?: THREE.Material,
): THREE.Mesh {
  const mesh = box(lenX, 0.1, lenZ, mat ?? m.roof, cx, cy, cz);
  mesh.rotation.z = angle;
  if (mesh.material === m.roof) projectPitchedRoof(mesh, "x", angle);
  return mesh;
}

/** 斜坡板：沿 z 方向倾斜（绕 x 轴）。thick 为板厚，默认 0.10（屋顶坡板）；
 *  天窗东侧金属泛水条独立收薄，嵌入原有瓦面。 */
function slopeZ(
  m: Materials, lenX: number, lenZ: number, angle: number,
  cx: number, cy: number, cz: number, mat?: THREE.Material, thick = 0.1,
): THREE.Mesh {
  const mesh = box(lenX, thick, lenZ, mat ?? m.roof, cx, cy, cz);
  mesh.rotation.x = angle;
  if (mesh.material === m.roof) projectPitchedRoof(mesh, "z", angle);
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
    // Jade 2026-12-21：进中景左侧（东）屋顶随左墙页一起缩下去。
    // 缩放轴心放在东檐 y=6.00，坡面压扁收进檐口；fullH 按
    // 脊高差 1.98 换算，daily cut35 时 scale≈0.062、脊只剩 6.12。
    // 子件仍按世界坐标建，挂在 y=-6 的内层组里抵消轴心偏移。
    east.position.y = 6.0;
    east.userData = { fullH: 1.98 / 0.35, baseY: 6.0 };
    G.roof_main_e = east;
    const eastBody = new THREE.Group();
    eastBody.position.y = -6.0;
    east.add(eastBody);
    const west = new THREE.Group();
    west.name = "roof_main_w";
    west.userData = { fullH: 1, baseY: 0 };
    G.roof_main_w = west;
    g.add(east, west);

    const ridgeX = LAYOUT.ridgeX, ridgeY = LAYOUT.ridgeY;
    // 东坡：脊 x=1.875 y=7.98 → 东檐 x=3.85 y≈6.00（坡度与西坡对称 1.0029）
    // v15 屋顶修：按坡面世界尺寸克隆瓦片材质（面宽 6.0m、坡长约 2.90m），扇贝宽约 0.30m
    const eLen = Math.hypot(3.85 - ridgeX, 7.98 - 6.0);
    const eAng = Math.atan2(7.98 - 6.0, 3.85 - ridgeX); // 东坡向下向东
    const eSlope = slopeX(m, eLen + 0.1, 6.0, -eAng, (ridgeX + 3.85) / 2, (7.98 + 6.0) / 2, 0);
    eastBody.add(eSlope);
    // 东坡内衬（剖面可见面）
    const eInnerX = 3.85 - 0.08;
    const eInnerY = 6.0 + 0.08 * Math.tan(eAng);
    const eInner = slopeX(m, Math.hypot(eInnerX - ridgeX, ridgeY - eInnerY), 5.9,
      -eAng, (ridgeX + eInnerX) / 2, (ridgeY + eInnerY) / 2 - 0.06, 0, m.roofInner);
    eastBody.add(eInner);
    // Slender cream beams follow the inner roof. Keep the shaft and dormer clear.
    const ridgeBeam=box(.080,.082,5.55,m.ceilingTrim,ridgeX,ridgeY-.165,0,false);
    ridgeBeam.name="attic_cream_ridge_beam";g.add(ridgeBeam);
    for(const z of [.30,1.92]){
      const rafter=slopeX(m,Math.hypot(3.52-ridgeX,ridgeY-(6.0+.33*Math.tan(eAng))),.065,-eAng,(ridgeX+3.52)/2,(ridgeY+6.0+.33*Math.tan(eAng))/2-.155,z,m.ceilingTrim);
      rafter.castShadow=rafter.receiveShadow=false;eastBody.add(rafter);
    }
    for(const side of [-1,1]){
      const strip=box(.012,.014,5.38,m.lampWarm,ridgeX+side*.052,ridgeY-.188,0,false);
      strip.name="attic_champagne_cove_strip";g.add(strip);
    }
    // Build one west roof shell: its dormer opening is a true interior
    // hole, so there are no coincident capped strip faces at either cheek.
    const wAng = Math.atan2(7.98 - 6.175, ridgeX - 0.075);
    const cosW = Math.cos(wAng), sinW = Math.sin(wAng);
    const sxFor = (x: number) => (ridgeX - x) / cosW;
    const westRoofGeometry = (inside: boolean) => {
      const z = inside ? 2.80 : 3.025;
      const eave = sxFor(inside ? 0.045 : -0.05) + (inside ? 0 : 0.04);
      const shape = new THREE.Shape();
      shape.moveTo(-0.04, -z);
      shape.lineTo(eave, -z);
      shape.lineTo(eave, z);
      shape.lineTo(-0.04, z);
      shape.closePath();
      // The cheek thickness covers the back of the opening; its visible
      // edge does not share a plane with the wall or the ceiling lining.
      const n = inside ? -2.635 : -2.67;
      const s = inside ? -1.315 : -1.28;
      const hole = new THREE.Path();
      hole.moveTo(sxFor(inside ? 0.418 : 0.4), n);
      hole.lineTo(sxFor(1.097), n);
      hole.lineTo(sxFor(1.546), -1.975);
      hole.lineTo(sxFor(1.097), s);
      hole.lineTo(sxFor(inside ? 0.418 : 0.4), s);
      hole.closePath();
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, {depth:0.1, bevelEnabled:false});
      const basis = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(-cosW, -sinW, 0), new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(-sinW, cosW, 0),
      );
      basis.setPosition(new THREE.Vector3(ridgeX + 0.05*sinW, ridgeY - 0.05*cosW - (inside ? 0.06 : 0), 0));
      return geo.applyMatrix4(basis);
    };
    const westPanel = new THREE.Mesh(westRoofGeometry(false), m.roof);
    westPanel.castShadow = westPanel.receiveShadow = true;
    projectRoofTiles(westPanel, new THREE.Vector3(0, 0, 1), new THREE.Vector3(-cosW, -sinW, 0));
    west.add(westPanel, new THREE.Mesh(westRoofGeometry(true), m.roofInner));
    // 主西坡和西低坡实际坡板搭接，保持瓦面裸露，不再叠通长封檐板或泛水压条。
    // 老虎窗下缘封闭件藏在立面背后，顶部低于窗洞底，底端插入瓦面。
    const dormerFoot = box(0.09, 0.105, 1.32, m.wall, 0.4475, 6.5475, -1.975, false);
    west.add(dormerFoot);
    // Fit only the exposed toe; leave the west valley and the glass clear.
    roofLace(eastBody,m,[ridgeX,ridgeY+.054,-2.97],[ridgeX,ridgeY+.054,2.97],true,.076);
    roofLace(eastBody,m,[3.916,6.006,-2.978],[3.916,6.006,2.978]);
    roofLace(west,m,[-.108,mainWestRoofY(-.05)+.012,-3.006],[-.108,mainWestRoofY(-.05)+.012,3.006]);
    addChimney(eastBody,m,eAng);

    /* 老虎窗（子 Group，归入主西坡，随日常半剖联动，勘误 S3） */
    const dormer = new THREE.Group();
    dormer.name = "dormer";
    west.add(dormer);
    dormer.add(frenchDormer(m));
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
    const pSGeo = dormerPanel(false);
    for (const [geo, north] of [[pNGeo, true], [pSGeo, false]] as const) {
      const panel = new THREE.Mesh(geo, m.roof);
      projectRoofTiles(panel, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -sA, north ? -cA : cA));
      dormer.add(panel);
    }
    // 人字顶内衬（P1-15）；2026-12-11 系统性防闪：内衬东移 0.025（x+0.025），
    // 西缘面（x=0.475）与外板西缘面（x=0.45）拉开 0.025，不再共面
    const pNInner = new THREE.Mesh(pNGeo, m.roofInner);
    pNInner.position.set(0.025, -0.05, 0);
    dormer.add(pNInner);
    const pSInner = new THREE.Mesh(pSGeo, m.roofInner);
    pSInner.position.set(0.025, -0.05, 0);
    dormer.add(pSInner);
    // Gable valances stop before the cheek joint and stay above the arches.
    roofLace(dormer,m,[.457,7.695,-1.975],[1.446,7.695,-1.975],true);
    roofLace(dormer,m,[.394,7.374,-2.45],[.394,7.683,-1.986]);
    roofLace(dormer,m,[.394,7.683,-1.964],[.394,7.374,-1.5]);

    // 侧壁：五边形（顶边贴主西坡交线，檐 x=1.097、脊 x=1.546），不捅进 3F（P0-6④）
    const cheekShape = () => {
      // Clip just the internal lower part of each old cheek against the
      // pitched main roof. Retain the weatherproof exterior return.
      const pts=[[.431,6.6],[1.546,6.6],[1.546,7.63],[1.097,7.18],[.431,7.2]];
      const gap=(p:number[])=>p[1]!-mainWestRoofY(p[0]!)+.018;
      const clipped:number[][]=[];
      for(let i=0;i<pts.length;i++){
        const a=pts[i]!,b=pts[(i+1)%pts.length]!,ga=gap(a),gb=gap(b);
        if(ga>=0)clipped.push(a);
        if((ga>=0)!==(gb>=0)){
          const t=ga/(ga-gb);
          clipped.push([a[0]!+(b[0]!-a[0]!)*t,a[1]!+(b[1]!-a[1]!)*t]);
        }
      }
      const s=new THREE.Shape();
      clipped.forEach((p,i)=>i?s.lineTo(p[0]!,p[1]!):s.moveTo(p[0]!,p[1]!));
      s.closePath();return s;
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
    const wlInX0 = -3.5, wlInX1 = 0.05; // 南坡内衬收在室内（距西墙内皮 -3.525 及外坡端面均 ≥0.025）
    const wlInNX0 = -3.475, wlInNX1 = 0.025; // 北坡内衬再内收 0.025，与南坡内衬脊端零共面
    const nEaveY = westLowRoofY(-3.025);
    const nLen = Math.hypot(1.775, ridgeY - nEaveY);
    // North plate ends slightly short of the south plate's raked edge
    // plane; the 0.02H ridge underlap remains covered by both slopes.
    const nOuter = slopeZ(m, wlX1 - wlX0 - 0.032, nLen + 0.08, -ang,
      (wlX0 + wlX1) / 2, (ridgeY + nEaveY) / 2, (-3.025 + ridgeZ) / 2);
    north.add(nOuter);
    north.add(slopeZ(m, wlInNX1 - wlInNX0, nLen, -ang, (wlInNX0 + wlInNX1) / 2, (ridgeY + nEaveY) / 2 - 0.06, (-3.025 + ridgeZ) / 2, m.roofInner));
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
      south.add(slopeZ(m, x1 - x0, len + 0.06, a, (x0 + x1) / 2, cy, cz));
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
    // Both jambs straddle the cut edges. Seat the whole curb on the same
    // pitch as the tiles and keep the six glass lights evenly spaced.
    // The main west eave reaches x=-.11365 at the ridge. Land the east jamb
    // on a recessed, solid flashing instead of passing glass into those tiles.
    const lightLength=1.37/Math.cos(ang)+.04;
    const panY=westLowRoofY(-.43);
    south.add(slopeZ(m,.174,lightLength+.058,ang,-.097,panY,-.43,m.trim,.071));
    roofLight(south,m,-.865,panY,-.43,1.466,lightLength,ang);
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
    // 脊花边东尾原伸到 x=.041，主西坡瓦面在 x≈-0.11 起爬过花边基线，
    // 花边东端一半露出一半埋进瓦面（穿模）。收尾到 x=-0.17 停在坡面前，
    // 与老虎窗裙边「停在颊板接缝前」同一处理；裸脊板仍与坡面正相交收口。
    roofLace(north,m,[-3.683,6.216,-1.25],[-.17,6.216,-1.25],true,.066);
    roofLace(north,m,[-3.683,nEaveY+.04,-3.075],[.044,nEaveY+.04,-3.075]);
    // End before the glass return; the narrow lip stays wholly on the tiled side.
    roofLace(south,m,[-3.698,5.462,.569],[-1.254,5.462,.569],false,.032);
  }

  /* ---------- roof_orangerie：2F 花房采光顶拉平（勘误 B1 改：水平平顶 y=5.55 收口） ---------- */
  {
    const g = new THREE.Group();
    g.name = "roof_orangerie";
    g.userData = { fullH: 1, baseY: 0 };
    G.roof_orangerie = g;
    const o = LAYOUT.orangerie;
    // 粉瓦南檐的实际瓦板外沿 z≈0.572（含斜板厚度与出檐）。
    // 花房墙位仍为 z=0.40；仅将长方形玻璃、细框、格栅收至外檐后的独立洞口，
    // 从屋顶俯看也不会让白框/玻璃跨在粉瓦上。
    // 西、南框中心落在露台顶梁 x=-1.20 与正墙 z=2.90；外缘不再挑出墙面。
    const frameW = 0.04;
    const x0 = LAYOUT.sunroom.cx - frameW / 2, x1 = o.x1, z0 = o.z0 + 0.185, z1 = 2.90 + frameW / 2;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const w = x1 - x0, d = z1 - z0;
    // 瓦下接水/封缝件跨过接缝，顶面压低到瓦底；短托坎立在洞口内侧，
    // 只从下方托住北框，不在瓦面上额外叠白色泛水条。
    g.add(box(w, 0.124, 0.077, m.wall, cx, 5.372, 0.5765, false));
    g.add(box(w - 0.082, 0.154, frameW, m.wall, cx + 0.039, 5.473, z0 + frameW / 2, false));
    roofLight(g,m,cx,o.y,cz,w,d,0);
  }

  return G;
}
