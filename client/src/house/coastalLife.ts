import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { PaintBatch } from "./malibu";
import { bindCoastalVisitorInstances } from "./coastalVisitorInstances";
import { MALIBU_LIGHTHOUSE } from "./malibuSceneryHills";
import { coastalBayRoadPoint, PARKING_BAYS } from "./malibuSeaBridge";
import { MALIBU_VILLAGE_PIER } from "./malibuVillagePier";
import { SHOP_PLAZA } from "./malibuVillageShops";
import { sampleShoppingWalk, WALK_LENGTH, nearIslandWalk } from "./islandWalk";
import { MALIBU_WEST_DOCK, westDockApproach } from "./malibuSceneryWestDock";

type P = [number, number, number];
const cos = Math.cos, sin = Math.sin, tau = Math.PI * 2;
const lerp = T.MathUtils.lerp;
const WATER_Y = -0.141;

// Match the main island's authored terrain grade. Used at construction time
// for coastal props, so the flat lawn and sloping sand share one height rule.
export function coastalGroundHeight(x:number,z:number,shore:(a:number)=>number):number {
  const t=T.MathUtils.clamp((Math.hypot(x,z)/shore(Math.atan2(z,x))-.840)/.16,0,1);
  return .016-.172*t*t*(3-2*t);
}

const CREAM = 0xfffaf0;
const BERRY = 0xe86b92;
const SKY = 0x6cbce0;
const MINT = 0x7bc8a4;
const BUTTER = 0xfcd57c;
const CORAL = 0xf69679;
const LAVENDER = 0xb89ce0;
const WARM_BULB = 0xffdf9a;
const SKIN = 0xffdfc4;
const HAT = 0xf4dca8;

/**
 * 静态海湾生活布景（固定设施）：合批进 Malibu 现有 earth / night batch（零额外 draw call）。
 * 包含海滩条纹遮阳伞、排球网架、鲜花小集市摊位、彩旗与夜景暖光串灯。
 */
// One anchor for the shore market, both tables, lamps and seated visitors.
// Keep this commercial group away from the pool loungers and palm.
const COAST_MARKET={x:9.3,z:13.5} as const;
// Spread well clear of the stall and each other (Jade 2026-12-16: the
// cluster read as one crowded lump from her phone).
const MARKET_TABLES=[
  [COAST_MARKET.x-2.45,COAST_MARKET.z+1.45],
  [COAST_MARKET.x+2.55,COAST_MARKET.z-.25],
] as const;

export function addCoastalVillageLife(
  earth: PaintBatch,
  night: PaintBatch,
  shore: (a: number) => number,
): void {
  const buntingColors = [BERRY, BUTTER, SKY, MINT, CORAL, CREAM] as const;

  const addFestoon = (a: P, b: P, count: number, sag: number, flags = true) => {
    for (let i = 0; i < count; i++) {
      const t0 = i / count;
      const t1 = (i + 1) / count;
      const tm = (t0 + t1) * 0.5;
      const pt = (t: number): P => [
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t) - sag * Math.sin(t * Math.PI),
        lerp(a[2], b[2], t),
      ];
      const p0 = pt(t0), p1 = pt(t1), pm = pt(tm);
      earth.tube(p0, p1, 0.008, 0.008, 0xe8d9c4, 4, true);
      if (flags) {
        const tip: P = [pm[0], pm[1] - 0.16, pm[2]];
        const col = buntingColors[i % buntingColors.length]!;
        earth.tri(p0, p1, tip, col);
        earth.tri(p1, p0, tip, col);
      }
      if (i % 2 === 0) {
        night.ball(pm[0], pm[1] - 0.03, pm[2], 0.030, 0.032, 0.030, i % 4 === 0 ? WARM_BULB : 0xffbe7a, 0);
      }
    }
  };

  const { ice, surf, truck } = SHOP_PLAZA;
  addFestoon([ice.x + 0.95, 1.56, ice.z - 0.55], [truck.x - 0.90, 1.52, truck.z + 0.20], 10, 0.24, true);
  addFestoon([truck.x + 1.05, 1.32, truck.z + 0.10], [surf.x - 0.92, 1.45, surf.z - 0.52], 14, 0.30, true);

  const { angle, landBack, deckY, half, extraHead, len } = MALIBU_VILLAGE_PIER;
  const pc = cos(angle), ps = sin(angle), pRoot = shore(angle) - landBack;
  const pierP = (u: number, v: number, y: number): P => [(pRoot + u) * pc - v * ps, y, (pRoot + u) * ps + v * pc];
  const pierPosts = [1.05, 2.02, 3.01, 4.0, 5.0, 6.0, 7.08] as const;
  for (const u of [1.05, 3.5, 6.0]) {
    const w = u > len - 1.48 ? half + extraHead * 0.3 : half - 0.07;
    earth.tube(pierP(u, -w, deckY), pierP(u, -w, deckY + 1.55), 0.030, 0.024, CREAM, 6);
    earth.ball(...pierP(u, -w, deckY + 1.58), 0.055, 0.055, 0.055, BUTTER, 0);
    night.ball(...pierP(u, -w, deckY + 1.58), 0.068, 0.068, 0.068, WARM_BULB, 0);
  }
  addFestoon(pierP(1.05, -(half - 0.07), deckY + 1.52), pierP(3.5, -(half - 0.07), deckY + 1.52), 8, 0.22, true);
  addFestoon(pierP(3.5, -(half - 0.07), deckY + 1.52), pierP(6.0, -(half - 0.07), deckY + 1.52), 8, 0.22, true);
  for (const u of pierPosts) {
    const w = u > len - 1.48 ? half + extraHead * 0.3 : half - 0.07;
    night.ball(...pierP(u, -w, deckY + 0.39), 0.032, 0.032, 0.032, WARM_BULB, 0);
  }

  // Beach furniture sits on the seaward side of the promenade, on dry
  // sand. Towel and canopy share one shore-facing anchor.
  const beachGrade=(x:number,z:number)=>coastalGroundHeight(x,z,shore);
  const addBeachUmbrella = (x:number,z:number,colorA:number,colorB:number,a:number) => {
    const dx=cos(a),dz=sin(a),baseY=beachGrade(x,z);
    const topX=x+dx*.15,topZ=z+dz*.15;
    earth.tube([x,baseY-.018,z],[topX,baseY+1.14,topZ],.028,.024,CREAM,6);
    earth.ball(topX,baseY+1.17,topZ,.042,.042,.042,BUTTER,0);
    for(let i=0;i<8;i++){
      const t0=a+i*tau/8,t1=a+(i+1)*tau/8,col=i%2===0?colorA:colorB;
      const p0:P=[topX,baseY+1.15,topZ];
      const p1:P=[topX+cos(t0)*.76,baseY+.91,topZ+sin(t0)*.76];
      const p2:P=[topX+cos(t1)*.76,baseY+.91,topZ+sin(t1)*.76];
      earth.tri(p0,p2,p1,col);earth.tri(p0,p1,p2,col);
    }
    // The towel's long axis points out to sea. Its corners follow the
    // sloped beach instead of floating or sinking into the sand.
    const towel=(w:number,d:number,lift:number,col:number)=>{
      const pt=(u:number,v:number):P=>{
        const px=x+dx*(.26+v)-dz*u,pz=z+dz*(.26+v)+dx*u;
        return [px,beachGrade(px,pz)+lift,pz];
      };
      earth.quad(pt(-w/2,-d/2),pt(w/2,-d/2),pt(w/2,d/2),pt(-w/2,d/2),col);
    };
    towel(.56,1.05,.028,colorA);towel(.42,.92,.039,CREAM);
  };
  const umbrellaSpots:readonly [number,number,number][]=[
    [1.492,BERRY,CREAM],[1.338,SKY,CREAM],[.992,BUTTER,CREAM],[.825,CORAL,CREAM],
    [2.95,MINT,CREAM],[3.10,BERRY,CREAM],[3.27,SKY,CREAM],
    [.148,CORAL,CREAM],[-.309,LAVENDER,CREAM],[-2.728,BUTTER,CREAM],
  ];
  const west=westDockApproach(shore);
  const westRoute=west.curve.getPoints(50).map(p=>[p.x,p.z] as const);
  const end=west.point(MALIBU_WEST_DOCK.len,0,0);
  westRoute.push([end[0],end[2]]);
  const eastRoute=[[17.3,11.23],...[-1.1,0,len].map(u=>{
    const p=pierP(u,0,0);return [p[0],p[2]];
  })];
  const nearDock=(x:number,z:number)=>[westRoute,eastRoute].some(route=>route.slice(1).some((b,i)=>{
    const a=route[i]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!;
    const t=T.MathUtils.clamp(((x-a[0]!)*dx+(z-a[1]!)*dz)/(dx*dx+dz*dz||1),0,1);
    return Math.hypot(x-a[0]!-t*dx,z-a[1]!-t*dz)<1.85;
  }));
  const placed:[number,number][]=[];
  for(const [heading,cA,cB] of umbrellaSpots){
    // Fixed heading first; small angular alternatives keep away from the
    // existing path, pier approaches and neighboring umbrellas.
    let site:[number,number,number]|undefined;
    for(const delta of [0,.06,-.06,.12,-.12,.18,-.18,.24,-.24]){
      const a=heading+delta,r=shore(a)*.91,x=r*cos(a),z=r*sin(a);
      if(nearIslandWalk(x,z,1.45)||placed.some(([px,pz])=>Math.hypot(x-px,z-pz)<2.0))continue;
      if(nearDock(x,z))continue;
      // Reserve the whole towel footprint on dry sand, not just its pole.
      const dry=[-.28,.28].every(u=>[-.525,.525].every(v=>
        beachGrade(x+cos(a)*(.26+v)-sin(a)*u,z+sin(a)*(.26+v)+cos(a)*u)>WATER_Y+.035));
      if(!dry)continue;
      site=[x,z,a];break;
    }
    if(site){placed.push([site[0],site[1]]);addBeachUmbrella(site[0],site[1],cA,cB,site[2]);}
  }

  // 南湾沙滩排球网架
  {
    const vx = 7.1, vz = 16.4, vy = 0.0;
    earth.tube([vx - 1.15, vy, vz], [vx - 1.15, vy + 1.05, vz], 0.026, 0.024, CREAM, 6);
    earth.tube([vx + 1.15, vy, vz], [vx + 1.15, vy + 1.05, vz], 0.026, 0.024, CREAM, 6);
    earth.tube([vx - 1.15, vy + 0.98, vz], [vx + 1.15, vy + 0.98, vz], 0.018, 0.018, CREAM, 5, true);
    earth.tube([vx - 1.15, vy + 0.60, vz], [vx + 1.15, vy + 0.60, vz], 0.012, 0.012, CREAM, 5, true);
    for (let k = -4; k <= 4; k++) {
      earth.tube([vx + k * 0.24, vy + 0.60, vz], [vx + k * 0.24, vy + 0.98, vz], 0.008, 0.008, 0xeef6f8, 4, true);
    }
  }

  // 东岸海滨鲜花＆法式甜点小集市固定摊位与露天圆桌
  {
    const {x:mx,z:mz}=COAST_MARKET, my = 0.03;
    earth.box(mx, my + 0.28, mz, 1.48, 0.56, 0.62, CREAM, -0.32);
    earth.box(mx, my + 0.57, mz, 1.56, 0.06, 0.70, 0xe8c49b, -0.32);
    // All roof and pole coordinates share the actual rotated counter frame.
    const yaw=-.32;
    const point=(x:number,y:number,z:number):P=>[
      mx+x*cos(yaw)+z*sin(yaw),my+y,mz-x*sin(yaw)+z*cos(yaw)
    ];
    for(const [x,z] of [[-.68,-.26],[.68,-.26],[-.68,.26],[.68,.26]] as const)
      earth.tube(point(x,.56,z),point(x,1.42,z),.022,.020,CREAM,5);
    // One continuous closed roof with shared stripe edges. No coincident
    // box end faces; the front and back fascia are split by colour only.
    for(let i=0;i<6;i++){
      const x0=-.78+i*.26,x1=-.78+(i+1)*.26,k=i%2===0?BERRY:CREAM;
      const t0=point(x0,1.47,-.44),t1=point(x0,1.47,.44);
      const t2=point(x1,1.47,.44),t3=point(x1,1.47,-.44);
      const b0=point(x0,1.41,-.44),b1=point(x0,1.41,.44);
      const b2=point(x1,1.41,.44),b3=point(x1,1.41,-.44);
      earth.quad(t0,t1,t2,t3,k);
      earth.quad(b3,b2,b1,b0,k);
      earth.quad(t1,b1,b2,t2,k);
      earth.quad(t3,b3,b0,t0,k);
      if(i===0)earth.quad(t0,b0,b1,t1,k);
      if(i===5)earth.quad(t2,b2,b3,t3,k);
      if(i%2===0)night.ball(...point((x0+x1)/2,1.37,.34),.036,.036,.036,WARM_BULB,0);
    }
    for (const [fx, fz, bloom] of [[-0.85, 0.42, LAVENDER], [-0.55, 0.54, BERRY], [0.76, 0.48, BUTTER]] as const) {
      earth.geo(new T.CylinderGeometry(0.11, 0.09, 0.24, 8).translate(mx + fx, my + 0.12, mz + fz), CREAM);
      earth.ball(mx + fx, my + 0.29, mz + fz, 0.16, 0.13, 0.16, bloom, 1);
    }
    // Market tables live in the dynamic actors group (not this static
    // batch) so rain can clear the outdoor tables and their guests.
  }
}

