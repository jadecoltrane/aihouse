import * as T from "three";
import type {createCollection} from "./collectionPieces";
import {easedSlab} from "./diningDesign";
import {applyTopFinish} from "./tabletopFinishes";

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
  return piece(group,new T.TubeGeometry(curve,segments,radius,5),mat,0,0,0);
}

/** The medallion is open cane, not a solid back: sightlines remain through
 * the woven diamonds from outside the curved glazing. Local +Z faces tea. */
function armchair(root:T.Group,p:Finish,pink:T.Material,x:number,z:number,table:T.Group){
  const chair=new T.Group();
  chair.name="sunroom_cane_chair";
  chair.position.set(x,0,z);
  chair.rotation.y=Math.atan2(table.position.x-x, table.position.z-z);
  root.add(chair);
  const wood=p.cream;
  for(const sign of [-1,1]){
    for(const end of [-1,1]){
      piece(chair,new T.CylinderGeometry(.014,.009,.225,6,1,true),wood,sign*.154,.116,end*.134);
      piece(chair,new T.CylinderGeometry(.012,.011,.015,6,1,true),p.brass,sign*.154,.0105,end*.134);
    }
    reed(chair,wood,[[sign*.171,.23,.121],[sign*.188,.38,.127],[sign*.193,.409,.095],
      [sign*.186,.404,-.105],[sign*.133,.433,-.178]],.014,7);
    reed(chair,wood,[[sign*.143,.22,-.13],[sign*.134,.33,-.17],[sign*.108,.374,-.178]],.014,3);
  }
  piece(chair,new T.CylinderGeometry(.20,.194,.041,18),wood,0,.237,0).scale.z=.88;
  const cushion=easedSlab(.357,.316,.046,.076,.009,pink,0,.30,.009);
  cushion.name="sunroom_cherry_cushion";
  chair.add(cushion);
  piece(chair,new T.TorusGeometry(.155,.017,5,22),wood,0,.478,-.18);
  for(const slope of [-1,1])for(let i=-4;i<=4;i++){
    const d=i*.031, half=Math.sqrt(.148**2-d*d);
    const strand=piece(chair,new T.BoxGeometry(2*half,.008,.005),i%2?p.ash:p.cream,
      -slope*d*Math.SQRT1_2,.478+d*Math.SQRT1_2,-.18+slope*.002);
    strand.rotation.z=slope*Math.PI/4;
  }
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

export function addSunroomTea(root:T.Group,p:Finish,top?:T.MeshStandardMaterial){
  const pink=new T.MeshStandardMaterial({color:0xff92ad,roughness:.79});
  p.register(pink);
  const rug=piece(root,new T.CircleGeometry(.83,48),p.throwLinen,-2.12,.003,1.48,"sunroom_linen_rug");
  rug.rotation.x=-Math.PI/2;
  const uv=rug.geometry.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3,uv.getY(i)*3);
  for(const r of [.73,.789])piece(root,new T.RingGeometry(r,r+.013,48),p.ash,-2.12,.004,1.48).rotation.x=-Math.PI/2;
  const table=new T.Group();
  table.name="collection_table_sunroom";
  table.position.set(-1.99,0,1.715);
  root.add(table);
  const board=piece(table,new T.CylinderGeometry(.29,.285,.029,28),p.cream,0,.4215,0,"collection_tabletop");
  if(top)applyTopFinish(board,top,"opal");
  piece(table,new T.CylinderGeometry(.284,.276,.009,24),p.brass,0,.4025,0);
  const profile=[[.146,0],[.144,.022],[.073,.046],[.033,.091],[.053,.129],[.029,.162],
    [.022,.326],[.053,.37],[.105,.398]].map(([r,y])=>new T.Vector2(r,y));
  piece(table,new T.LatheGeometry(profile,12),p.cream,0,0,0);
  armchair(root,p,pink,-2.585,1.49,table);
  armchair(root,p,pink,-1.74,1.11,table);
  teaService(table,p,pink);
}
