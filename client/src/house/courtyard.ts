import type { ArchitectureMount } from "./architectureMounts";
import { addStairLights } from "./entryLights";
import { buildManorSteps, addStoneStairRun } from "./porchSteps";
import { pergolaReadingBook, porchAccents, verandaAccents } from "./nearHouse";
import { easedSlab } from "./diningDesign";
import { makeGardenWaterfall } from "./gardenWaterfall";
import * as THREE from "three";
import { LAYOUT, Z_EPS } from "./villaConfig";
import { parterreFence } from "./parterreFence";
import { roseVine, type GroupMap } from "./shell";
import { buildFoundationFlowers, sunroomLedgeFlowers } from "./facadeFlowers";
import { box, cyl, projectPitchedRoof, splitFaceByLocalNormal, type Materials } from "./materials";

/**
 * 庭院与室外（A7）：围栏闭环＋院门、木托盘底面、铺装三色分区＋法式草坪、
 * 主门平台＋3 级台阶、西侧粉瓦坡棚＋西侧高架原木侧廊、
 * 茶室北门台阶、喷泉水塘＋石雕喷泉、开放草坪、
 * 西翼北墙墙脚花境＋西北后院花架长椅（v13）。
 * 勘误 S3 底座避让已真做：平台/侧廊底座 y 0~0.33 段按 Z_EPS 错开基座，
 * 顶板含压顶 y 0.33~0.45 延回搭接墙脚。托盘外框与两级倒角框已移入 exterior_tray。
 */
