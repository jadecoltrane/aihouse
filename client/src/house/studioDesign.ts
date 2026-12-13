import { applyTopFinish } from "./tabletopFinishes";
import * as T from "three";
import { easedSlab } from "./diningDesign";

/** Opt-in furniture study. These dimensions do not enable character actions. */
export const STUDIO_STUDY = {
  table: {x:-1.65,z:-1.10,width:1.80,depth:.90,top:.52},
  seatHeight:.28,
  matH:.004,
  poufZ:.14,
  stations:[
    {id:"chii",name:"小叽",x:-2.10,z:-1.79,laptopZ:-1.39,face:180,wood:0xf3afa9,cloth:0xff85b3,trim:0xe8b8c7},
    {id:"gemini",name:"Gemini",x:-1.20,z:-1.79,laptopZ:-1.39,face:180,wood:0x93bdce,cloth:0x99daf7,trim:0xe7e1d2},
    {id:"gpt",name:"GPT",x:-2.10,z:-.41,laptopZ:-.81,face:0,wood:0xded1b7,cloth:0xffdd92,trim:0xbf9f69},
    {id:"grok",name:"Grok",x:-1.20,z:-.41,laptopZ:-.81,face:0,wood:0xb37598,cloth:0xdf9bdd,trim:0xc69a72},
  ],
} as const;

export function buildStudioStudy(surface?:T.MeshStandardMaterial, ivory = false) {
  const g=new T.Group();g.name="studio_study_design";
  const materials:T.Material[]=[];
  function mat(color:number,roughness=.80){
    const m=new T.MeshStandardMaterial({color,roughness});materials.push(m);return m;
  }
  const pearl=mat(ivory?0xfff4df:0xede0cd,.72), rail=mat(ivory?0xffb7cb:0xc8a17f,.74),
    topMat=mat(ivory?0xfff8e9:0xd5ac90,.66), brass=mat(ivory?0xc9a778:0xbb9066,.43);
  function ball(x:number,y:number,z:number,r:number,m:T.Material){
    const o=new T.Mesh(new T.SphereGeometry(r,r<.015?6:10,r<.015?4:7),m);o.position.set(x,y,z);return o;
  }
  function tube(path:number[][],r:number,m:T.Material){
    const pts=path.map(([x,y,z])=>new T.Vector3(x,y,z));
    return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),r<.015?6:10,r,5,false),m);
  }
  const {x,z,width,depth,top}=STUDIO_STUDY.table;
  const slab=easedSlab(width,depth,.044,.09,.007,topMat,x,top,z);slab.name="studio_writing_surface";slab.castShadow=true;g.add(slab);
  if(surface)applyTopFinish(slab,surface,ivory?"french-ivory":"satin-ash");
  g.add(easedSlab(1.758,.858,.012,.083,.003,pearl,x,top-.044,z));
  if(ivory){
    // A hairline champagne inlay on the tabletop fascia, not a thick band or a new elevation.
    g.add(easedSlab(1.802,.902,.003,.091,.0007,brass,x,top-.023,z));
  }
  for(const side of [-1,1]){
    // Drawers are in the short ends only, leaving both seated long edges open.
    const drawer=new T.Mesh(new T.BoxGeometry(.155,.074,.47),pearl);
    drawer.position.set(x+side*.766,.435,z);g.add(drawer);
    const front=new T.Mesh(new T.BoxGeometry(.012,.060,.408),rail);
    front.position.set(x+side*.849,.435,z);g.add(front);
    // Framed drawer fronts and paired brass pulls on the short sides; knees remain clear.
    for(const dy of [-.022,.022]){
      const bead=new T.Mesh(new T.BoxGeometry(.006,.006,.389),pearl);
      bead.position.set(x+side*.858,.435+dy,z);g.add(bead);
    }
    for(const dz of [-.193,.193]){
      const bead=new T.Mesh(new T.BoxGeometry(.006,.038,.006),pearl);
      bead.position.set(x+side*.858,.435,z+dz);g.add(bead);
    }
    for(const dz of [-.076,.076])g.add(ball(x+side*.860,.436,z+dz,.010,brass));
    for(const end of [-1,1]){
      const xx=x+side*.785, zz=z+end*.358;
      g.add(tube([[xx+side*.024,.015,zz+end*.022],[xx+side*.012,.079,zz+end*.015],
        [xx-side*.023,.242,zz-end*.018],[xx-side*.006,.394,zz],[xx,.476,zz]],.021,pearl));
      g.add(ball(xx+side*.024,.011,zz+end*.022,.011,brass));
    }
  }
  for(const c of STUDIO_STUDY.stations){
    const frame=mat(c.wood), linen=mat(c.cloth,.94), detail=mat(c.trim);
    const chair=new T.Group();chair.name="studio_chair_"+c.id;chair.position.set(c.x,0,c.z);
    chair.rotation.y=(180-c.face)*Math.PI/180;
    g.add(chair);
    for(const ix of [-1,1])for(const iz of [-1,1]){
      const xx=ix*.122, zz=iz*.110;
      chair.add(tube([[xx+ix*.012,.014,zz+iz*.014],[xx+ix*.004,.092,zz+iz*.007],
        [xx,.220,zz]],.012,frame));
      chair.add(ball(xx+ix*.012,.011,zz+iz*.014,.011,frame));
    }
    chair.add(easedSlab(.332,.296,.031,.027,.005,frame,0,.252,0));
    chair.add(easedSlab(.310,.276,.006,.030,.0015,detail,0,.254,0));
    const seat=easedSlab(.306,.254,.028,.040,.004,linen,0,STUDIO_STUDY.seatHeight,0);seat.name="studio_seat";chair.add(seat);
    for(const side of [-1,1])chair.add(tube([[side*.139,.232,-.124],[side*.137,.331,-.142],[side*.121,.406,-.151]],.011,frame));
    const back=(points:number[][], radius=.008, material=detail)=>chair.add(tube(points,radius,material));
    if(c.id==="chii"){
      back([[-.123,.407,-.151],[-.06,.417,-.152],[0,.400,-.149],[.06,.417,-.152],[.123,.407,-.151]],.010);
      chair.add(ball(0,.4,-.141,.012,frame));
    } else if(c.id==="gemini"){
      back([[-.124,.407,-.151],[0,.414,-.151],[.124,.407,-.151]],.009,frame);
      back([[-.137,.343,-.143],[0,.342,-.145],[.137,.343,-.143]],.005,frame);
      for(const i of [-1,0,1])back([[i*.057,.343,-.144],[i*.045,.379,-.147],[i*.057,.410,-.151]],.005);
    } else if(c.id==="gpt"){
      back([[-.121,.408,-.151],[-.065,.423,-.151],[0,.428,-.151],[.065,.423,-.151],[.121,.408,-.151]],.010,frame);
      back([[-.134,.355,-.145],[0,.355,-.150],[.134,.355,-.145]],.009,frame);
      const roll=ball(0,.356,-.144,.025,linen);roll.scale.set(3.75,.70,.6);chair.add(roll,ball(0,.356,-.127,.007,detail));
    } else {
      back([[-.122,.407,-.152],[-.05,.391,-.149],[.05,.391,-.149],[.122,.407,-.152]],.010,frame);
      for(const side of [-1,1])back([[side*.135,.350,-.145],[side*.030,.370,-.148],[-side*.055,.391,-.149]],.005);
    }
    const deskMat=easedSlab(.355,.250,STUDIO_STUDY.matH,.024,.0007,linen,c.x,top+STUDIO_STUDY.matH,c.laptopZ);
    deskMat.name="studio_mat_"+c.id;g.add(deskMat);
    // A small notebook per user, outside the keyboard or wrist area.
    const notebook=easedSlab(.072,.138,.009,.008,.001,detail,c.x+.242,top+.009,c.laptopZ);
    g.add(notebook);
    // Foil spine and elastic clasp in the same station colour as the seat.
    for(const dx of [-.030,.022]){
      const band=new T.Mesh(new T.BoxGeometry(.005,.002,.133),brass);
      band.position.set(c.x+.242+dx,top+.010,c.laptopZ);g.add(band);
    }
  }
  return {group:g,materials};
}

