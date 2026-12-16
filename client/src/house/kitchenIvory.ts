import * as T from "three";
import { applyTopFinish } from "./tabletopFinishes";
import { KITCHEN_LAYOUT as l, KITCHEN_TARGETS as targets } from "./kitchenLayout";
import type { SpatialSlots } from "./spatialSlots";
import { FLOOR_Y } from "./villaConfig";

const place=(name:string,x=0,y=0,z=0)=>{const g=new T.Group();g.name=name;g.position.set(x,y,z);return g;};
type XYZ=[number,number,number];
const v=(p:XYZ)=>new T.Vector3(...p);
function mesh(g:T.Group,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,name=""){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.name=name;m.receiveShadow=true;g.add(m);return m;
}
function box(g:T.Group,mat:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,name=""){
  return mesh(g,new T.BoxGeometry(w,h,d),mat,x,y,z,name);
}
function cyl(g:T.Group,mat:T.Material,t:number,b:number,h:number,x:number,y:number,z:number,n=12,name=""){
  return mesh(g,new T.CylinderGeometry(t,b,h,Math.max(6,Math.round(n*.77))),mat,x,y,z,name);
}
function tube(g:T.Group,mat:T.Material,p:XYZ[],rad:number,steps:number,name=""){
  const curve=new T.CatmullRomCurve3(p.map(v));
  return mesh(g,new T.TubeGeometry(curve,steps,rad,rad>=.012?6:4,false),mat,0,0,0,name);
}
// Edge ease in the front plane, a front-to-back depth, and one slim bevel around the case.
function softFront(g:T.Group,mat:T.Material,w:number,h:number,d:number,r:number,e:number,x:number,y:number,z:number,name=""){
  const a=w/2-e,b=h/2-e,s=new T.Shape();
  s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);
  s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
  s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
  return mesh(g,new T.ExtrudeGeometry(s,{depth:d-2*e,bevelEnabled:true,bevelSegments:1,
    bevelSize:e,bevelThickness:e,curveSegments:r>=.04?4:2}),mat,x,y,z-d/2+e,name);
}
function target(group:T.Group,key:keyof typeof targets){
  const p=targets[key];
  group.add(place("kitchen_"+key+"_target",(p.x-group.position.x)/group.scale.x,(p.y-FLOOR_Y.f1-group.position.y)/group.scale.y,(p.z-group.position.z)/group.scale.z));
}
function front(g:T.Group,frame:T.Material,inset:T.Material,w:number,h:number,x:number,y:number,z:number){
  const lip=.023;
  box(g,inset,w-.028,h-.020,.012,x,y,z-.005,"kitchen_recessed_panel");
  for(const side of [-1,1]){
    box(g,frame,w,.026,.015,x,y+side*(h-.026)/2,z);
    box(g,frame,lip,h-.052,.015,x+side*(w-lip)/2,y,z);
  }
}
function pull(g:T.Group,gold:T.Material,x:number,y:number,z:number,w=.086){
  tube(g,gold,[[x-w/2,y,z-.013],[x-w*.41,y,z],[x+w*.41,y,z],[x+w/2,y,z-.013]],.006,5);
}

