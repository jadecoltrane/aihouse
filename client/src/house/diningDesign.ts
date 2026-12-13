import * as THREE from "three";

/** A small material study, not a different room style. Dimensions use house H units. */
export const DINING_DESIGN_PALETTE = {
  oakPatina: 0xf2ece5, // glaze over the honey-oak grain
  smokedOak: 0xa78163,
  wornOakEdge: 0xbd9b79,
  roseVelvet: 0xc58f96,
  rosePiping: 0x9d6870,
  sagePaint: 0x9ca48c,
  sageWear: 0xb3b59d,
  caneBase: 0xf2e8d8,
  caneLight: 0xe3caa3,
  caneShadow: 0xa78660,
} as const;

export const DINING_DESIGN_IDS = {
  rose: "dining_seat_w1",
  sage: "dining_seat_e1",
} as const;

export type VintageChairKind = keyof typeof DINING_DESIGN_IDS;
export type DiningFinish = {
  tableWood: THREE.MeshStandardMaterial;
  oak: THREE.MeshStandardMaterial;
  oakEdge: THREE.MeshStandardMaterial;
  rose: THREE.MeshStandardMaterial;
  roseEdge: THREE.MeshStandardMaterial;
  sage: THREE.MeshStandardMaterial;
  sageEdge: THREE.MeshStandardMaterial;
  cane: THREE.MeshStandardMaterial;
};

type ChairSpec = {
  worldX: number; worldZ: number; angle: number;
  top: number; padWidth: number; padDepth: number; frameWidth: number; frameDepth: number;
};

/** A physically eased solid piece: top/underside preserve their exact design heights. */
export function easedSlab(
  width: number, depth: number, thickness: number, radius: number, edge: number,
  material: THREE.Material, x: number, top: number, z: number,
) {
  const hw = width / 2 - edge, hd = depth / 2 - edge;
  const r = Math.min(radius, hw * 0.5, hd * 0.5);
  const shape = new THREE.Shape();
  shape.moveTo(-hw+r,-hd);
  shape.lineTo(hw-r,-hd); shape.quadraticCurveTo(hw,-hd,hw,-hd+r);
  shape.lineTo(hw,hd-r); shape.quadraticCurveTo(hw,hd,hw-r,hd);
  shape.lineTo(-hw+r,hd); shape.quadraticCurveTo(-hw,hd,-hw,hd-r);
  shape.lineTo(-hw,-hd+r); shape.quadraticCurveTo(-hw,-hd,-hw+r,-hd);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth:thickness-2*edge, bevelEnabled:true, bevelSize:edge, bevelThickness:edge, bevelSegments:edge<.006?1:2, curveSegments:radius<.04?2:4,
  });
  const mesh = new THREE.Mesh(geo,material);
  mesh.rotation.x = -Math.PI/2;
  mesh.position.set(x, top-thickness+edge, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** A lathe profile keeps furniture on the existing contact points and inside its footprint. */
function turned(
  points: readonly (readonly [number,number])[], material: THREE.Material, x: number, z: number,
) {
  const geo = new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)), 12);
  const mesh = new THREE.Mesh(geo,material);
  mesh.position.set(x,0,z);
  mesh.receiveShadow = true;
  return mesh;
}