interface GullActor {
  root: T.Group;
  wingL: T.Mesh;
  wingR: T.Mesh;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

interface SailboatActor {
  root: T.Group;
  mastLamp: T.Mesh;
  keepAtNight: boolean;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  dir: number;
}

interface CarStyle {
  readonly body: number;
  readonly trim: number;
  readonly outfit: number;
  readonly convertible: boolean;
}

interface RoadCarActor {
  root: T.Group;
  bay: 0 | 1;
  bodyMat: T.MeshLambertMaterial;
  driverTorsoMat: T.MeshLambertMaterial;
  roofMesh: T.Mesh;
  driverGroup: T.Group;
  headLights: T.Mesh[];
  sequence: readonly CarStyle[];
  activeStyleIdx: number;
}

interface WalkerRig {
  root: T.Group;
  legL: T.Mesh;
  legR: T.Mesh;
  armL: T.Mesh;
  armR: T.Mesh;
  bodyGroup: T.Group;
  umbrella: T.Mesh;
}

interface StrollerActor {
  rig: WalkerRig;
  direction: 1|-1;
  speed: number;
  timeOffset: number;
  quietAllowed: boolean;
  nightAllowed: boolean;
}

interface FerryGuestActor {
  rig: WalkerRig;
  sideOffset: number;
  timeLag: number;
}

interface ShuttleFerryActor {
  root: T.Group;
  onboardGroup: T.Group;
  curve: T.CatmullRomCurve3;
  dockPos: T.Vector3;
  dockYaw: number;
  pierPath: readonly [number, number, number][];
  guests: FerryGuestActor[];
}

interface KayakActor {
  root: T.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

interface FloatSwimmerActor {
  root: T.Group;
  ripple: T.Mesh;
  cx: number;
  cz: number;
  driftR: number;
  phase: number;
}

interface LapSwimmerActor {
  root: T.Group;
  armL: T.Mesh;
  armR: T.Mesh;
  ripple: T.Mesh;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

interface CoastalLifeState {
  gulls: GullActor[];
  boats: SailboatActor[];
  cars: RoadCarActor[];
  ferry: ShuttleFerryActor;
  kayaks: KayakActor[];
  strollers: StrollerActor[];
  floatSwimmers: FloatSwimmerActor[];
  lapSwimmers: LapSwimmerActor[];
  beaconPivot?: T.Group;
  phaseRef: { current: "morning" | "day" | "dusk" | "night" };
}

/**
 * 动态远景与分时段人气小组：
 *  - 6 艘分散在各大开阔海域的动态巡航帆船（彼此与岛屿/码头/大桥零碰撞）
 *  - 围绕别墅观光环线漫步、在甜品站与花市短暂停留的动态游客 + 码头登船出海再归岸循环的摆渡游客
 *  - 白天浅滩游泳圈戏水与海滨游泳游客
 *  - 停车场双车位交替接力车队（6 种马卡龙车色轮换）
 */
export function createCoastalLifeActors(
  ridgeHeight?: (x: number, z: number) => number,
  shoreFn?: (a: number) => number,
): T.Group {
  const root = new T.Group();
  root.name = "malibu_coastal_life_actors";
  root.userData.skipVillaPicking = true;

  const markNoPick = (obj: T.Object3D) => {
    obj.userData.skipVillaPicking = true;
    obj.traverse((child) => {
      child.userData.skipVillaPicking = true;
      if (child instanceof T.Mesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
  };

  const skinMat = new T.MeshLambertMaterial({ color: SKIN });
  const hatMat = new T.MeshLambertMaterial({ color: HAT });
  const creamMat = new T.MeshLambertMaterial({ color: CREAM });
  const berryMat = new T.MeshLambertMaterial({ color: BERRY });
  const rippleMat = new T.MeshBasicMaterial({
    color: 0xe6fffd,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const matCache = new Map<number, T.MeshLambertMaterial>();
  const lambert = (hex: number) => {
    let m = matCache.get(hex);
    if (!m) {
      m = new T.MeshLambertMaterial({ color: hex });
      matCache.set(hex, m);
    }
    return m;
  };

  // Shared visitor limb geometries (pivot at hip/shoulder for natural walking stride!)
  const legGeo = new T.CylinderGeometry(0.035, 0.038, 0.28, 5);
  legGeo.translate(0, -0.14, 0);
  const armGeo = new T.CylinderGeometry(0.025, 0.027, 0.22, 5);
  armGeo.translate(0, -0.11, 0);
  const bodyGeo = new T.CylinderGeometry(0.085, 0.145, 0.34, 8);
  const headGeo = new T.SphereGeometry(0.105, 8, 6);
  const hairGeo = new T.SphereGeometry(0.112, 8, 6);
  const brimGeo = new T.CylinderGeometry(0.185, 0.195, 0.022, 10);
  const crownGeo = new T.CylinderGeometry(0.105, 0.115, 0.068, 10);
  const ribbonGeo = new T.CylinderGeometry(0.118, 0.118, 0.018, 10);

  // A single low-poly coloured mesh per umbrella, shared by outfit.
  // The shaft ends at the left hand and the canopy covers the head/hat.
  const umbrellaMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const umbrellaGeometries=new Map<number,T.BufferGeometry>();
  const umbrellaGeometry=(outfit:number)=>{
    const old=umbrellaGeometries.get(outfit);
    if(old)return old;
    const canopySource=new T.LatheGeometry([
      new T.Vector2(.45,.95),new T.Vector2(.36,1.035),
      new T.Vector2(.20,1.095),new T.Vector2(0,1.12)
    ],8);
    const shaftSource=new T.CylinderGeometry(.012,.012,.63,6).translate(0,.805,0);
    const canopy=canopySource.toNonIndexed(),shaft=shaftSource.toNonIndexed();
    canopySource.dispose();shaftSource.dispose();
    const pastel=new T.Color(outfit).lerp(new T.Color(0xfff5ee),.42);
    const cream=new T.Color(0xfff3df),handle=new T.Color(0x9d7967);
    for(const [geo,isCanopy] of [[canopy,true],[shaft,false]] as const){
      const p=geo.getAttribute("position"),colors=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i+=3){
        const x=p.getX(i)+p.getX(i+1)+p.getX(i+2),z=p.getZ(i)+p.getZ(i+1)+p.getZ(i+2);
        const panel=Math.floor((Math.atan2(x,z)+tau)%tau/(tau/8));
        const color=isCanopy?(panel%2===0?pastel:cream):handle;
        for(let j=0;j<3;j++)colors.set([color.r,color.g,color.b],(i+j)*3);
      }
      geo.setAttribute("color",new T.BufferAttribute(colors,3));
    }
    const geo=mergeGeometries([canopy,shaft],false);
    canopy.dispose();shaft.dispose();
    if(!geo)throw Error("Unable to merge visitor umbrella");
    umbrellaGeometries.set(outfit,geo);
    return geo;
  };
  const buildWalker = (outfit: number, hair: number, hasHat = false): WalkerRig => {
    const g = new T.Group();
    const legL = new T.Mesh(legGeo, skinMat);
    legL.position.set(-0.048, 0.28, 0);
    const legR = new T.Mesh(legGeo, skinMat);
    legR.position.set(0.048, 0.28, 0);

    const bodyGroup = new T.Group();
    const body = new T.Mesh(bodyGeo, lambert(outfit));
    body.position.y = 0.44;
    const armL = new T.Mesh(armGeo, skinMat);
    armL.position.set(-0.115, 0.56, 0);
    const armR = new T.Mesh(armGeo, skinMat);
    armR.position.set(0.115, 0.56, 0);
    const head = new T.Mesh(headGeo, skinMat);
    head.position.y = 0.71;
    const hairMesh = new T.Mesh(hairGeo, lambert(hair));
    hairMesh.scale.set(1, 0.86, 1);
    hairMesh.position.set(0, 0.74, -0.02);
    bodyGroup.add(body, armL, armR, head, hairMesh);
    if (hasHat) {
      const brim = new T.Mesh(brimGeo, hatMat);
      brim.position.y = 0.795;
      const crown = new T.Mesh(crownGeo, hatMat);
      crown.position.y = 0.835;
      const band = new T.Mesh(ribbonGeo, berryMat);
      band.position.y = 0.812;
      bodyGroup.add(brim, crown, band);
    }
    const umbrella=new T.Mesh(umbrellaGeometry(outfit),umbrellaMat);
    umbrella.name="coastal_walker_umbrella";
    // Left arm extends forward at -1.25 rad; its hand is at z≈.209,
    // y≈.491 relative to the torso. The umbrella follows the body bob.
    umbrella.position.set(-.115,0,.209);
    umbrella.visible=false;bodyGroup.add(umbrella);
    g.add(legL, legR, bodyGroup);
    markNoPick(g);
    return { root: g, legL, legR, armL, armR, bodyGroup, umbrella };
  };

  const addSeatedVisitorTo = (
    parent: T.Group,
    x: number, y: number, z: number, yaw: number,
    outfit: number, hair: number, hasHat = false,
  ) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    const body = new T.Mesh(bodyGeo, lambert(outfit));
    body.position.y = 0.32;
    const head = new T.Mesh(headGeo, skinMat);
    head.position.y = 0.59;
    const hairMesh = new T.Mesh(hairGeo, lambert(hair));
    hairMesh.scale.set(1, 0.86, 1);
    hairMesh.position.set(0, 0.62, -0.02);
    g.add(body, head, hairMesh);
    if (hasHat) {
      const brim = new T.Mesh(brimGeo, hatMat);
      brim.position.y = 0.675;
      const crown = new T.Mesh(crownGeo, hatMat);
      crown.position.y = 0.715;
      const band = new T.Mesh(ribbonGeo, berryMat);
      band.position.y = 0.692;
      g.add(brim, crown, band);
    }
    parent.add(g);
  };

  // One immutable geometry per repeated part. Instances still follow each
  // actor's own transform, weather visibility and changing outfit.
  const mainShape = new T.Shape();
  mainShape.moveTo(0, 0.28);
  mainShape.lineTo(0, 1.84);
  mainShape.lineTo(-0.78, 0.30);
  mainShape.closePath();
  const jibShape = new T.Shape();
  jibShape.moveTo(0, 0.34);
  jibShape.lineTo(0, 1.64);
  jibShape.lineTo(0.68, 0.32);
  jibShape.closePath();
  const parts = {
    tailLight: new T.SphereGeometry(0.028, 6, 5),
    headlight: new T.SphereGeometry(0.034, 6, 5),
    mastLamp: new T.SphereGeometry(0.042, 6, 5),
    kayakVest: new T.CylinderGeometry(0.08, 0.10, 0.28, 7),
    stripe: new T.BoxGeometry(0.58, 0.07, 1.50),
    jibSail: new T.ShapeGeometry(jibShape),
    mainSail: new T.ShapeGeometry(mainShape),
    tileGeo: new T.BoxGeometry(0.31, 0.016, 0.27),
    swimArm: new T.CylinderGeometry(0.025, 0.028, 0.24, 5).translate(0, 0, 0.11),
    beachBall: new T.SphereGeometry(0.155, 8, 6),
    topGeo: new T.CylinderGeometry(0.28, 0.28, 0.04, 10),
    legGeo: new T.CylinderGeometry(0.024, 0.032, 0.43, 6),
    patchGeo: new T.SphereGeometry(0.095, 7, 6),
    floatTorso: new T.CylinderGeometry(0.08, 0.11, 0.20, 8),
    swimTorso: new T.CapsuleGeometry(0.082, 0.26, 4, 8),
    sailboatHull: new T.BoxGeometry(0.56, 0.24, 1.52),
    bowGeo: new T.ConeGeometry(0.32, 0.62, 4),
    mastGeo: new T.CylinderGeometry(0.018, 0.026, 1.85, 6),
    carBody: new T.BoxGeometry(0.44, 0.22, 0.94),
    hoodGeo: new T.BoxGeometry(0.40, 0.09, 0.30),
    windshieldGeo: new T.BoxGeometry(0.38, 0.16, 0.04),
    roofMeshGeo: new T.BoxGeometry(0.38, 0.18, 0.44),
    driverTorsoGeo: new T.CylinderGeometry(0.06, 0.08, 0.18, 7),
    driverHeadGeo: new T.SphereGeometry(0.072, 7, 6),
    driverHatGeo: new T.CylinderGeometry(0.115, 0.125, 0.025, 8),
    wheelGeo: new T.CylinderGeometry(0.095, 0.095, 0.06, 10),
    poleGeo: new T.CylinderGeometry(0.014, 0.014, 0.48, 5),
    passengerBody: new T.CylinderGeometry(0.065, 0.09, 0.22, 7),
    passengerHead: new T.SphereGeometry(0.075, 7, 6),
    passengerHair: new T.SphereGeometry(0.080, 7, 5),
    kayakHull: new T.CapsuleGeometry(0.15, 0.95, 5, 10),
    kayakerHead: new T.SphereGeometry(0.09, 7, 6),
    paddleGeo: new T.CylinderGeometry(0.012, 0.012, 1.15, 5),
  };

  // --- 0A. 白天专属野餐毯与露天咖啡座（静坐场景，夜晚收起） ---
  const dayPeakGroup = new T.Group();
  dayPeakGroup.name = "coastal_day_peak_life";
  const { angle, landBack, len: pierLen, deckY } = MALIBU_VILLAGE_PIER;
  const pc = cos(angle), ps = sin(angle);
  const pRoot = (shoreFn ? shoreFn(angle) : 21.66) - landBack;
  const pierPos = (u: number, v: number, y: number): P => [(pRoot + u) * pc - v * ps, y, (pRoot + u) * ps + v * pc];

  {
    const px = -11.4, pz = 6.2, py = shoreFn ? coastalGroundHeight(px,pz,shoreFn) : .016;
    const pic = new T.Group();
    pic.position.set(px, py, pz);
    pic.rotation.y = 0.24;
    const matA = new T.Mesh(new T.BoxGeometry(1.55, 0.024, 1.35), creamMat);
    matA.position.y = 0.012;
    const matB = new T.Mesh(new T.BoxGeometry(1.32, 0.016, 1.12), lambert(MINT));
    matB.position.y = 0.022;
    const matC = new T.Mesh(new T.BoxGeometry(0.84, 0.012, 0.72), creamMat);
    matC.position.y = 0.028;
    const basket = new T.Mesh(new T.BoxGeometry(0.32, 0.22, 0.24), lambert(0xd8a878));
    basket.position.set(0.05, 0.13, -0.04);
    const fruit = new T.Mesh(new T.SphereGeometry(0.09, 7, 5), lambert(BUTTER));
    fruit.scale.set(1.2, 0.48, 1.2);
    fruit.position.set(-0.24, 0.06, 0.15);
    pic.add(matA, matB, matC, basket, fruit);
    dayPeakGroup.add(pic);
    addSeatedVisitorTo(dayPeakGroup, px - 0.52, py + 0.04, pz - 0.22, 1.1, BERRY, 0x4a3532, true);
    addSeatedVisitorTo(dayPeakGroup, px + 0.48, py + 0.04, pz + 0.18, -1.3, SKY, 0x6f4b3a, false);

    // 别墅西草坪法式格子野餐垫（仅白天）
    const gx = -10.6, gz = 4.4;
    const ging = new T.Group();
    ging.position.set(gx, shoreFn ? coastalGroundHeight(gx,gz,shoreFn) : .016, gz);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const sq = new T.Mesh(parts.tileGeo, (r + c) % 2 === 0 ? creamMat : lambert(0xecc8d2));
        sq.position.set(-0.48 + c * 0.32, 0.008, -0.42 + r * 0.28);
        ging.add(sq);
      }
    }
    const gBasket = new T.Mesh(new T.BoxGeometry(0.34, 0.22, 0.24), lambert(0xcfa87e));
    gBasket.position.set(0.26, 0.12, -0.16);
    gBasket.rotation.y = 0.22;
    const gHatBrim = new T.Mesh(brimGeo, hatMat);
    gHatBrim.position.set(-0.24, 0.045, 0.18);
    const gHatTop = new T.Mesh(crownGeo, hatMat);
    gHatTop.position.set(-0.24, 0.085, 0.18);
    ging.add(gBasket, gHatBrim, gHatTop);
    dayPeakGroup.add(ging);

    // 沙滩球点缀
    for (const [bx, bz, col] of [[2.8, 17.4, BERRY], [-10.8, 13.0, SKY], [11.8, 15.2, BUTTER]] as const) {
      const sb = new T.Mesh(parts.beachBall, lambert(col));
      sb.position.set(bx, (shoreFn ? coastalGroundHeight(bx,bz,shoreFn) : .016)+.150, bz);
      dayPeakGroup.add(sb);
    }

    // 露天咖啡圆桌小憩的两位客人（白天）
    const [cafeX,cafeZ]=MARKET_TABLES[1];
    addSeatedVisitorTo(dayPeakGroup, cafeX - 0.36, 0.17, cafeZ + 0.18, 0.9, LAVENDER, 0x4f3834, true);
    addSeatedVisitorTo(dayPeakGroup, cafeX + 0.36, 0.17, cafeZ - 0.14, -1.1, MINT, 0x3b2f38, false);
  }
  markNoPick(dayPeakGroup);
  root.add(dayPeakGroup);

  // Outdoor market tables: dynamic so precipitation clears them (guests
  // are in dayPeakGroup and clear with the same weather switch).
  const outdoorFurnitureGroup = new T.Group();
  outdoorFurnitureGroup.name = "coastal_outdoor_tables";
  for (const [tx, tz] of MARKET_TABLES) {
    const ty = shoreFn ? coastalGroundHeight(tx, tz, shoreFn) : .016;
    const top = new T.Mesh(parts.topGeo, creamMat);
    top.position.set(tx, ty + 0.44, tz);
    const leg = new T.Mesh(parts.legGeo, creamMat);
    leg.position.set(tx, ty + 0.215, tz);
    const bulb = new T.Mesh(new T.SphereGeometry(0.042, 8, 6),
      new T.MeshBasicMaterial({ color: WARM_BULB }));
    bulb.position.set(tx, ty + 0.50, tz);
    outdoorFurnitureGroup.add(top, leg, bulb);
  }
  markNoPick(outdoorFurnitureGroup);
  root.add(outdoorFurnitureGroup);

  // Six walkers share the paved circuit, alternating travel directions.
  const strollers:StrollerActor[]=[BERRY,SKY,MINT,BUTTER,CORAL,LAVENDER].map((outfit,i)=>{
    const hair=[0x5d4137,0x3b2f38,0x463532,0x6f4b3a,0x3f3234,0x4c3733][i]!;
    const rig=buildWalker(outfit,hair,i%3===0||i===4);
    root.add(rig.root);
    return {rig,direction:i%2===0?1:-1,speed:[.98,.94,.96,.92,.95,.91][i]!,timeOffset:i*WALK_LENGTH/6,quietAllowed:i%2===0,nightAllowed:i===0||i===4};
  });

  // --- 0C. 海边浅滩游泳圈戏水 & 自由泳游客（白天开放，早晚与夜晚收起） ---
  const swimmersGroup = new T.Group();
  swimmersGroup.name = "coastal_beach_swimmers";
  const ringGeo = new T.TorusGeometry(0.28, 0.088, 10, 18);
  ringGeo.rotateX(Math.PI / 2);
  const rippleGeo = new T.RingGeometry(0.32, 0.42, 18);
  rippleGeo.rotateX(-Math.PI / 2);

  const floatSwimmers: FloatSwimmerActor[] = [];
  const floatSpecs: readonly { cx: number; cz: number; ringHex: number; suitHex: number; hairHex: number; hasHat: boolean; driftR: number; phase: number }[] = [
    { cx: -1.8, cz: 21.8, ringHex: BERRY, suitHex: CREAM, hairHex: 0x563932, hasHat: true, driftR: 0.48, phase: 0.3 },
    { cx: 3.6, cz: 21.3, ringHex: MINT, suitHex: BUTTER, hairHex: 0x3a2d36, hasHat: false, driftR: 0.55, phase: 1.8 },
    { cx: 9.2, cz: 20.4, ringHex: BUTTER, suitHex: SKY, hairHex: 0x6c4836, hasHat: true, driftR: 0.46, phase: 3.4 },
    { cx: -13.6, cz: 16.4, ringHex: SKY, suitHex: CORAL, hairHex: 0x453132, hasHat: false, driftR: 0.52, phase: 4.9 },
  ];

  for (const fs of floatSpecs) {
    const g = new T.Group();
    const ring = new T.Mesh(ringGeo, lambert(fs.ringHex));
    ring.position.y = 0.05;
    // Cute pastel stripe patches around the swim ring
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5;
      const patch = new T.Mesh(parts.patchGeo, creamMat);
      patch.scale.set(0.65, 0.92, 0.65);
      patch.position.set(cos(a) * 0.28, 0.05, sin(a) * 0.28);
      g.add(patch);
    }
    const torso = new T.Mesh(parts.floatTorso, lambert(fs.suitHex));
    torso.position.y = 0.12;
    const head = new T.Mesh(headGeo, skinMat);
    head.position.y = 0.29;
    const hair = new T.Mesh(hairGeo, lambert(fs.hairHex));
    hair.scale.set(1, 0.85, 1);
    hair.position.set(0, 0.32, -0.02);
    g.add(ring, torso, head, hair);
    if (fs.hasHat) {
      const brim = new T.Mesh(brimGeo, hatMat);
      brim.position.y = 0.375;
      const crown = new T.Mesh(crownGeo, hatMat);
      crown.position.y = 0.41;
      g.add(brim, crown);
    }
    const ripple = new T.Mesh(rippleGeo, rippleMat);
    ripple.position.y = 0.015;
    g.add(ripple);
    markNoPick(g);
    swimmersGroup.add(g);
    floatSwimmers.push({ root: g, ripple, cx: fs.cx, cz: fs.cz, driftR: fs.driftR, phase: fs.phase });
  }

  const lapSwimmers: LapSwimmerActor[] = [];
  const lapSpecs: readonly { cx: number; cz: number; rx: number; rz: number; speed: number; phase: number; suitHex: number; capHex: number }[] = [
    { cx: 1.0, cz: 22.8, rx: 2.0, rz: 0.85, speed: 0.28, phase: 0.6, suitHex: CORAL, capHex: CREAM },
    { cx: 15.8, cz: 17.8, rx: 1.5, rz: 1.25, speed: 0.25, phase: 2.7, suitHex: SKY, capHex: BERRY },
  ];
  for (const ls of lapSpecs) {
    const g = new T.Group();
    // Reclined swimming torso along +Z
    const torso = new T.Mesh(parts.swimTorso, lambert(ls.suitHex));
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.03, -0.05);
    const head = new T.Mesh(headGeo, skinMat);
    head.position.set(0, 0.11, 0.18);
    const cap = new T.Mesh(hairGeo, lambert(ls.capHex));
    cap.scale.set(1.02, 0.72, 1.02);
    cap.position.set(0, 0.145, 0.17);
    const armL = new T.Mesh(parts.swimArm, skinMat);
    armL.position.set(-0.11, 0.07, 0.06);
    const armR = new T.Mesh(parts.swimArm, skinMat);
    armR.position.set(0.11, 0.07, 0.06);
    const ripple = new T.Mesh(rippleGeo, rippleMat);
    ripple.scale.set(0.95, 1, 1.35);
    ripple.position.set(0, 0.014, -0.05);
    g.add(torso, head, cap, armL, armR, ripple);
    markNoPick(g);
    swimmersGroup.add(g);
    lapSwimmers.push({
      root: g, armL, armR, ripple,
      cx: ls.cx, cz: ls.cz, rx: ls.rx, rz: ls.rz, speed: ls.speed, phase: ls.phase,
    });
  }
  root.add(swimmersGroup);