export function buildIvoryKitchen(atlas:T.MeshStandardMaterial|undefined,slots?:SpatialSlots){
  const materials:T.MeshStandardMaterial[]=[];
  const mat=(color:number,roughness=.85,metalness=0)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness});materials.push(m);return m;
  };
  const cream=mat(0xfff4e7,.72),porcelain=mat(0xfff9ee,.38),panel=mat(0xf6e7dc,.78);
  const gold=new T.MeshStandardMaterial({color:0xe2d5e1,roughness:.36,metalness:.16,emissive:0xf4edf5,emissiveIntensity:.06});
  materials.push(gold);
  const blush=mat(0xead2c8,.38),dark=mat(0x443533,.53),fruitCream=mat(0xf3d89f);
  const fixtures=place("ivory_kitchen_cabinetry");
  const sinkX=l.sink.x,stoveX=l.range.x,zc=l.range.z;
  // The three countertop slabs abut the apron sink and freestanding range, as in the prior plan.
  const tops:T.Mesh[]=[];
  for(const [x,w] of [[-3.365,.17],[-2.69,.26],[-1.205,1.31]] as const){
    const temp=new T.Group();
    const m=box(temp,porcelain,w,.06,.56,x,.59,zc,"kitchen_honed_worktop");
    if(atlas)applyTopFinish(m,atlas,"honed-cream",l.counter);
    tops.push(m);
  }
  for(const [left,right,topY] of [[-3.45,-3.28,.559],[-2.82,-2.56,.559],[-2.56,-1.86,.521],[-1.86,-.55,.559]] as const){
    const width=right-left, center=(left+right)/2, h=topY-.078;
    box(fixtures,cream,width,h,.516,center,.078+h/2,-2.529,"kitchen_cabinet_body");
    box(fixtures,panel,width-.008,.078,.475,center,.039,-2.543,"kitchen_recessed_plinth");
  }
  for(const [x,w] of [[-2.684,.197],[-2.312,.52],[-1.750,.52],[-1.190,.52],[-.732,.36]] as const){
    front(fixtures,cream,panel,w,.396,x,.313,-2.250);
    pull(fixtures,gold,x,.457,-2.224,w<.25?.067:.108);
  }
  // True hollow basin: separate sloping apron shell and no plate covering the sink.
  box(fixtures,porcelain,.70,.114,.05,sinkX,.56,-2.255,"kitchen_apron_sink");
  box(fixtures,porcelain,.70,.078,.061,sinkX,.58,-2.752);
  for(const sign of [-1,1])box(fixtures,porcelain,.065,.088,.438,sinkX+sign*.3175,.578,zc);
  box(fixtures,porcelain,.571,.021,.447,sinkX,.532,zc,"kitchen_sink_well");
  cyl(fixtures,gold,.018,.018,.004,sinkX,.545,zc,10);
  cyl(fixtures,gold,.025,.028,.019,sinkX,.626,-2.728,12);
  tube(fixtures,gold,[[sinkX,.630,-2.728],[sinkX,.810,-2.728],[sinkX,.860,-2.681],[sinkX,.859,-2.609],[sinkX,.806,-2.584]],.012,14,"kitchen_gooseneck");
  tube(fixtures,gold,[[sinkX+.059,.622,-2.719],[sinkX+.059,.674,-2.719],[sinkX+.10,.697,-2.718]],.008,8);
  target(fixtures,"sink");

  const range=place("kitchen_french_enamel_range");
  softFront(range,cream,.454,.582,.547,.030,.006,stoveX,.311,zc);
  box(range,gold,.438,.027,.552,stoveX,.600,zc);
  box(range,porcelain,.450,.020,.56,stoveX,.613,zc,"kitchen_cream_gas_hob");
  softFront(range,panel,.384,.270,.020,.018,.003,stoveX,.290,-2.233);
  softFront(range,dark,.297,.147,.012,.018,.002,stoveX,.287,-2.220,"kitchen_oven_window");
  pull(range,gold,stoveX,.424,-2.209,.282);
  for(const dx of [-.152,-.076,0,.076,.152]){
    cyl(range,gold,.018,.016,.022,stoveX+dx,.510,-2.223,10).rotation.x=Math.PI/2;
  }
  for(const dx of [-.103,.103])for(const z of [-2.415,-2.606]){
    const x=stoveX+dx;
    cyl(range,dark,.044,.043,.011,x,.628,z,12);
    mesh(range,new T.TorusGeometry(.050,.006,4,9),dark,x,.635,z).rotation.x=-Math.PI/2;
    for(const d of [-1,1])box(range,dark,.013,.012,.020,x,.640,z+d*.051);
  }
  const frying=cyl(range,blush,.078,.060,.025,stoveX-.103,.657,-2.415,14,"kitchen_blush_enamel_frying_pan");
  mesh(range,new T.TorusGeometry(.074,.005,4,11),porcelain,frying.position.x,.673,frying.position.z).rotation.x=-Math.PI/2;
  tube(range,gold,[[stoveX-.040,.666,-2.410],[stoveX-.000,.669,-2.403],[stoveX+.051,.672,-2.381]],.009,6);
  const crock=cyl(range,porcelain,.060,.050,.073,stoveX+.103,.682,-2.606,14,"kitchen_cream_enamel_pot");
  cyl(range,gold,.062,.062,.008,crock.position.x,.723,crock.position.z,14);
  cyl(range,porcelain,.039,.057,.013,crock.position.x,.733,crock.position.z,14);
  cyl(range,gold,.013,.015,.012,crock.position.x,.744,crock.position.z,10);
  for(const side of [-1,1])tube(range,gold,[[crock.position.x+side*.056,.706,-2.628],[crock.position.x+side*.080,.707,-2.606],[crock.position.x+side*.056,.706,-2.584]],.006,6);
  target(range,"stove");

  const hood=place("kitchen_curved_plaster_hood");
  const s=new T.Shape();
  s.moveTo(-.276,1.346);s.lineTo(.276,1.346);s.lineTo(.276,1.433);
  s.bezierCurveTo(.270,1.517,.153,1.537,.137,1.726);
  s.lineTo(.137,2.108);s.lineTo(-.137,2.108);s.lineTo(-.137,1.726);
  s.bezierCurveTo(-.153,1.537,-.270,1.517,-.276,1.433);s.closePath();
  mesh(hood,new T.ExtrudeGeometry(s,{depth:.306,bevelEnabled:true,bevelSegments:1,bevelSize:.012,
    bevelThickness:.014,curveSegments:8}),cream,stoveX,0,-2.812);
  softFront(hood,porcelain,.589,.035,.427,.009,.003,stoveX,1.367,-2.575,"kitchen_hood_crown");
  box(hood,gold,.508,.008,.013,stoveX,1.362,-2.356,"kitchen_hood_trim");

  const fridge=place("kitchen_vintage_blush_fridge",l.fridge.x,0,l.fridge.z);
  const face=place("kitchen_fridge_door_faces");face.rotation.y=Math.PI/2;fridge.add(face);
  box(face,panel,.515,.039,.488,0,.0195,-.017);
  softFront(face,blush,.560,1.416,.502,.063,.021,0,.746,-.020);
  softFront(face,blush,.547,.919,.075,.045,.010,0,.518,.238,"kitchen_fridge_lower_door");
  softFront(face,blush,.547,.411,.075,.045,.010,0,1.198,.238,"kitchen_fridge_freezer_door");
  for(const y of [.851,1.226]){
    const x=-.185;
    tube(face,gold,[[x,y-.062,.276],[x,y-.046,.289],[x,y+.051,.289],[x,y+.067,.276]],.010,8);
  }
  box(face,gold,.498,.012,.014,0,.985,.252);
  for(const side of [-1,1]){
    const wing=box(face,porcelain,.066,.014,.012,.095+side*.033,1.302,.279);
    wing.rotation.z=side*.32;
  }
  target(fridge,"fridge");

  const espresso=place("kitchen_ivory_espresso_station",-1.022,.620,-2.545);
  softFront(espresso,cream,.271,.217,.193,.037,.010,0,.123,-.024,"kitchen_espresso_case");
  for(const x of [-.095,.095])for(const z of [-.082,.033])cyl(espresso,dark,.015,.014,.018,x,.009,z,8);
  softFront(espresso,panel,.207,.093,.022,.010,.003,0,.093,.083);
  box(espresso,gold,.118,.009,.069,0,.138,.093);
  cyl(espresso,dark,.016,.016,.027,0,.117,.128,10);
  for(const x of [-.060,.062])cyl(espresso,gold,.012,.012,.007,x,.198,.078,10).rotation.x=Math.PI/2;
  box(espresso,gold,.220,.020,.096,0,.012,.127);
  const cup=(g:T.Group,x:number,y:number,z:number)=>{
    cyl(g,porcelain,.034,.033,.005,x,y+.0025,z,12);
    cyl(g,porcelain,.027,.019,.041,x,y+.0255,z,12);
    cyl(g,panel,.023,.023,.003,x,y+.047,z,12);
    mesh(g,new T.TorusGeometry(.013,.004,4,8),porcelain,x+.031,y+.027,z);
  };
  cup(espresso,0,.022,.132);
  cup(espresso,.184,0,.067);

  const island=place("collection_table_island",l.island.x,0,l.island.z);
  box(island,gold,.783,.072,.477,0,.036,0,"kitchen_island_toe_kick");
  box(island,blush,.813,.465,.496,0,.297,0,"kitchen_island_solid_base");
  // Rounded lacquer ends with vertical ivory flutes and a recessed gold collar.
  box(island,gold,.843,.018,.516,0,.514,0);
  for(const dx of [-.196,.196]){
    front(island,cream,panel,.343,.365,dx,.308,.252);
    pull(island,gold,dx,.432,.274,.085);
  }
  const rear=place("kitchen_island_rear_panel");rear.rotation.y=Math.PI;island.add(rear);
  front(rear,cream,panel,.727,.376,0,.302,.251);
  for(const sign of [-1,1]){
    const end=place("kitchen_island_end_panel");end.rotation.y=sign*Math.PI/2;island.add(end);
    for(let i=-4;i<=4;i++){
      cyl(end,cream,.023,.023,.367,i*.047,.294,.402,8);
    }
  }
  // Keep the differentiated honed-marble finish in the existing batch atlas.
  const top=softFront(island,porcelain,.90,.60,.058,.056,.006,0,0,0);
  top.rotation.x=-Math.PI/2;top.position.set(0,l.island.height-.058+.006,0);
  top.name="collection_tabletop";if(atlas)applyTopFinish(top,atlas,"honed-cream");
  const islandProp=(id:string,object:T.Group,maxSize:readonly [number,number,number])=>{
    if(!slots){island.add(object);return;}
    slots.register({id,room:"kitchen",support:island,position:[object.position.x,l.island.height,object.position.z],
      maxSize,contact:{kind:"surface",object:top}});
    slots.mountProp(id,"kitchenIvory.ts",object);
  };
  const stand=place("kitchen_island_tiered_dessert_stand",-.189,l.island.height,-.025);
  cyl(stand,gold,.080,.084,.012,0,.006,0);
  cyl(stand,gold,.009,.017,.188,0,.100,0);
  for(const [dy,r] of [[.078,.103],[.144,.075]] as const){
    cyl(stand,porcelain,r,r-.008,.009,0,dy,0);
    mesh(stand,new T.TorusGeometry(r-.002,.0035,4,10),gold,0,dy+.004,0).rotation.x=-Math.PI/2;
    for(let i=0;i<2;i++){
      const a=i*Math.PI+.53,d=r*.57,x=d*Math.cos(a),z=d*Math.sin(a);
      cyl(stand,i%2?blush:fruitCream,.017,.017,.021,x,dy+.015,z,10);
      cyl(stand,porcelain,.017,.017,.004,x,dy+.016,z,10);
    }
  }
  mesh(stand,new T.TorusGeometry(.023,.005,4,9),gold,0,.216,0);
  islandProp("kitchen_island_dessert",stand,[.22,.25,.22]);
  const bowl=place("kitchen_island_pale_fruit_bowl",.171,l.island.height,-.008);
  const profile=[[.040,0],[.046,.014],[.073,.027],[.080,.045],[.080,.049],[.074,.049],[.065,.032],[.031,.020],[.002,.020]];
  mesh(bowl,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),11),porcelain,0,0,0);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+.5,r=.039;
    const fruit=mesh(bowl,new T.SphereGeometry(.026,6,5),i===2?cream:fruitCream,Math.cos(a)*r,.048,Math.sin(a)*r);
    fruit.scale.y=1.15;
  }
  islandProp("kitchen_island_fruit",bowl,[.17,.086,.17]);
  // Keep the island case, stone top and accessories within the same compact plan.
  island.scale.set(l.island.w/.90,1,l.island.d/.60);
  target(island,"island");
  return {fixtures,tops,range,hood,fridge,espresso,island,materials};
}