function shapedRail(
  nodes: readonly (readonly [number,number,number])[], radius: number, material: THREE.Material,
) {
  const path = new THREE.CatmullRomCurve3(nodes.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 10, radius, 6, false),material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Table occupies the original x/z extent; no apron is added in the contact zone. */
export function makeVintageDiningTop(material: THREE.Material) {
  const top = easedSlab(.85, 1.4, .05, .048, .006, material, 2.505, .56, -.15);
  top.castShadow = true;
  return top;
}

/** A glaze lip rather than a solid puck. Maximum radius, supported bottom and
 * rim height still match the prototype target calibration. */
export function makeVintageSaucer(material: THREE.Material, x: number, z: number) {
  const y=.56;
  return turned([[0,y],[.043,y],[.055,y+.003],[.071,y+.008],[.088,y+.012],
    [.095,y+.018],[.094,y+.022],[.088,y+.021],[.078,y+.016],
    [.067,y+.010],[.048,y+.006],[0,y+.006]],material,x,z);
}

export function makeVintageDiningLeg(material: THREE.Material, x: number, z: number) {
  return turned([
    [0,0],[.011,0],[.016,.022],[.017,.115],[.013,.245],
    [.019,.316],[.021,.35],[.019,.375],[.024,.395],
    [.024,.418],[.018,.438],[.023,.466],[.023,.51],[0,.51],
  ],material,x,z);
}

/** Two deliberately different antiques, not a single recolored medallion set. */
export function makeVintageDiningChair(kind: VintageChairKind, s: ChairSpec, m: DiningFinish) {
  const chair = new THREE.Group();
  chair.position.set(s.worldX,0,s.worldZ);
  chair.rotation.y = s.angle;
  const rose = kind === "rose";
  const wood = rose ? m.oak : m.sage;
  const accents = rose ? m.oakEdge : m.sageEdge;
  const fabric = rose ? m.rose : m.cane;
  const frameTop = s.top - .028, legTop = frameTop - .035;
  const mx = s.frameWidth/2, mz = s.frameDepth/2;
  const lx = mx-.033, lz = mz-.031;
  const name = (mesh: THREE.Mesh,id:string) => { mesh.name=id;chair.add(mesh); };
  for(const [i,[x,z]] of [[-lx,-lz],[lx,-lz],[-lx,lz],[lx,lz]].entries()) {
    const leg = rose
      ? turned([[0,0],[.010,0],[.012,legTop*.22],[.011,legTop*.50],
        [.015,legTop*.63],[.017,legTop*.75],[.013,legTop*.87],[.016,legTop],[0,legTop]],wood,x!,z!)
      : turned([[0,0],[.009,0],[.013,legTop*.08],[.011,legTop*.70],
        [.015,legTop*.90],[.017,legTop],[0,legTop]],wood,x!,z!);
    name(leg,`leg_${i+1}`);
  }
  name(easedSlab(s.frameWidth,s.frameDepth,.035,.033,.004,wood,0,frameTop,0),"seat_frame");
  name(easedSlab(s.padWidth,s.padDepth,.028,.037,.004,fabric,0,s.top,0),"usable_seat");
  // Softer grain and a deliberately visible sewn seam, but no forward lip or step.
  if (rose) name(easedSlab(s.padWidth,s.padDepth,.005,.040,.001,m.roseEdge,0,s.top-.014,0),"velvet_piping");
  // Only two side stiles; no medallion or high broad panel behind the head.
  const railZ = rose ? -mz-.002 : -mz+.028; // never widen either original floor envelope
  for(const side of [-1,1] as const) {
    const path = rose
      ? [[side*(mx-.030),frameTop-.012,railZ+.013],
         [side*(mx-.029),s.top+.048,railZ-.006],
         [side*(mx-.037),s.top+.119,railZ-.009],
         [side*(mx-.067),s.top+.144,railZ-.008]] as const
      : [[side*(mx-.031),frameTop-.013,railZ+.012],
         [side*(mx-.028),s.top+.067,railZ-.011],
         [side*(mx-.035),s.top+.128,railZ-.013]] as const;
    const r = rose ? .011 : .012;
    name(shapedRail(path,r,wood), side<0?"back_stile_left":"back_stile_right");
    const end=path.at(-1)!;
    const cap=new THREE.Mesh(new THREE.SphereGeometry(r,8,5),accents);
    cap.position.set(end[0],end[1],end[2]);
    name(cap,side<0?"worn_cap_left":"worn_cap_right");
  }
  if (!rose) {
    // Green bistro chair: one low bowed rail, woven cane seat, and an entirely open back.
    const y=s.top+.128;
    const bow = [[-mx+.035,y,railZ-.013],[-mx*.36,y+.018,railZ-.013],
        [mx*.36,y+.018,railZ-.013],[mx-.035,y,railZ-.013]] as const;
    name(shapedRail(bow,.011,accents),"bowed_bistro_rail");
  }
  return chair;
}