  // --- 1. 盘旋振翅海鸥（夜晚归巢隐藏） ---
  const gullWhite = new T.MeshBasicMaterial({ color: 0xffffff });
  const gullTip = new T.MeshBasicMaterial({ color: 0xdce7f2 });
  const gullBodyGeo = new T.ConeGeometry(0.055, 0.34, 5).rotateX(Math.PI / 2);
  const gullWingGeo = new T.BoxGeometry(0.42, 0.022, 0.14);
  gullWingGeo.translate(0.21, 0, 0);

  const gullConfigs: readonly [number, number, number, number, number, number, number][] = [
    [2, 22, 11, 7.5, 5.2, 0.24, 0.0],
    [-12, 18, 12, 8.0, 6.4, 0.21, 1.3],
    [16, 16, 10, 9.0, 4.8, 0.26, 2.7],
    [22, -8, 13, 10.0, 5.8, 0.19, 4.1],
    [-22, -6, 12, 9.5, 6.9, 0.22, 5.0],
  ];

  const gulls: GullActor[] = [];
  for (const [idx, [cx, cz, rx, rz, baseY, speed, phase]] of gullConfigs.entries()) {
    const g = new T.Group();
    const body = new T.Mesh(gullBodyGeo, gullWhite);
    const wingL = new T.Mesh(gullWingGeo, idx % 2 === 0 ? gullWhite : gullTip);
    const wingR = new T.Mesh(gullWingGeo, idx % 2 === 0 ? gullWhite : gullTip);
    wingR.scale.x = -1;
    g.add(body, wingL, wingR);
    markNoPick(g);
    root.add(g);
    gulls.push({
      root: g, wingL, wingR,
      cx, cz, rx, rz, baseY, speed, phase,
      flapSpeed: 4.8 + (idx % 3) * 0.7,
    });
  }