type CabinetPalette = { cream:T.Material; ash:T.Material; linen:T.Material; rose:T.Material; sage:T.Material };

/** Arched under-window case; deliberately stays within the previous cabinet footprint and sill height. */
export function buildStudioArchBookcase(m:CabinetPalette){
  const group=new T.Group();
  group.name="studio_low_cream_storage";
  group.position.set(-1.67,0,-2.61);
  function block(w:number,h:number,d:number,x:number,y:number,z:number,material:T.Material,name=""){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);mesh.name=name;mesh.receiveShadow=true;group.add(mesh);
  }
  group.add(easedSlab(.99,.273,.044,.021,.002,m.cream,0,.044,0));
  group.add(easedSlab(.99,.273,.027,.021,.002,m.cream,0,.472,0));
  group.add(easedSlab(.965,.260,.012,.021,.002,m.ash,0,.445,0));
  block(.949,.403,.022,0,.243,-.114,m.linen);
  for(const side of [-1,1])block(.032,.402,.246,side*.457,.243,.001,m.cream);
  block(.907,.018,.208,0,.184,-.003,m.cream);

  // Two real recessed arched openings; the shallow face casts no additional shadows.
  for(const x of [-.237,.237]){
    const face=new T.Shape();
    face.moveTo(-.237,.044);face.lineTo(.237,.044);face.lineTo(.237,.447);face.lineTo(-.237,.447);face.closePath();
    const hole=new T.Path();
    hole.moveTo(-.180,.082);hole.lineTo(-.180,.307);
    hole.bezierCurveTo(-.180,.414,.180,.414,.180,.307);
    hole.lineTo(.180,.082);hole.closePath();
    face.holes.push(hole);
    const trim=new T.Mesh(new T.ExtrudeGeometry(face,{depth:.018,bevelEnabled:false,curveSegments:8}),m.cream);
    trim.name="studio_arch_bookcase_face";
    trim.position.set(x,.0,.108);trim.receiveShadow=true;group.add(trim);
    const books=x<0?[m.rose,m.sage]:[m.linen];
    for(const [i,material] of books.entries()){
      const h=.086+i*.013;
      block(.026,h,.089,x-.094+i*.031,.193+h*.5,.026,material,"quiet_display_book");
    }
    block(.092,.020,.098,x+.078,.105,.024,m.ash);
    // A low porcelain keepsake, contained entirely in the recessed shelf.
    const vase=new T.Mesh(new T.LatheGeometry([
      new T.Vector2(0,0),new T.Vector2(.025,0),new T.Vector2(.031,.026),
      new T.Vector2(.023,.057),new T.Vector2(.018,.071),new T.Vector2(.023,.074)
    ],10),x<0?m.linen:m.rose);
    vase.position.set(x+.078,.115,.024);vase.receiveShadow=true;group.add(vase);
  }
  return group;
}
