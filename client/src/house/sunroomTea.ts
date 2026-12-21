import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { SUNROOM_SEATING } from "./sunroomLayout";

type Finish = ReturnType<typeof createCollection>;
type XYZ = [number,number,number];

function piece(group:T.Group, geometry:T.BufferGeometry, material:T.Material, x:number,y:number,z:number, name=""){
  const mesh = new T.Mesh(geometry,material);
  mesh.name=name;
  mesh.position.set(x,y,z);
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function reed(group:T.Group, mat:T.Material, path:XYZ[], radius:number, segments:number){
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
  return piece(group,new T.TubeGeometry(curve,segments,radius,4),mat,0,0,0);
}

function eggSwing(group:T.Group,p:Finish,pink:T.Material){
  const chair=new T.Group();
  const {x,z,facing,seatHeight}=SUNROOM_SEATING.chair;
  chair.name="sunroom_ivory_egg_swing";
  chair.position.set(x,0,z);
  chair.rotation.y=Math.PI-facing*Math.PI/180;
  group.add(chair);
  function post(mat:T.Material,x:number,z:number,r:number,h:number,y:number){
    return piece(chair,new T.CylinderGeometry(r,r,h,12),mat,x,y,z);
  }
  post(p.cream,0,0,.374,.034,.019);
  post(p.brass,0,0,.375,.007,.017);
  post(p.cream,0,0,.347,.010,.035);
  // One freestanding bent lacquered steel hook: the stand never enters the seat.
  reed(chair,p.cream,[[0,.032,-.315],[0,.19,-.354],[0,.70,-.393],
    [0,1.148,-.364],[0,1.44,-.23],[0,1.55,.04]],.027,18);
  [[1.344,.039],[1.382,.039],[1.422,.028],[1.463,.029],[1.504,.036]].forEach(([y,r],i)=>{
    const link=piece(chair,new T.TorusGeometry(r!*.63,.005,5,10),p.brass,0,y!,.04);
    link.rotation.y=i%2?Math.PI/2:0;
  });
  const front=(a:number,depth=0):XYZ=>[.337*Math.cos(a)*(1-.18*Math.sin(a)),.818+.504*Math.sin(a),.084+depth];
  const ring=Array.from({length:25},(_,i)=>front(Math.PI*2*i/24));
  reed(chair,p.cream,ring,.020,26);
  reed(chair,p.brass,Array.from({length:25},(_,i)=>front(Math.PI*2*i/24,.015)),.008,24);
  // Sturdy ribs form a rounded open basket. Woven rings stay behind the sitter
  // and are spaced so the background still reads through the cream cane.
  const n=8;
  const ribs:Array<XYZ[]>=[];
  for(let k=0;k<=n;k++){
    const a=Math.PI*k/n;
    const path:XYZ[]=[front(a),[.276*Math.cos(a),.934+.207*Math.sin(a),-.114],
      [.273*Math.cos(a),.68,-.236-Math.sin(a)*.04],
      [.229*Math.cos(a),.403,-.182-Math.sin(a)*.024],front(-a)];
    ribs.push(path);
    reed(chair,k%2?p.cream:p.linen,path,.009,7);
  }
  for(let j=1;j<=5;j++){
    const t=.15+j*.115;
    const path=ribs.map(rib=>new T.CatmullRomCurve3(rib.map(v=>new T.Vector3(...v))).getPoint(t).toArray() as XYZ);
    reed(chair,j%2?p.cream:p.sage,path,.006,8);
  }
  chair.add(easedSlab(.489,.382,.065,.087,.016,p.linen,0,seatHeight-.0325,-.015));
  const pillow=(m:T.Material,x:number,y:number,z:number,w:number,h:number,angle:number)=>{
    const cushion=easedSlab(w,h,.064,.06,.012,m,x,y,z);cushion.rotation.z=angle;cushion.rotation.x=-.21;chair.add(cushion);
  };
  pillow(p.linen,-.098,.604,-.16,.231,.224,.2);
  pillow(pink,.115,.532,-.091,.223,.206,-.23);
  // Folded knit blanket with fine ribs and edge fringe on one side of the basket.
  const blanket=easedSlab(.16,.24,.027,.044,.007,p.member.chii.edge,-.148,.405,.057);
  blanket.rotation.x=-.93;blanket.rotation.z=.23;chair.add(blanket);
  for(let i=0;i<7;i++){
    const x=-.207+i*.019;
    reed(chair,pink,[[x,.454,.009],[x+.015,.417,.117],[x+.025,.356,.166],[x+.026,.342,.182]],.0035,4);
  }
}

function sideTable(root:T.Group,p:Finish,pink:T.Material){
  const table=new T.Group(),{x,z,r}=SUNROOM_SEATING.side;
  table.name="sunroom_swing_side_table";table.position.set(x,0,z);root.add(table);
  const disc=(mat:T.Material,r:number,h:number,y:number,bot=r)=>
    piece(table,new T.CylinderGeometry(r,bot,h,16),mat,0,y,0);
  disc(p.cream,.116,.026,.013);
  disc(p.brass,.018,.297,.151,.035);
  disc(p.brass,r-.003,.015,.295);
  disc(p.cream,r,.020,.309);
  const book=piece(table,new T.BoxGeometry(.119,.020,.076),p.member.chii.edge,.045,.329,.022);
  book.rotation.y=-.21;
  piece(table,new T.BoxGeometry(.114,.009,.068),p.linen,.045,.328,.024).rotation.y=-.21;
  piece(table,new T.CylinderGeometry(.047,.039,.008,12),p.cream,-.047,.324,-.025);
  piece(table,new T.CylinderGeometry(.031,.020,.039,12),pink,-.047,.346,-.025);
  piece(table,new T.CircleGeometry(.027,10).rotateX(-Math.PI/2),p.oak,-.047,.366,-.025);
  piece(table,new T.TorusGeometry(.013,.004,5,10),p.brass,-.014,.345,-.025);
}

function teaService(table:T.Group,p:Finish,pink:T.Material){
  const tray=new T.Group();
  tray.position.y=.436;
  tray.name="sunroom_high_tea";
  table.add(tray);
  const ivory=p.linen, rose=p.member.chii.edge;
  function disc(mat:T.Material,x:number,y:number,z:number,r:number,h:number,sides=10,base=r){
    return piece(tray,new T.CylinderGeometry(r,base,h,sides),mat,x,y+h/2,z);
  }
  const bead=(mat:T.Material,x:number,y:number,z:number,r:number)=>
    piece(tray,new T.IcosahedronGeometry(r),mat,x,y,z);
  const handle=(x:number,y:number,z:number,r:number)=>
    piece(tray,new T.TorusGeometry(r,.004,4,8),p.brass,x,y,z);
  // Three graduated china plates on a brass spindle, each with a different course.
  disc(p.brass,-.037,0,-.015,.006,.232,6);
  handle(-.037,.247,-.015,.017);
  for(const [i,r] of [.108,.086,.064].entries()){
    const y=.011+i*.079;
    disc(ivory,-.037,y,-.015,r,.012,14,r-.009).name="sunroom_cake_plate";
    const n=5-i;
    for(let j=0;j<n;j++){
      const a=j*2*Math.PI/n+i;
      const x=-.037+Math.cos(a)*(r-.031), z=-.015+Math.sin(a)*(r-.031);
      disc(i===0?p.ash:i===1?pink:p.member.gpt.edge,x,y+.012,z,.021,.025,7,.018);
      bead(i===1?p.sage:ivory,x,y+.041,z,.018).scale.y=.51;
      piece(tray,new T.OctahedronGeometry(.008),i===2?rose:pink,x,y+.054,z);
    }
  }
  // Pot, spout, finial and open handles are separate silhouettes.
  piece(tray,new T.SphereGeometry(.054,10,6),pink,.138,.044,.043).scale.y=.81;
  disc(p.cream,.138,.079,.043,.033,.012,10,.04);
  bead(p.brass,.138,.10,.043,.011);
  handle(.191,.049,.043,.026);
  reed(tray,pink,[[.103,.034,.05],[.083,.05,.067],[.067,.084,.071]],.011,4);
  for(const [x,z] of [[-.194,-.037],[.046,-.182]] as const){
    disc(ivory,x,0,z,.052,.008,12,.04);
    disc(pink,x,.008,z,.033,.045,10,.022);
    disc(p.oak,x,.053,z,.028,.001,10);
    handle(x+.035,.035,z,.012);
  }
  disc(rose,-.131,0,.155,.022,.085,9,.037);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3, x=-.131+.036*Math.cos(a),z=.155+.036*Math.sin(a),y=.115+.017*(i%2);
    reed(tray,p.sageDark,[[-.131,.069,.155],[x,y,z]],.003,1);
    bead(p.sage,x,.092,z,.015).scale.y=.62;
    bead([pink,ivory,rose][i%3]!,x,y,z,.024);
    piece(tray,new T.OctahedronGeometry(.009),p.brass,x,y+.021,z);
  }
}