  // --- 2. 6 艘分散在六大开阔海域的动态马卡龙帆船（全部能动，分区巡航、彼此与地形零碰撞） ---
  const mastLampMat = new T.MeshBasicMaterial({ color: 0xffe8b0 });
  const boatConfigs: readonly {
    cx: number; cz: number; rx: number; rz: number;
    speed: number; phase: number; dir: number;
    hull: number; sailA: number; sailB: number; scale: number;
    keepAtNight: boolean;
  }[] = [
    // 1) 东侧开阔航道 (x 30..39, z -19..+7)
    { cx: 34.5, cz: -6.0, rx: 4.5, rz: 13.0, speed: 0.036, phase: 0.4, dir: -1, hull: CREAM, sailA: 0x8cd4f0, sailB: 0xfffaf2, scale: 0.96, keepAtNight: true },
    // 2) 东南外海 (x 32.2..41.8, z 18..32)
    { cx: 37.0, cz: 25.0, rx: 4.8, rz: 7.0, speed: 0.038, phase: 1.9, dir: 1, hull: CREAM, sailA: 0xf4a8c0, sailB: 0xfff9f2, scale: 0.92, keepAtNight: false },
    // 3) 远南外海 (x -16.5..+8.5, z 42.1..48.9)
    { cx: -4.0, cz: 45.5, rx: 12.5, rz: 3.4, speed: 0.032, phase: 3.1, dir: -1, hull: CREAM, sailA: 0x8fd6be, sailB: 0xfffaf0, scale: 0.96, keepAtNight: true },
    // 4) 西南开阔湾 (x -39..-28, z 22.2..33.8)
    { cx: -33.5, cz: 28.0, rx: 5.5, rz: 5.8, speed: 0.035, phase: 4.6, dir: 1, hull: CREAM, sailA: 0xf9d888, sailB: 0xfffaf2, scale: 0.92, keepAtNight: false },
    // 5) 西偏南外海 (x -50.8..-41.2, z -1..+16)
    { cx: -46.0, cz: 7.5, rx: 4.8, rz: 8.5, speed: 0.033, phase: 2.3, dir: -1, hull: CREAM, sailA: 0xc5b2e8, sailB: 0xfffaf4, scale: 0.90, keepAtNight: false },
    // 6) 东北开阔内湾 (x -4.8..+10.8, z -45.7..-31.3)
    { cx: 3.0, cz: -38.5, rx: 7.8, rz: 7.2, speed: 0.034, phase: 5.2, dir: 1, hull: CREAM, sailA: 0xf6b296, sailB: 0xfffaf0, scale: 0.92, keepAtNight: false },
  ];

