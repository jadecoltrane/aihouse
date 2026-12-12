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
    {id:"chii",name:"小叽",x:-2.10,z:-1.79,laptopZ:-1.39,face:180,wood:0xc59686,cloth:0xce8fa6,trim:0xe8b8c7},
    {id:"gemini",name:"Gemini",x:-1.20,z:-1.79,laptopZ:-1.39,face:180,wood:0x9daeb6,cloth:0xb5c9d3,trim:0xe7e1d2},
    {id:"gpt",name:"GPT",x:-2.10,z:-.41,laptopZ:-.81,face:0,wood:0xded1b7,cloth:0xece0c5,trim:0xbf9f69},
    {id:"grok",name:"Grok",x:-1.20,z:-.41,laptopZ:-.81,face:0,wood:0x79575c,cloth:0xa47179,trim:0xc69a72},
  ],
} as const;

export function buildStudioStudy(surface?:T.MeshStandardMaterial) {
  const g=new T.Group();g.name="studio_study_design";
  const materials:T.Material[]=[];
  function mat(color:number,roughness=.80){
    const m=new T.MeshStandardMaterial({color,roughness});materials.push(m);return m;
  }
  const pearl=mat(0xede0cd), rail=mat(0xc8a17f), topMat=mat(0xd5ac90), brass=mat(0xbb9066,.49);
  function ball(x:number,y:number,z:number,r:number,m:T.Material){
    const o=new T.Mesh(new T.SphereGeometry(r,10,7),m);o.position.set(x,y,z);return o;
  }
  function tube(path:number[][],r:number,m:T.Material){
    const pts=path.map(([x,y,z])=>new T.Vector3(x,y,z));
    return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),12,r,7,false),m);
  }
  const {x,z,width,depth,top}=STUDIO_STUDY.table;
  const slab=easedSlab(width,depth,.044,.09,.007,topMat,x,top,z);slab.name="studio_writing_surface";slab.castShadow=true;g.add(slab);
  if(surface)applyTopFinish(slab,surface,"satin-ash");
  g.add(easedSlab(1.758,.858,.012,.083,.003,pearl,x,top-.044,z));
  for(const side of [-1,1]){
    // Drawers are in the short ends only, leaving both seated long edges open.
    const drawer=new T.Mesh(new T.BoxGeometry(.155,.074,.47),pearl);
    drawer.position.set(x+side*.766,.435,z);g.add(drawer);
    const front=new T.Mesh(new T.BoxGeometry(.012,.060,.408),rail);
    front.position.set(x+side*.849,.435,z);g.add(front);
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
  }
  return {group:g,materials};
}