export function addSunroomTea(root:T.Group,p:Finish){
  const pink=new T.MeshStandardMaterial({color:0xf7b5c7,roughness:.79});
  p.register(pink);
  const rug=piece(root,new T.CircleGeometry(.83,48),p.throwLinen,-2.12,.003,1.48,"sunroom_linen_rug");
  rug.rotation.x=-Math.PI/2;
  const uv=rug.geometry.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3,uv.getY(i)*3);
  for(const r of [.73,.789])piece(root,new T.RingGeometry(r,r+.013,48),p.ash,-2.12,.004,1.48).rotation.x=-Math.PI/2;
  // Keep the full afternoon-tea service, on a narrow cabinet by the shelf
  // instead of the old round table and chair set on the rug.
  const table=new T.Group();
  table.name="sunroom_preserved_afternoon_tea";
  const {x,z,w,d}=SUNROOM_SEATING.tea;
  table.position.set(x,0,z);
  root.add(table);
  const top=easedSlab(w,d,.028,.06,.009,p.cream,0,.422,0);
  top.name="collection_tabletop";table.add(top);
  piece(table,new T.BoxGeometry(w-.033,.037,d-.034),p.sage,0,.3755,0);
  piece(table,new T.BoxGeometry(w-.026,.009,d-.028),p.brass,0,.353,0);
  for(const x of [-.184,.184])for(const z of [-.159,.159]){
    reed(table,p.cream,[[x*.915,.383,z*.92],[x,.285,z],[x*.94,.119,z],[x*1.06,.019,z*1.07]],.017,6);
    piece(table,new T.SphereGeometry(.019,6,4),p.brass,x*1.06,.019,z*1.07);
  }
  teaService(table,p,pink);
  eggSwing(root,p,pink);
  sideTable(root,p,pink);
}