  const boats: SailboatActor[] = [];
  const mastMat = new T.MeshLambertMaterial({ color: 0xc8a48a });
  for (const cfg of boatConfigs) {
    const boat = new T.Group();
    boat.scale.setScalar(cfg.scale);
    const hullMat = new T.MeshLambertMaterial({ color: cfg.hull });
    const sailMatA = new T.MeshLambertMaterial({ color: cfg.sailA, side: T.DoubleSide });
    const sailMatB = new T.MeshLambertMaterial({ color: cfg.sailB, side: T.DoubleSide });

    const hull = new T.Mesh(parts.sailboatHull, hullMat);
    hull.position.set(0, 0.05, 0);
    const bow = new T.Mesh(parts.bowGeo, hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.scale.set(1.2, 1, 0.56);
    bow.position.set(0, 0.06, 0.98);
    const stripe = new T.Mesh(parts.stripe, sailMatA);
    stripe.position.set(0, 0.12, 0);
    const mast = new T.Mesh(parts.mastGeo, mastMat);
    mast.position.set(0, 1.0, 0.08);
    const mastLamp = new T.Mesh(parts.mastLamp, mastLampMat);
    mastLamp.position.set(0, 1.94, 0.08);
    mastLamp.visible = false;

    const mainSail = new T.Mesh(parts.mainSail, sailMatA);
    mainSail.rotation.y = Math.PI / 2;
    mainSail.position.set(0.02, 0, 0.06);

    const jibSail = new T.Mesh(parts.jibSail, sailMatB);
    jibSail.rotation.y = Math.PI / 2;
    jibSail.position.set(-0.02, 0, 0.14);

    const wake = new T.Mesh(
      new T.PlaneGeometry(0.46, 1.35),
      new T.MeshBasicMaterial({ color: 0xbaf4ea, transparent: true, opacity: 0.58, depthWrite: false }),
    );
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(0, 0.015, -1.35);

    boat.add(hull, bow, stripe, mast, mastLamp, mainSail, jibSail, wake);
    markNoPick(boat);
    root.add(boat);
    boats.push({
      root: boat,
      mastLamp,
      keepAtNight: cfg.keepAtNight,
      cx: cfg.cx, cz: cfg.cz, rx: cfg.rx, rz: cfg.rz,
      speed: cfg.speed, phase: cfg.phase, dir: cfg.dir,
    });
  }

  // --- 3. 停车场交替接力车队（始终有 1 辆车先停在车位里，对岸开来新车入位后原车出发，6 种马卡龙车色轮换） ---
  const wheelMat = new T.MeshLambertMaterial({ color: 0x3b3540 });
  const glassMat = new T.MeshLambertMaterial({ color: 0xd8f1fb });
  const headLightMat = new T.MeshBasicMaterial({ color: 0xfff3c4 });
  const tailLightMat = new T.MeshBasicMaterial({ color: 0xf47a8e });

  const buildRelayCar = (bay: 0 | 1, sequence: readonly CarStyle[]): RoadCarActor => {
    const initial = sequence[0]!;
    const car = new T.Group();
    const bodyMat = new T.MeshLambertMaterial({ color: initial.body });
    const trimMat = new T.MeshLambertMaterial({ color: initial.trim });
    const driverTorsoMat = new T.MeshLambertMaterial({ color: initial.outfit });

    const body = new T.Mesh(parts.carBody, bodyMat);
    body.position.set(0, 0.19, 0);
    const hood = new T.Mesh(parts.hoodGeo, trimMat);
    hood.position.set(0, 0.30, 0.26);
    const windshield = new T.Mesh(parts.windshieldGeo, glassMat);
    windshield.position.set(0, 0.36, 0.12);
    windshield.rotation.x = -0.32;
    car.add(body, hood, windshield);

    const roofMesh = new T.Mesh(parts.roofMeshGeo, trimMat);
    roofMesh.position.set(0, 0.37, -0.10);
    roofMesh.visible = !initial.convertible;
    car.add(roofMesh);

    const driverGroup = new T.Group();
    const driverTorso = new T.Mesh(parts.driverTorsoGeo, driverTorsoMat);
    driverTorso.position.set(-0.08, 0.34, -0.04);
    const driverHead = new T.Mesh(parts.driverHeadGeo, skinMat);
    driverHead.position.set(-0.08, 0.48, -0.04);
    const driverHat = new T.Mesh(parts.driverHatGeo, hatMat);
    driverHat.position.set(-0.08, 0.54, -0.04);
    driverGroup.add(driverTorso, driverHead, driverHat);
    driverGroup.visible = initial.convertible;
    car.add(driverGroup);

    for (const wx of [-0.23, 0.23]) {
      for (const wz of [-0.28, 0.28]) {
        const wheel = new T.Mesh(parts.wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.095, wz);
        car.add(wheel);
      }
    }
    const headLights: T.Mesh[] = [];
    for (const lx of [-0.14, 0.14]) {
      const hl = new T.Mesh(parts.headlight, headLightMat);
      hl.position.set(lx, 0.21, 0.47);
      const tl = new T.Mesh(parts.tailLight, tailLightMat);
      tl.position.set(lx, 0.21, -0.47);
      car.add(hl, tl);
      headLights.push(hl);
    }
    markNoPick(car);
    root.add(car);
    return {
      root: car,
      bay,
      bodyMat,
      driverTorsoMat,
      roofMesh,
      driverGroup,
      headLights,
      sequence,
      activeStyleIdx: 0,
    };
  };

  const bay0Fleet: readonly CarStyle[] = [
    { body: 0x9ad8cc, trim: CREAM, outfit: BERRY, convertible: false },
    { body: 0x8ccbe6, trim: CREAM, outfit: BUTTER, convertible: true },
    { body: 0xc7b2e6, trim: CREAM, outfit: CORAL, convertible: false },
  ];
  const bay1Fleet: readonly CarStyle[] = [
    { body: 0xf4a8c0, trim: CREAM, outfit: BUTTER, convertible: true },
    { body: 0xf9dd8e, trim: CREAM, outfit: BERRY, convertible: false },
    { body: 0xf5b89e, trim: CREAM, outfit: SKY, convertible: true },
  ];
  const cars: RoadCarActor[] = [
    buildRelayCar(0, bay0Fleet),
    buildRelayCar(1, bay1Fleet),
  ];

  // --- 4. 码头摆渡游船＋真正登船出海再归岸循环的游客 ---
  const shuttleGroup = new T.Group();
  const sHullMat = new T.MeshLambertMaterial({ color: CREAM });
  const sTrimMat = new T.MeshLambertMaterial({ color: BERRY });
  const sCanopyMat = new T.MeshLambertMaterial({ color: 0xfff4df, side: T.DoubleSide });
  const sHull = new T.Mesh(new T.BoxGeometry(0.68, 0.26, 1.72), sHullMat);
  sHull.position.set(0, 0.08, 0);
  const sBow = new T.Mesh(new T.ConeGeometry(0.36, 0.64, 4), sHullMat);
  sBow.rotation.x = Math.PI / 2;
  sBow.rotation.z = Math.PI / 4;
  sBow.scale.set(1.22, 1.0, 0.55);
  sBow.position.set(0, 0.09, 1.12);
  const sStripe = new T.Mesh(new T.BoxGeometry(0.70, 0.08, 1.70), sTrimMat);
  sStripe.position.set(0, 0.16, 0);
  const sCanopy = new T.Mesh(new T.BoxGeometry(0.66, 0.04, 1.08), sCanopyMat);
  sCanopy.position.set(0, 0.66, -0.10);
  const sCabinLamp = new T.Mesh(new T.SphereGeometry(0.065, 7, 5), headLightMat);
  sCabinLamp.position.set(0, 0.58, -0.05);
  shuttleGroup.add(sHull, sBow, sStripe, sCanopy, sCabinLamp);
  for (const px of [-0.28, 0.28]) {
    for (const pz of [-0.58, 0.36]) {
      const pole = new T.Mesh(parts.poleGeo, mastMat);
      pole.position.set(px, 0.42, pz);
      shuttleGroup.add(pole);
    }
  }
  const onboardGroup = new T.Group();
  for (const [px, pz, dressHex, hairHex] of [[-0.14, -0.16, SKY, 0x4b3532], [0.14, 0.10, BERRY, 0x3b2f38]] as const) {
    const pBody = new T.Mesh(parts.passengerBody, lambert(dressHex));
    pBody.position.set(px, 0.30, pz);
    const pHead = new T.Mesh(parts.passengerHead, skinMat);
    pHead.position.set(px, 0.46, pz);
    const pHair = new T.Mesh(parts.passengerHair, lambert(hairHex));
    pHair.scale.set(1, 0.85, 1);
    pHair.position.set(px, 0.48, pz - 0.015);
    onboardGroup.add(pBody, pHead, pHair);
  }
  shuttleGroup.add(onboardGroup);
  const sWake = new T.Mesh(
    new T.PlaneGeometry(0.58, 1.65),
    new T.MeshBasicMaterial({ color: 0xc2f6ee, transparent: true, opacity: 0.62, depthWrite: false }),
  );
  sWake.rotation.x = -Math.PI / 2;
  sWake.position.set(0, 0.015, -1.55);
  shuttleGroup.add(sWake);
  markNoPick(shuttleGroup);
  root.add(shuttleGroup);

  // 码头尖端停靠点（位于村栈桥正前方开阔深水处，完全避开南侧停泊游艇）
  const pierDock = pierPos(pierLen + 1.35, -0.35, WATER_Y + 0.03);
  const dockPos = new T.Vector3(pierDock[0], WATER_Y + 0.03, pierDock[2]);
  const ferryCurve = new T.CatmullRomCurve3(
    [
      dockPos.clone(),
      new T.Vector3(27.2, WATER_Y + 0.03, 17.8),
      new T.Vector3(24.8, WATER_Y + 0.03, 26.5),
      new T.Vector3(11.5, WATER_Y + 0.03, 36.5),
      new T.Vector3(-12.0, WATER_Y + 0.03, 36.5),
      new T.Vector3(-23.0, WATER_Y + 0.03, 26.2),
      new T.Vector3(-9.5, WATER_Y + 0.03, 25.4),
      new T.Vector3(11.5, WATER_Y + 0.03, 25.8),
      new T.Vector3(24.6, WATER_Y + 0.03, 20.5),
      dockPos.clone(),
    ],
    false,
    "catmullrom",
    0.45,
  );
  const dockTan = ferryCurve.getTangent(0.01);
  const dockYaw = Math.atan2(dockTan.x, dockTan.z);

  // 2 位乘船往返的动态游客：沿村栈桥步行登船 → 乘游船环游南湾 → 靠岸下船走回甜品站小憩再循环
  const pierPath: readonly [number, number, number][] = [
    [15.1, 0.056, 11.18],
    [17.3, 0.056, 11.23],
    [17.9, 0.056, 11.42],
    pierPos(-1.1, 0, 0.065),
    pierPos(0.0, -0.12, 0.08),
    pierPos(3.2, -0.12, deckY),
    pierPos(pierLen - 0.55, -0.18, deckY),
  ];
  const ferryGuests: FerryGuestActor[] = [
    { rig: buildWalker(SKY, 0x4b3532, true), sideOffset: -0.20, timeLag: 0 },
    { rig: buildWalker(BERRY, 0x3b2f38, false), sideOffset: 0.22, timeLag: 0.9 },
  ];
  for (const fg of ferryGuests) root.add(fg.rig.root);

  const ferry: ShuttleFerryActor = {
    root: shuttleGroup,
    onboardGroup,
    curve: ferryCurve,
    dockPos,
    dockYaw,
    pierPath,
    guests: ferryGuests,
  };

  // --- 5. 两艘轻划皮划艇（开阔西南/东岸浅湾，远离码头、帆船与游泳区，仅白天出现） ---
  const kayaks: KayakActor[] = [];
  const kayakSpecs = [
    { cx: -21.5, cz: 17.5, rx: 2.2, rz: 1.8, speed: 0.10, phase: 0.5, hull: CORAL, vest: CREAM },
    // East loop kept wholly seaward of the shoreline (min r/shore 1.036);
    // the old centre let the ellipse cross onto land (Jade 2026-12-16).
    { cx: 28.6, cz: 8.4, rx: 1.7, rz: 1.5, speed: 0.09, phase: 2.9, hull: MINT, vest: BUTTER },
  ] as const;
  for (const k of kayakSpecs) {
    const kg = new T.Group();
    const hull = new T.Mesh(parts.kayakHull, lambert(k.hull));
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.0, 1.0, 0.52);
    hull.position.y = 0.04;
    const torso = new T.Mesh(parts.kayakVest, lambert(k.vest));
    torso.position.y = 0.22;
    const kHead = new T.Mesh(parts.kayakerHead, skinMat);
    kHead.position.y = 0.42;
    const paddle = new T.Mesh(parts.paddleGeo, mastMat);
    paddle.rotation.z = Math.PI / 2 - 0.18;
    paddle.position.set(0, 0.26, 0.12);
    kg.add(hull, torso, kHead, paddle);
    markNoPick(kg);
    root.add(kg);
    kayaks.push({ root: kg, cx: k.cx, cz: k.cz, rx: k.rx, rz: k.rz, speed: k.speed, phase: k.phase });
  }

