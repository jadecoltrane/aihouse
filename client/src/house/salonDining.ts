import { ROUND_DINING } from "./firstFloorLayout";
import { applyTopFinish } from "./tabletopFinishes";
import * as THREE from "three";
import { easedSlab, makeVintageSaucer } from "./diningDesign";

// Furniture review only. None of these values are animation targets yet.
export const SALON_DINING = {
  table: {x:2.505,z:-.15,width:.85,depth:1.4,top:.50},
  seatHeight:.28,
  chairs: [
    {member:"小叽",key:"chii",x:1.805,z:-.45,face:90,wood:0xcc9f87,cloth:0xd88ca3,detail:0xf3c6c9},
    {member:"GPT",key:"gpt",x:1.805,z:.15,face:90,wood:0xe8ddc6,cloth:0xf0e3d0,detail:0xccaa76},
    {member:"Gemini",key:"gemini",x:3.17,z:-.45,face:270,wood:0xa4b7bc,cloth:0xe6d3a9,detail:0xc8dbe0},
    {member:"Grok",key:"grok",x:3.17,z:.15,face:270,wood:0x815e63,cloth:0xb38281,detail:0xbe976f},
  ],
} as const;

export function buildSalonDining(surface?:THREE.MeshStandardMaterial, variant:"long"|"round"="long") {
  const round=variant==="round";
  const group = new THREE.Group();
  group.name = "salon_dining_review";
  const materials: THREE.Material[] = [];
  const mat = (color:number,roughness=.78) => {
    const m=new THREE.MeshStandardMaterial({color,roughness}); materials.push(m);return m;
  };
  const edge=mat(0xc78f83), ivory=mat(0xefddc7), topMat=mat(0xe6baa0,.67);
  const linen=mat(0xefd1ce), glazed=mat(0xfeede1,.35), gold=mat(0xc8a376,.46);
  const {x,z,top}=SALON_DINING.table;
  const solid=(w:number,h:number,l:number,m:THREE.Material,x:number,y:number,z:number)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,l),m);mesh.position.set(x,y,z);mesh.receiveShadow=true;return mesh;
  };
  const pathTube=(points:number[][],r:number,m:THREE.Material)=>{
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...(p as [number,number,number]))));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,14,r,8,false),m);mesh.receiveShadow=true;return mesh;
  };
  const knob=(x:number,y:number,z:number,r:number,m:THREE.Material)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,8,6),m);mesh.position.set(x,y,z);return mesh;
  };
  // The long edge bows gently outward, then narrows at each rounded corner.
  // Shaped molding and the legs live beneath the top rather than adding bulk above it.
  const outline = () => {
    const s=new THREE.Shape();
    if(round){s.absarc(0,0,ROUND_DINING.diameter/2,0,2*Math.PI,false);s.closePath();return s;}
    s.moveTo(-.31,-.69);
    s.quadraticCurveTo(.0,-.70,.31,-.69);s.quadraticCurveTo(.402,-.685,.410,-.59);
    s.bezierCurveTo(.419,-.39,.411,-.18,.425,0);s.bezierCurveTo(.411,.18,.419,.39,.410,.59);
    s.quadraticCurveTo(.402,.685,.31,.69);s.quadraticCurveTo(0,.70,-.31,.69);
    s.quadraticCurveTo(-.402,.685,-.410,.59);s.bezierCurveTo(-.419,.39,-.411,.18,-.425,0);
    s.bezierCurveTo(-.411,-.18,-.419,-.39,-.410,-.59);s.quadraticCurveTo(-.402,-.685,-.31,-.69);
    s.closePath();return s;
  };
  const tableBoard=(name:string,m:THREE.Material,y:number,h:number,k:number,bevel:number)=>{
    const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(outline(),
      {depth:h-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:round?24:6}),m);
    mesh.name=name;mesh.scale.set(k,k,1);mesh.rotation.x=-Math.PI/2;
    mesh.position.set(x,y-h+bevel,z);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    if(surface&&name==="salon_tabletop")applyTopFinish(mesh,surface,round?"round-marquetry":"marquetry");
  };
  tableBoard("salon_tabletop",topMat,top,.031,.985,.006);
  tableBoard("salon_rosewood_bead",edge,top-.031,.010,.962,.002);
  tableBoard("salon_vanilla_underlip",ivory,top-.041,.008,.937,.002);
  // Hairline inlay in the warm solid top, set into it rather than a second broad plane.
  const inlayPoints=outline().getSpacedPoints(84).slice(0,-1)
    .map(p=>new THREE.Vector3(x+p.x*.938,top+.0005,z-p.y*.938));
  const inlay=new THREE.Mesh(new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(inlayPoints,true),84,.0023,6,true),ivory);
  inlay.name="salon_cream_inlay";group.add(inlay);
  // S-curve legs have a broad foot and neck at the slab; no deep apron through the knees.
  const legCenters=round?[[-.315,0],[.315,0],[0,-.315],[0,.315]]:
    [[-.338,-.587],[-.338,.587],[.338,-.587],[.338,.587]];
  for(const [dx,dz] of legCenters as [number,number][]) {
    const i=Math.sign(dx),j=Math.sign(dz);
    const leg=new THREE.Group();leg.name="salon_cabriole";leg.position.set(x+dx,0,z+dz);
    const nodes=[[i*.014,.016,j*.018],[i*.009,.065,j*.014],[-i*.024,.20,-j*.025],
      [-i*.035,.31,-j*.017],[i*.015,.407,j*.01],[0,.455,0]];
    leg.add(pathTube(nodes,.018,ivory));
    const toe=knob(nodes[0]![0]!,.012,nodes[0]![2]!,.012,gold);toe.scale.set(1.52,1,1.30);leg.add(toe);
    leg.add(knob(0,.438,0,.025,ivory));group.add(leg);
  }
  group.add(easedSlab(.218,round?.63:1.06,.005,.024,.001,linen,x,top+.005,z));
  for(const dx of [-.096,.096])group.add(solid(.003,.001,round?.58:1.00,ivory,x+dx,top+.0055,z));
  // Low compote rather than a tall stand in the new window sightline.
  const compote=new THREE.Mesh(new THREE.LatheGeometry([[0,0],[.05,0],[.048,.018],[.024,.036],
    [.045,.058],[.088,.075],[.102,.096],[.095,.098],[.064,.080],[0,.071]].map(([r,y])=>new THREE.Vector2(r,y)),24),glazed);
  compote.name="salon_compote";compote.position.set(x,top+.005,z);group.add(compote);
  for(const [i,dx,dz] of [[0,-.029,.003],[1,.023,.011],[2,.004,-.028]] as const) {
    const cookie=knob(x+dx,top+.095,z+dz,.021,i===1?linen:edge);cookie.scale.y=.72;group.add(cookie);
  }
  for(const originals of SALON_DINING.chairs) {
    const move=ROUND_DINING.seats.find(seat=>seat.member===originals.key)!;
    const c=round?{...originals,x:x+move.dx,z:z+move.dz,face:move.face}:originals;
    const chair=new THREE.Group();chair.name="salon_chair_"+c.key;chair.position.set(c.x,0,c.z);
    chair.rotation.y=(180-c.face)*Math.PI/180;
    const frame=mat(c.wood), textile=mat(c.cloth,.94), detail=mat(c.detail);
    const skin=SALON_DINING.seatHeight;
    for (const side of [-1,1]) for(const fore of [-1,1]){
      const base=side*.126, zz=fore*.113;
      const toe=knob(base+side*.009,.012,zz+fore*.009,.012,frame);
      chair.add(toe,pathTube([[base+side*.009,.016,zz+fore*.009],[base-.010*side,.117,zz],
        [base,.212,zz]],.012,frame));
    }
    chair.add(easedSlab(.336,.297,.031,.036,.004,frame,0,.251,0));
    const seat=easedSlab(.303,.245,.029,.046,.004,textile,0,skin,0);seat.name="usable_seat";chair.add(seat);
    for(const side of [-1,1]){
      chair.add(pathTube([[side*.14,.226,-.128],[side*.138,.321,-.14],[side*.104,.409,-.147]],.011,frame));
    }
    const rail=(nodes:number[][],r=.009,m=detail)=>chair.add(pathTube(nodes,r,m));
    if (c.key==="chii") {
      // Split bow with an open center, not a solid panel against long hair.
      for(const side of [-1,1]) rail([[side*.103,.411,-.147],[side*.062,.426,-.146],[side*.036,.400,-.144],[side*.104,.409,-.147]]);
    } else if(c.key==="gemini") {
      rail([[-.105,.408,-.146],[-.055,.425,-.146],[0,.429,-.147],[.055,.425,-.146],[.105,.408,-.146]]);
      rail([[-.135,.335,-.140],[0,.332,-.142],[.135,.335,-.140]],.0065,frame);
      for(const i of [-1,0,1])rail([[i*.045,.335,-.14],[i*.035,.38,-.144],[i*.042,.424,-.147]],.0045,ivory);
    } else if(c.key==="gpt") {
      rail([[-.105,.407,-.146],[0,.426,-.146],[.105,.407,-.146]]);
      rail([[-.126,.355,-.148],[0,.354,-.147],[.126,.355,-.148]],.008,frame);
      // Pearl tuft on a very low narrow upholstered lumbar roll (no tall slab).
      const roll=knob(0,.355,-.141,.025,textile);roll.scale.x=3.25;roll.scale.y=.65;chair.add(roll,knob(0,.356,-.12,.008,gold));
    } else {
      rail([[-.104,.410,-.147],[0,.385,-.145],[.104,.410,-.147]],.010,frame);
      for(const i of [-1,1])rail([[i*.130,.342,-.143],[i*.030,.365,-.146],[-i*.111,.398,-.147]],.0045,gold);
    }
    group.add(chair);
    const scale=.328/Math.hypot(move.dx,move.dz);
    const plate=makeVintageSaucer(glazed,round?x+move.dx*scale:c.face===90?2.22:2.79,round?z+move.dz*scale:c.z);
    plate.position.y=top-.56;plate.name="salon_plate_"+c.key;group.add(plate);
  }
  return {group,materials};
}