export function buildCourtyard(m: Materials, fullCollection = false, onMount?: (support:THREE.Group,mount:ArchitectureMount)=>void): GroupMap {
  const G: GroupMap = {};

  G.plinth_base = buildVillaPlinth(m);
  G.plinth_base.add(sunroomLedgeFlowers(m));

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

    // 前院地面重构（白模）：草坪做底，硬地只保留功能平台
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

    // The former entrance path is lawn now; remove its four orphaned curbs.
    // Keep the functional fountain and planting-bed edging below.

    // 右侧硬质活动平台：圆角矩形 x 2.2~4.5 × z 4.7~6.4（圆角 r=0.3），
    // 四周草坪边距 0.75~0.85（右围栏 0.85／前围栏 0.75／主道 0.85／北缘 0.75），硬质铺装（底 0.03、顶 0.05）
    {
      const tea=LAYOUT.gardenTea;
      onMount?.(g,{id:"garden.tea.center",kind:"garden-feature",position:[tea.x,tea.y,tea.z],yaw:0});
      const x0=tea.x-tea.halfWidth,x1=tea.x+tea.halfWidth,z0=tea.z-tea.halfDepth,z1=tea.z+tea.halfDepth,r=.3;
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
    const porchStart = g.children.length;
    if (fullCollection) g.add(porchAccents(m), verandaAccents(m));

    // Broad welcome landing and tapered stone cheek walls.
    g.add(buildManorSteps(m));
    addStairLights(g,m);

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
    // Carry the south end of the solid landing all the way to its
    // existing cap edge at z=.50; no hollow .05 gap under the stairs.
    g.add(box(1.285, 0.33, 3.45, m.exteriorStoneBase, -4.4075, 0.165, -1.225));
    g.add(box(1.375, 0.07, 3.45, m.exteriorStoneBase, -4.3625, 0.365, -1.225));
    g.add(box(1.425, 0.05, 3.5, m.exteriorStoneTread, -4.3875, 0.425, -1.25));
    // Same solid stone profile and shallow nosings as the main entrance.
    // The south run now follows the porch's straight outer edge and
    // ends against the west plinth, with a narrow 6 mm construction seam.
    // Its solid profile closes both sides; no protruding cheek blocks.
    const southStair=new THREE.Group();southStair.name="west_south_joined_stair";
    addStoneStairRun(southStair,m,-4.3955,1.279,.50,1,.46);
    g.add(southStair);
    addStoneStairRun(g,m,-4.43,1.24,-3.00,-1,.51);
    // P1-12 两端两侧三角形奶油石颊板（取代原西侧单边矩形）
    const cheek = (zDeck: number, zToe: number, x: number) => {
      const s = new THREE.Shape();
      s.moveTo(zDeck, 0);
      s.lineTo(zToe, 0);
      s.lineTo(zDeck, 0.45);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, m.exteriorStoneBase);
      mesh.rotation.y = -Math.PI / 2; // 形 x→世界 z，挤出沿世界 -x
      mesh.position.x = x + 0.06;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    cheek(-2.95, -3.51, -5.11); // 北端西侧
    cheek(-2.95, -3.51, -3.81); // 北端东侧

    // Tea-room rear door: keep its .45 threshold and original footprint,
    // using the same three low risers and warm stone as the other doors.
    g.add(box(1.3,.426,.075,m.exteriorStoneBase,1.8,.213,-5.3375));
    g.add(box(1.3,.024,.15,m.exteriorStoneTread,1.8,.438,-5.3));
    addStoneStairRun(g,m,1.8,1.3,-5.375,-1,.56);

    // The porch, canopy and steps belong to the house for exterior taps.
    for (const part of g.children.slice(porchStart)) {
      part.traverse(o => { if (o instanceof THREE.Mesh) o.userData.villaEntry = true; });
    }

    // 喷泉水塘＋圆形暖石广场＋矮花境＋法式铁艺长椅（让喷泉真正融入庭院景观）
    {
      const fp = LAYOUT.fountain;
      // A narrow limestone footing, not a second oversized plaza.
      const apron = cyl(fp.apron-.035,fp.apron,.030,m.fountainStone,fp.cx,.040,fp.cz,48);
      apron.name="fountain_footing";
      apron.castShadow=false;apron.receiveShadow=true;g.add(apron);
      // A single turned, hollow stone bowl with a rounded rolled rim.
      // Outer profile rises from the footing, inner profile returns below
      // the water surface; no solid disk intersecting the visible water.
      const turned=(name:string,profile:number[][],mat:THREE.Material,flutes=0)=>{
        const geo=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r!,y!)),48);
        if(flutes){
          const p=geo.getAttribute("position");
          for(let i=0;i<p.count;i++){
            const x=p.getX(i),z=p.getZ(i),y=p.getY(i),a=Math.atan2(z,x);
            const k=1+flutes*Math.cos(a*12);
            p.setXYZ(i,x*k,y,z*k);
          }
          geo.computeVertexNormals();
        }
        const mesh=new THREE.Mesh(geo,mat);
        mesh.name=name;mesh.position.set(fp.cx,0,fp.cz);mesh.scale.set(fp.r/.88,1,fp.r/.88);
        mesh.castShadow=false;mesh.receiveShadow=true;g.add(mesh);return mesh;
      };
      turned("fountain_carved_basin",[
        [0,.055],[.76,.055],[.82,.075],[.84,.108],[.845,.15],
        [.865,.205],[.88,.24],[.868,.273],[.83,.285],[.785,.274],
        [.755,.25],[.745,.155],[.72,.12],[0,.12]
      ],m.fountainStone);
      const water=cyl(fp.waterRadius,fp.waterRadius,.025,m.water,fp.cx,fp.waterY-.0125,fp.cz,48);
      water.name="fountain_water";m.water.name="manor_fountain_water";
      water.castShadow=false;g.add(water);
      // Continuous slender pedestal and two scalloped bowls. The lip
      // elevations are shared with the waterfall attachment coordinates.
      turned("fountain_turned_stem",[
        [0,.12],[.185,.12],[.20,.15],[.18,.19],[.125,.23],
        [.085,.31],[.075,.43],[.12,.51],[.14,.55],
        [.085,.60],[.07,.71],[.085,.80],[.12,.84],[0,.84]
      ],m.fountainStone);
      turned("fountain_lower_petal_bowl",[
        [.105,.51],[.17,.535],[.26,.565],[.325,.61],[.34,.65],
        [.33,.68],[.307,.685],[.287,.65],[.24,.61],[.105,.57]
      ],m.fountainStone,.025);
      turned("fountain_upper_petal_bowl",[
        [.075,.77],[.125,.79],[.19,.82],[.23,.86],[.24,.89],
        [.228,.915],[.20,.916],[.18,.88],[.14,.85],[.075,.82]
      ],m.fountainStone,.025);
      const finial=new THREE.Mesh(new THREE.SphereGeometry(.049,12,8),m.fountainStone);
      finial.name="fountain_pearl_finial";finial.position.set(fp.cx,.957,fp.cz);g.add(finial);
      g.add(makeGardenWaterfall(fp.cx,fp.cz,fp.waterRadius,fp.r/.88));
      // A ring of flush ground lights around the footing (Jade
      // 2026-12-16: the two stray accents by the fountain read as
      // misplaced little lamps).
      for(let i=0;i<10;i++){
        const ang=i/10*Math.PI*2+.31,d=fp.apron-.14;
        const fx=fp.cx+Math.cos(ang)*d,fz=fp.cz+Math.sin(ang)*d;
        const rim=cyl(.075,.085,.028,m.fountainStone,fx,.062,fz,12);
        rim.name="fountain_ground_light_rim";rim.castShadow=false;g.add(rim);
        const lens=cyl(.055,.055,.034,m.lampGroundSoft,fx,.065,fz,12);
        lens.name="fountain_ground_light";lens.castShadow=false;g.add(lens);
      }
      // Northwest lawn, facing the fountain (Jade 2026-12-16: restore
      // here, closer to the fountain than its original spot).
      const fb = new THREE.Group();
      fb.name = "fountain_french_bench";
      fb.position.set(fp.cx-1.25,.025,fp.cz-1.35);
      fb.rotation.y = Math.atan2(fp.cx-fb.position.x,fp.cz-fb.position.z);
      fb.userData.hideWithWall=true; // retain the movable group during static batching
      fb.add(easedSlab(0.84, 0.34, 0.04, 0.05, 0.004, m.gardenArbourTrim, 0, 0.34, 0));
      fb.add(easedSlab(0.76, 0.28, 0.032, 0.04, 0.004, m.mintLeaf, 0, 0.376, 0.01));
      for (const sx of [-0.36, 0.36]) {
        for (const sz of [-0.12, 0.12]) fb.add(cyl(0.015, 0.013, 0.32, m.gardenArbourTrim, sx, 0.16, sz, 6));
        fb.add(cyl(0.014, 0.014, 0.56, m.gardenArbourTrim, sx, 0.28, -0.14, 6));
      }
      const arc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36, 0.54, -0.14),
        new THREE.Vector3(0, 0.65, -0.14),
        new THREE.Vector3(0.36, 0.54, -0.14),
      ]);
      fb.add(new THREE.Mesh(new THREE.TubeGeometry(arc, 14, 0.014, 6, false), m.gardenArbourTrim));
      for (const bx of [-0.18, 0, 0.18]) fb.add(cyl(0.008, 0.008, 0.24, m.gardenArbourTrim, bx, 0.46, -0.14, 6));
      g.add(fb);

    }

    // Unified wall-foot planting, with mitred corners and clear door approaches.
    g.add(buildFoundationFlowers(m));

    // Freestanding rear garden seating, beside (not across) the gate.
    {
      // Move the complete assembly away from the rear gate's centre line.
      const arbour=new THREE.Group();
      arbour.name="rear_garden_arbour";
      const rear=LAYOUT.rearArbour;
      arbour.position.x=rear.offsetX;
      for (const x of [rear.beamX0, rear.beamX1]) {
        for (const z of rear.beamZ) {
          // 柱身坐于柱脚顶 y=0.08 至主梁底 y=1.95，消柱脚底面 y=0 共面
          arbour.add(box(0.09, 1.87, 0.09, m.gardenArbourTrim, x, 1.015, z));
          arbour.add(box(0.15, 0.08, 0.15, m.gardenArbourTrim, x, 0.04, z));
        }
      }
      // 顶部：南北两道主梁＋东西向格栅条
      for (const z of rear.beamZ) arbour.add(box(1.85, 0.08, 0.08, m.gardenArbourTrim, (rear.beamX0+rear.beamX1)/2, rear.beamBottom+.04, z));
      for (let i = 0; i < 7; i++) {
        arbour.add(box(0.06, 0.05, 0.95, m.gardenArbourTrim, -2.6 + i * (1.6 / 6), 2.05, -6.3));
      }
      if(fullCollection){
        const bench=new THREE.Group();bench.name="collection_garden_bench";bench.position.set(-1.8,0,-6.32);
        bench.add(easedSlab(1.40,.42,.055,.075,.005,m.wood,0,.390,0));
        for(const x of [-.58,.58])for(const z of [-.14,.14])bench.add(cyl(.022,.018,.34,m.gardenArbourTrim,x,.17,z,8));
        for(const x of [-.595,.595])bench.add(cyl(.020,.023,.60,m.gardenArbourTrim,x,.30,-.169,8));
        const backCurve=new THREE.CatmullRomCurve3([[-.59,.56,-.17],[-.37,.672,-.17],[0,.703,-.17],
          [.37,.672,-.17],[.59,.56,-.17]].map(([x,y,z])=>new THREE.Vector3(x,y,z)));
        bench.add(new THREE.Mesh(new THREE.TubeGeometry(backCurve,24,.019,8,false),m.gardenArbourTrim));
        // Fit each spindle from the seat to the actual arched upper rail.
        for(const [x,top] of [[-.44,.649],[-.22,.689],[0,.704],[.22,.689],[.44,.649]] as const) {
          bench.add(cyl(.012,.012,top-.373,m.gardenArbourTrim,x,(top+.373)/2,-.170,8));
        }
        bench.add(easedSlab(1.21,.299,.044,.061,.004,m.shutterPink,0,.434,.007));
        if(m.sunlitLook) bench.add(pergolaReadingBook(m));
        arbour.add(bench);
      }else{
        // 长椅：原木座面＋靠背（北侧）＋奶油白椅腿
        arbour.add(box(1.4, 0.07, 0.42, m.wood, -1.8, 0.45, -6.32));
        arbour.add(box(1.4, 0.4, 0.06, m.wood, -1.8, 0.72, -6.52));
        for (const x of [-2.42, -1.18]) {
          for (const z of [-6.48, -6.16]) arbour.add(box(0.07, 0.42, 0.07, m.gardenArbourTrim, x, 0.21, z));
        }
      }
      // One small climbing accent on the free-standing rear arbour only.
      roseVine(arbour, m, [[-2.65, 1.36, -6.65, 1.12]], [
        [-2.66, 1.06, -6.65], [-2.64, 1.43, -6.69], [-2.63, 1.73, -6.65], [-2.61, 1.91, -6.66],
      ]);
      g.add(arbour);
    }

  }
  return G;
}

/** Structural platform only; no garden or ledge planting is allocated. */
export function buildVillaPlinth(m:Materials):THREE.Group {
  const g = new THREE.Group();
  g.name = "plinth_base";
  g.userData = { fullH: 0.45, baseY: 0 };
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
  const base = new THREE.Mesh(geo, m.exteriorStoneBase);
  base.rotation.x = Math.PI / 2; // shape y → 世界 +z，挤出朝下
  base.position.y = 0.33;
  base.castShadow = true;
  base.receiveShadow = true;
  base.name="villa_plinth_side";
  // Reassign the original horizontal triangles to the same finish as
  // the adjoining porch treads. Do not add another cap or coplanar face.
  const top=splitFaceByLocalNormal(base,0,0,-1,m.exteriorStoneTread);
  if(top){top.name="villa_plinth_top";g.add(top);}
  g.add(base);
  // 原整块 cap 与基座顶面同为 y=0.33 共面打架（z-fighting），已去掉，只留底座
  return g;
}