  // --- 6. 远景灯塔小范围柔和暖光（仅黄昏与夜晚开启） ---
  let beaconPivot: T.Group | undefined;
  const beamMat = new T.MeshBasicMaterial({
    color: 0xffe8b0,
    transparent: true,
    opacity: 0.0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const lanternCoreMat = new T.MeshBasicMaterial({
    color: 0xfff4cf,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  if (ridgeHeight) {
    const lhBaseY = ridgeHeight(MALIBU_LIGHTHOUSE.x, MALIBU_LIGHTHOUSE.z) + 0.07;
    beaconPivot = new T.Group();
    beaconPivot.name = "malibu_lighthouse_beacon";
    beaconPivot.position.set(MALIBU_LIGHTHOUSE.x, lhBaseY + 3.16, MALIBU_LIGHTHOUSE.z);
    beaconPivot.visible = false;
    const coneLen = 5.6;
    const coneGeo = new T.ConeGeometry(0.82, coneLen, 14, 1, true);
    coneGeo.translate(0, -coneLen / 2, 0);
    const beam = new T.Mesh(coneGeo, beamMat);
    beam.rotation.x = Math.PI / 2 + 0.08;
    beam.renderOrder = 14;
    beaconPivot.add(beam);
    const core = new T.Mesh(new T.SphereGeometry(0.18, 10, 8), lanternCoreMat);
    beaconPivot.add(core);
    markNoPick(beaconPivot);
    root.add(beaconPivot);
  }

  const phaseRef: { current: "morning" | "day" | "dusk" | "night" } = { current: "day" };
  // Visibility is the intersection of time of day and weather. Keep it
  // separate from animation so reduced motion and a frozen camera cannot
  // leave swimmers visible during a rain/snow preview.
  let wetWeather=false,umbrellaWeather=false;
  const walkers=[...strollers.map(s=>s.rig),...ferryGuests.map(f=>f.rig)];
  const syncUmbrellas=(rain:number)=>{
    const show=rain>(umbrellaWeather?.04:.08);
    if(show===umbrellaWeather)return;
    umbrellaWeather=show;
    // Also update the hand immediately when animation is frozen.
    for(const rig of walkers){
      rig.umbrella.visible=show;
      rig.armL.rotation.x=show?-1.25:0;
    }
  };
  // Rain clears every fair-weather outdoor scene: swimmers, picnic/cafe
  // guests, market tables and kayaks. Walkers stay, under umbrellas.
  const syncOutdoor=()=>{
    const dryDay=phaseRef.current==="day"&&!wetWeather;
    swimmersGroup.visible=dryDay;
    dayPeakGroup.visible=dryDay;
    outdoorFurnitureGroup.visible=!wetWeather && phaseRef.current!=="night";
    for(const k of kayaks)k.root.visible=dryDay;
  };
  root.userData.setCoastalWeather=(rain:number,snow:number)=>{
    // A little hysteresis avoids toggling during the weather fade.
    wetWeather=Math.max(rain,snow)>(wetWeather?.04:.08);
    syncOutdoor();
    syncUmbrellas(rain);
  };

  root.userData.setCoastalPhase = (phase: "morning" | "day" | "dusk" | "night") => {
    phaseRef.current = phase;
    const isDay = phase === "day";
    const isNight = phase === "night";
    const activeBeacon = isNight || phase === "dusk";

    syncOutdoor();
    for (const s of strollers) {
      // Keep two of the existing dusk walkers on their same paved circuit at
      // night. The separate coastal host still hides and pauses at bedtime.
      s.rig.root.visible = isNight ? s.nightAllowed : (isDay || s.quietAllowed);
    }
    for (const b of boats) {
      b.root.visible = !isNight || b.keepAtNight;
      b.mastLamp.visible = activeBeacon && b.root.visible;
    }
    for (const g of gulls) g.root.visible = !isNight;
    sCabinLamp.visible = activeBeacon;

    if (beaconPivot) beaconPivot.visible = activeBeacon;
    beamMat.opacity = isNight ? 0.09 : phase === "dusk" ? 0.06 : 0;
    lanternCoreMat.opacity = isNight ? 0.45 : phase === "dusk" ? 0.32 : 0;
  };

  root.userData.bindVisitorInstances = (combineTints=true) => bindCoastalVisitorInstances(root, new Set<T.BufferGeometry>([
    legGeo, armGeo, bodyGeo, headGeo, hairGeo, brimGeo, crownGeo, ribbonGeo,
    ...(combineTints?[ringGeo,gullBodyGeo,...Object.values(parts)]:[]),
  ]), combineTints ? new Set<T.BufferGeometry>([bodyGeo,hairGeo,ringGeo,...Object.values(parts)]) : undefined);
  root.userData.coastalLifeState = {
    gulls,
    boats,
    cars,
    ferry,
    kayaks,
    strollers,
    floatSwimmers,
    lapSwimmers,
    beaconPivot,
    phaseRef,
  } satisfies CoastalLifeState;
  return root;
}

/** 绑定并逐帧推进海鸥、6 艘分区帆船、停车场交替车队、环岛漫步与登船游客、海边游泳戏水与灯塔动画。 */
// Bounds enclose the complete route rather than the last pose. Otherwise a
// skipped boat or bird could never animate back into the visible view.
// Part translations are fixed for these rigs; rotation cannot lengthen a
// vector, and the only animated scale is the swimmer ripple (max 1.51).
function coastalRigRadius(node:T.Object3D, ripple?:T.Mesh):number {
  let radius=0;
  if(node instanceof T.Mesh){
    if(!node.geometry.boundingSphere)node.geometry.computeBoundingSphere();
    const sphere=node.geometry.boundingSphere;
    if(sphere)radius=sphere.center.length()+sphere.radius;
  }
  for(const child of node.children)radius=Math.max(radius,child.position.length()+coastalRigRadius(child,ripple));
  const scale=Math.max(Math.abs(node.scale.x),Math.abs(node.scale.y),Math.abs(node.scale.z),node===ripple?1.51:0);
  return scale*radius;
}

function coastalRouteBounds(root:T.Object3D,cx:number,cz:number,rx:number,rz:number,y:number,dy:number,ripple?:T.Mesh){
  const pad=coastalRigRadius(root,ripple)+.04;
  return new T.Box3(new T.Vector3(cx-rx-pad,y-dy-pad,cz-rz-pad),new T.Vector3(cx+rx+pad,y+dy+pad,cz+rz+pad));
}

export function bindCoastalLife(root: T.Object3D) {
  const host = root.getObjectByName("malibu_coastal_life_actors");
  const state = host?.userData.coastalLifeState as CoastalLifeState | undefined;
  if (!host || !state) return (_dt: number, _reduced: boolean, _camera?:T.Camera) => {};

  let elapsed = 5.5;
  const sPos = new T.Vector3();
  const sTan = new T.Vector3();

  const smooth01 = (v: number) => {
    const x = Math.max(0, Math.min(1, v));
    return x * x * (3 - 2 * x);
  };
  const shortestAngleDelta = (from: number, to: number) => {
    let d = ((to - from + Math.PI) % tau + tau) % tau - Math.PI;
    if (d < -Math.PI) d += tau;
    return d;
  };

  const applyCarStyle = (car: RoadCarActor, tripIndex: number) => {
    const idx = ((tripIndex % car.sequence.length) + car.sequence.length) % car.sequence.length;
    if (car.activeStyleIdx === idx) return;
    car.activeStyleIdx = idx;
    const style = car.sequence[idx]!;
    car.bodyMat.color.setHex(style.body);
    car.driverTorsoMat.color.setHex(style.outfit);
    car.roofMesh.visible = !style.convertible;
    car.driverGroup.visible = style.convertible;
  };

  const poseWalker = (rig: WalkerRig, x: number, y: number, z: number, yaw: number, walking: boolean, phase: number) => {
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = yaw;
    if (walking) {
      const swing = Math.sin(phase) * 0.54;
      rig.legL.rotation.x = swing;
      rig.legR.rotation.x = -swing;
      rig.armL.rotation.x = -swing * 0.65;
      rig.armR.rotation.x = swing * 0.65;
      rig.bodyGroup.position.y = Math.abs(Math.sin(phase)) * 0.028;
    } else {
      rig.legL.rotation.x = 0;
      rig.legR.rotation.x = 0;
      rig.armL.rotation.x = 0;
      rig.armR.rotation.x = 0;
      rig.bodyGroup.position.y = Math.sin(phase * 0.25) * 0.008;
    }
    // Keep the umbrella hand steady; the other arm can walk or shop.
    if(rig.umbrella.visible)rig.armL.rotation.x=-1.25;
  };

  const samplePolyline = (pts: readonly [number, number, number][], u: number): { x: number; y: number; z: number; dx: number; dz: number } => {
    const segLens: number[] = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = Math.hypot(pts[i + 1]![0] - pts[i]![0], pts[i + 1]![2] - pts[i]![2]);
      segLens.push(d);
      total += d;
    }
    let dist = Math.max(0, Math.min(1, u)) * total;
    for (let i = 0; i < segLens.length; i++) {
      const len = segLens[i]!;
      if (dist <= len || i === segLens.length - 1) {
        const f = len > 1e-4 ? dist / len : 0;
        const a = pts[i]!, b = pts[i + 1]!;
        return {
          x: lerp(a[0], b[0], f),
          y: lerp(a[1], b[1], f),
          z: lerp(a[2], b[2], f),
          dx: b[0] - a[0],
          dz: b[2] - a[2],
        };
      }
      dist -= len;
    }
    const last = pts[pts.length - 1]!;
    return { x: last[0], y: last[1], z: last[2], dx: 1, dz: 0 };
  };

  const CAR_CYCLE = 48.0;
  const FERRY_CYCLE = 56.0;

  const frustum=new T.Frustum(),clip=new T.Matrix4(),parentClip=new T.Matrix4();
  const bounds=new Map<T.Object3D,T.Box3>();
  const keep=(o:T.Object3D)=>{
    if(!cull)return true;
    const box=bounds.get(o);
    if(!box||!o.parent||!Number.isFinite(box.max.x))return true;
    if(!checkedParents.has(o.parent)){
      o.parent.updateWorldMatrix(true,false);
      frustum.setFromProjectionMatrix(parentClip.multiplyMatrices(clip,o.parent.matrixWorld),cull.coordinateSystem,cull.reversedDepth);
      // All members are under the coastal host or its beach-swimmer group;
      // cache the six planes for each parent once for this painted frame.
      const previous=parentFrusta.get(o.parent);
      if(previous)previous.copy(frustum);
      else parentFrusta.set(o.parent,frustum.clone());
      checkedParents.add(o.parent);
    }
    return parentFrusta.get(o.parent)!.intersectsBox(box);
  };
  const parentFrusta=new Map<T.Object3D,T.Frustum>();
  const checkedParents=new Set<T.Object3D>();
  let cull:T.Camera|undefined;
  // Lazy: desktop and offline consumers never pay to build mobile bounds.
  const prepareBounds=()=>{
    for(const a of state.gulls)bounds.set(a.root,coastalRouteBounds(a.root,a.cx,a.cz,a.rx,a.rz,a.baseY,.45));
    for(const a of state.boats)bounds.set(a.root,coastalRouteBounds(a.root,a.cx,a.cz,a.rx,a.rz,WATER_Y+.02,.032));
    for(const a of state.kayaks)bounds.set(a.root,coastalRouteBounds(a.root,a.cx,a.cz,a.rx,a.rz,WATER_Y+.01,.022));
    for(const a of state.floatSwimmers)bounds.set(a.root,coastalRouteBounds(a.root,a.cx,a.cz,a.driftR,a.driftR*.72,WATER_Y+.01,.025,a.ripple));
    for(const a of state.lapSwimmers)bounds.set(a.root,coastalRouteBounds(a.root,a.cx,a.cz,a.rx,a.rz,WATER_Y+.005,.018,a.ripple));
  };

  const stalePoses=new Map<T.Object3D,number>();
  const poseTime=(time:number,root:T.Object3D,visible:boolean,frozen:boolean)=>{
    if(!visible)return undefined;
    if(!keep(root)){
      if(!frozen)stalePoses.set(root,time);
      return undefined;
    }
    // If Reduced Motion was turned on while a route was off-screen, show
    // the last pose that would have been sampled, even if weather has since
    // hidden and shown it again while the clock was paused.
    const pending=stalePoses.get(root);
    stalePoses.delete(root);
    return frozen?pending:time;
  };

  const applyCarAndPedestrianRoutes=(t:number,isNight:boolean)=>{
    // 3. 停车场双车位交替接力车队
    const localCarT = ((t % CAR_CYCLE) + CAR_CYCLE) % CAR_CYCLE;
    for (const car of state.cars) {
      const tripIdx = car.bay === 0 ? Math.floor((t + 24.0) / CAR_CYCLE) : Math.floor(t / CAR_CYCLE);
      applyCarStyle(car, tripIdx);

      let mode: "parked" | "arriving" | "departing" = "parked";
      let seg = 0;
      if (car.bay === 0) {
        if (localCarT >= 13.5 && localCarT < 24.0) {
          mode = "departing";
          seg = (localCarT - 13.5) / 10.5;
        } else if (localCarT >= 24.0 && localCarT < 35.0) {
          mode = "arriving";
          seg = (localCarT - 24.0) / 11.0;
        }
      } else {
        if (localCarT < 11.0) {
          mode = "arriving";
          seg = localCarT / 11.0;
        } else if (localCarT >= 37.5) {
          mode = "departing";
          seg = (localCarT - 37.5) / 10.5;
        }
      }

      car.root.rotation.order = "YXZ";
      if (mode === "parked") {
        const bayPos = PARKING_BAYS[car.bay];
        car.root.position.set(bayPos.x, bayPos.y + 0.02, bayPos.z);
        car.root.rotation.y = 0;
        car.root.rotation.x = 0;
        car.root.scale.setScalar(1);
        for (const hl of car.headLights) hl.visible = false;
      } else if (mode === "arriving") {
        // One continuous ease-out over the whole approach: speed bleeds
        // off gradually from mid-route and reaches zero at the bay, so
        // the car creeps into the parking shed instead of braking late
        // and stopping abruptly (Jade 2026-12-16).
        const eased = 1 - Math.pow(1 - seg, 1.65);
        const u = Math.max(0, Math.min(1, 1 - eased));
        const uNext = Math.max(0, u - 0.005);
        const [x0, y0, z0] = coastalBayRoadPoint(car.bay, u, -0.25, 0.02);
        const [x1, y1, z1] = coastalBayRoadPoint(car.bay, uNext, -0.25, 0.02);
        const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
        const horiz = Math.hypot(dx, dz) || 1e-4;
        car.root.position.set(x0, y0, z0);
        // Straighten into the bay gradually, never snap the yaw at rest.
        const roadYaw = Math.atan2(dx, dz);
        const straighten = smooth01((0.06 - u) / 0.06);
        car.root.rotation.y = roadYaw + shortestAngleDelta(roadYaw, 0) * straighten;
        car.root.rotation.x = -Math.atan2(dy, horiz);
        const farFade = u > 0.92 ? Math.max(0.001, (1 - u) / 0.08) : 1;
        car.root.scale.setScalar(farFade);
        for (const hl of car.headLights) hl.visible = true;
      } else {
        const u = seg < 0.15
          ? 0.09 * Math.pow(seg / 0.15, 1.55)
          : 0.09 + 0.91 * ((seg - 0.15) / 0.85);
        const uNext = Math.min(1, u + 0.005);
        const [x0, y0, z0] = coastalBayRoadPoint(car.bay, u, 0.25, 0.02);
        const [x1, y1, z1] = coastalBayRoadPoint(car.bay, uNext, 0.25, 0.02);
        const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
        const horiz = Math.hypot(dx, dz) || 1e-4;
        const fwdYaw = Math.atan2(dx, dz);
        let yaw = fwdYaw;
        if (seg < 0.07) {
          yaw = 0;
        } else if (seg < 0.17) {
          const turnT = smooth01((seg - 0.07) / 0.10);
          const turnDir = car.bay === 0 ? Math.PI : -Math.PI;
          const midYaw = turnDir * turnT;
          yaw = midYaw + shortestAngleDelta(midYaw, fwdYaw) * turnT;
        }
        car.root.position.set(x0, y0, z0);
        car.root.rotation.y = yaw;
        car.root.rotation.x = seg < 0.12 ? 0 : -Math.atan2(dy, horiz);
        const farFade = u > 0.92 ? Math.max(0.001, (1 - u) / 0.08) : 1;
        car.root.scale.setScalar(farFade);
        for (const hl of car.headLights) hl.visible = true;
      }
    }

    // Walk the paved branch to a shop, face its counter for a purchase
    // pause, then return to the same point on the ring before continuing.
    for(const [i,s] of state.strollers.entries()){
      if(!s.rig.root.visible)continue;
      const p=sampleShoppingWalk(t,i,s.speed,s.direction,s.timeOffset);
      poseWalker(s.rig,p.x,p.y+.004,p.z,p.yaw,p.walking,t*6.8*s.speed+s.timeOffset);
      if(p.shopping){
        // A restrained reach toward the counter while the feet stay still.
        s.rig.armR.rotation.x=-.36-.14*sin(t*2.1+i);
      }
    }

    // 5. 摆渡游船＋码头登船/出海/归岸循环游客
    const fT = ((t % FERRY_CYCLE) + FERRY_CYCLE) % FERRY_CYCLE;
    const bob = sin(t * 1.6) * 0.026;
    if (fT < 11.0) {
      // 游船在码头静候，两位游客沿栈桥走来登船
      state.ferry.root.position.set(state.ferry.dockPos.x, state.ferry.dockPos.y + bob, state.ferry.dockPos.z);
      state.ferry.root.rotation.y = state.ferry.dockYaw;
      state.ferry.root.rotation.z = sin(t * 1.3) * 0.032;
      const boarded = fT >= 9.5;
      state.ferry.onboardGroup.visible = !isNight && boarded;
      for (const fg of state.ferry.guests) {
        if (isNight || boarded) {
          fg.rig.root.visible = false;
        } else {
          fg.rig.root.visible = true;
          const walkProg = Math.min(1, Math.max(0, (fT - fg.timeLag) / 8.2));
          const p = samplePolyline(state.ferry.pierPath, walkProg);
          const len = Math.hypot(p.dx, p.dz) || 1;
          const nx = -p.dz / len, nz = p.dx / len;
          poseWalker(
            fg.rig,
            p.x + nx * fg.sideOffset,
            p.y,
            p.z + nz * fg.sideOffset,
            Math.atan2(p.dx, p.dz),
            walkProg < 0.99,
            t * 6.4 + fg.timeLag,
          );
        }
      }
    } else if (fT < 45.0) {
      // 游船载客环游开阔南湾海域
      const su = smooth01((fT - 11.0) / 34.0);
      state.ferry.curve.getPointAt(su, sPos);
      state.ferry.curve.getTangentAt(su, sTan);
      state.ferry.root.position.set(sPos.x, sPos.y + bob, sPos.z);
      state.ferry.root.rotation.y = Math.atan2(sTan.x, sTan.z);
      state.ferry.root.rotation.z = sin(t * 1.3) * 0.045;
      state.ferry.onboardGroup.visible = !isNight;
      for (const fg of state.ferry.guests) fg.rig.root.visible = false;
    } else {
      // 游船返港靠岸，游客下船走回广场小憩
      state.ferry.root.position.set(state.ferry.dockPos.x, state.ferry.dockPos.y + bob, state.ferry.dockPos.z);
      state.ferry.root.rotation.y = state.ferry.dockYaw;
      state.ferry.root.rotation.z = sin(t * 1.3) * 0.032;
      state.ferry.onboardGroup.visible = false;
      for (const fg of state.ferry.guests) {
        if (isNight) {
          fg.rig.root.visible = false;
        } else {
          fg.rig.root.visible = true;
          const retProg = Math.min(1, Math.max(0, (fT - 45.2 - fg.timeLag * 0.7) / 8.0));
          const p = samplePolyline(state.ferry.pierPath, 1 - retProg);
          const len = Math.hypot(p.dx, p.dz) || 1;
          const nx = -p.dz / len, nz = p.dx / len;
          const walking = retProg < 0.98;
          poseWalker(
            fg.rig,
            p.x + nx * fg.sideOffset,
            p.y,
            p.z + nz * fg.sideOffset,
            Math.atan2(-p.dx, -p.dz),
            walking,
            t * 6.4 + fg.timeLag,
          );
        }
      }
    }
  };

  const apply = (time:number,frozen=false) => {
    const isNight = state.phaseRef.current === "night";

    // 1. 海鸥
    for (const gull of state.gulls) {
      const t=poseTime(time,gull.root,gull.root.visible,frozen);
      if(t===undefined)continue;
      const a = t * gull.speed + gull.phase;
      const x = gull.cx + cos(a) * gull.rx;
      const z = gull.cz + sin(a) * gull.rz;
      const dx = -sin(a) * gull.rx;
      const dz = cos(a) * gull.rz;
      const y = gull.baseY + sin(a * 2 + gull.phase) * 0.45;
      gull.root.position.set(x, y, z);
      gull.root.rotation.y = Math.atan2(dx, dz);
      const glide = Math.max(0.25, sin(t * 0.7 + gull.phase) * 0.5 + 0.65);
      const flap = sin(t * gull.flapSpeed + gull.phase * 3) * 0.52 * glide;
      gull.wingL.rotation.z = flap;
      gull.wingR.rotation.z = -flap;
    }

    // 2. 6 艘分散在各大海域的动态帆船
    for (const boat of state.boats) {
      const t=poseTime(time,boat.root,boat.root.visible,frozen);
      if(t===undefined)continue;
      const a = t * boat.speed * boat.dir + boat.phase;
      const x = boat.cx + cos(a) * boat.rx;
      const z = boat.cz + sin(a) * boat.rz;
      const dx = -sin(a) * boat.rx * boat.dir;
      const dz = cos(a) * boat.rz * boat.dir;
      const bob = sin(t * 1.45 + boat.phase) * 0.032;
      boat.root.position.set(x, WATER_Y + 0.02 + bob, z);
      boat.root.rotation.y = Math.atan2(dx, dz);
      boat.root.rotation.z = sin(t * 1.15 + boat.phase) * 0.055;
    }

    if(!frozen) applyCarAndPedestrianRoutes(time,isNight);

    // 6. 白天皮划艇
    for (const k of state.kayaks) {
      const t=poseTime(time,k.root,k.root.visible,frozen);
      if(t===undefined)continue;
      const a = t * k.speed + k.phase;
      const x = k.cx + cos(a) * k.rx;
      const z = k.cz + sin(a) * k.rz;
      const dx = -sin(a) * k.rx;
      const dz = cos(a) * k.rz;
      k.root.position.set(x, WATER_Y + 0.01 + sin(t * 2.1 + k.phase) * 0.022, z);
      k.root.rotation.y = Math.atan2(dx, dz);
      k.root.rotation.z = sin(t * 2.6 + k.phase) * 0.06;
    }

    // 7. 白天浅滩游泳圈戏水 & 海滨游泳游客
    if (state.phaseRef.current === "day") {
      for (const fs of state.floatSwimmers) {
        const t=poseTime(time,fs.root,!!fs.root.parent?.visible,frozen);
        if(t===undefined)continue;
        const a = t * 0.35 + fs.phase;
        fs.root.position.set(
          fs.cx + cos(a) * fs.driftR,
          WATER_Y + 0.01 + sin(t * 2.2 + fs.phase) * 0.025,
          fs.cz + sin(a * 0.85) * fs.driftR * 0.72,
        );
        fs.root.rotation.y = t * 0.25 + fs.phase;
        fs.root.rotation.z = sin(t * 1.9 + fs.phase) * 0.07;
        const rPulse = 1 + 0.24 * ((t * 0.55 + fs.phase) % 1);
        fs.ripple.scale.setScalar(rPulse);
      }
      for (const ls of state.lapSwimmers) {
        const t=poseTime(time,ls.root,!!ls.root.parent?.visible,frozen);
        if(t===undefined)continue;
        const a = t * ls.speed + ls.phase;
        const x = ls.cx + cos(a) * ls.rx;
        const z = ls.cz + sin(a) * ls.rz;
        const dx = -sin(a) * ls.rx;
        const dz = cos(a) * ls.rz;
        ls.root.position.set(x, WATER_Y + 0.005 + sin(t * 3.0 + ls.phase) * 0.018, z);
        ls.root.rotation.y = Math.atan2(dx, dz);
        const stroke = t * 4.6 + ls.phase;
        ls.armL.rotation.x = Math.sin(stroke) * 0.72;
        ls.armR.rotation.x = -Math.sin(stroke) * 0.72;
        ls.ripple.scale.set(0.95 + Math.sin(stroke) * 0.14, 1, 1.35 + Math.cos(stroke) * 0.16);
      }
    }

    if (!frozen && state.beaconPivot?.visible) {
      state.beaconPivot.rotation.y = time * 0.30;
    }
  };

  apply(elapsed);

  return (dt: number, reduced: boolean, camera?:T.Camera) => {
    if ((!reduced && (!(dt > 0) || !Number.isFinite(dt))) || (reduced && !stalePoses.size)) return;
    for (let p: T.Object3D | null = host; p; p = p.parent) if (!p.visible) return;
    cull=camera;
    if(camera){
      if(!bounds.size)prepareBounds();
      camera.updateWorldMatrix(true,false);
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      checkedParents.clear();
    }
    // The shared coast clock advances even while individual routes cannot
    // be seen. Sampling the current time on re-entry cannot jump the phase.
    if(!reduced)elapsed += Math.min(dt, 0.1);
    apply(elapsed,reduced);
  };
}
