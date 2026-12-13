import * as T from "three";
import { easedSlab } from "./diningDesign";
import { box, cyl, type Materials } from "./materials";

type Pt = [number, number, number];

const curve=(points:Pt[],r:number,m:T.Material,steps=16)=>{
  const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return new T.Mesh(new T.TubeGeometry(line,steps,r,8,false),m);
};
const floorGroup=(name:string,x:number,y:number,z:number)=>{
  const g=new T.Group();g.name=name;g.position.set(x,y,z);return g;
};
function noShadow(g:T.Group){
  g.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=false;o.receiveShadow=true;}});
  return g;
}

function bench(m:Materials,length:number,depth:number,top:number){
  const g=new T.Group();
  const rail=top-.042;
  g.add(easedSlab(length,depth,.043,.032,.005,m.windowTrim,0,top,0));
  // A shaped apron with a centre scallop replaces the straight skirt.
  const a=length/2-.049,skirt=new T.Shape();
  skirt.moveTo(-a,0);skirt.lineTo(a,0);skirt.lineTo(a,-.076);
  skirt.bezierCurveTo(a*.83,-.022,a*.46,-.028,0,-.074);
  skirt.bezierCurveTo(-a*.46,-.028,-a*.83,-.022,-a,-.076);skirt.closePath();
  for(const side of [-1,1]){
    const apron=new T.Mesh(new T.ExtrudeGeometry(skirt,{depth:.019,curveSegments:5,bevelEnabled:false}),m.windowTrim);
    apron.position.set(0,rail,side*(depth/2-.031)-.0095);g.add(apron);
    g.add(box(length-.053,.011,.014,m.brassMatte,0,rail-.008,side*(depth/2-.021),false));
    const stud=box(.029,.029,.013,m.pinkDoor,0,rail-.042,side*(depth/2-.019),false);
    stud.rotation.z=Math.PI/4;g.add(stud);
  }
  for(const s of [-1,1]) for(const t of [-1,1]){
    const x=s*(length/2-.065),z=t*(depth/2-.032);
    g.add(curve([[x+s*.013,.015,z],[x-s*.013,.105,z],[x,.19,z],[x,rail-.023,z]],.012,m.windowTrim,8));
    g.add(cyl(.015,.016,.024,m.brassMatte,x+s*.013,.012,z,8));
  }
  return g;
}

function openBook(m:Materials){
  const g=new T.Group();g.name="near_house_open_book";
  const w=.110,d=.088;
  const cover=easedSlab(w,d,.009,.013,.002,m.pinkDoor,0,.009,0);
  g.add(cover);
  for(const s of [-1,1]){
    const pages=box(.046,.009,.074,m.windowTrim,s*.027,.013,0,false);
    pages.rotation.z=s*.18;g.add(pages);
    for(const z of [-.017,-.004,.009,.022]){
      const line=box(.027,.0014,.0018,m.brassMatte,s*.028,.020,z,false);
      line.rotation.z=s*.18;g.add(line);
    }
  }
  return g;
}

/** On the original .45H porch, outside the twin door opening and post line. */
export function porchAccents(m:Materials){
  const g=floorGroup("near_house_porched_entry",0,.45,0);
  const perch=bench(m,.56,.195,.292);
  perch.name="near_house_shoe_bench";
  perch.position.set(-.119,0,3.305);perch.rotation.y=Math.PI/2;
  perch.add(easedSlab(.442,.151,.034,.035,.004,m.pinkDoor,0,.326,0));
  g.add(perch);
  const stand=floorGroup("near_house_umbrella_stand",1.22,0,3.123);
  stand.add(cyl(.069,.061,.038,m.stoneCap,0,.019,0,12));
  stand.add(cyl(.065,.053,.222,m.stoneCap,0,.145,0,12));
  stand.add(cyl(.061,.058,.010,m.brassMatte,0,.083,0,12));
  stand.add(cyl(.067,.067,.014,m.brassMatte,0,.258,0,12));
  const umbrellaRoot=new T.Group();
  umbrellaRoot.position.set(-.009,.085,.007);umbrellaRoot.rotation.z=-.13;
  umbrellaRoot.add(cyl(.022,.036,.199,m.pinkDoor,0,.108,0,8));
  umbrellaRoot.add(cyl(.006,.006,.185,m.brassMatte,0,.290,0,8));
  umbrellaRoot.add(curve([[0,.38,0],[.015,.394,0],[.035,.388,0],[.037,.373,0]],.009,m.wood,10));
  stand.add(umbrellaRoot);g.add(stand);
  return noShadow(g);
}

/** A small stopping place on the solid-wall side; the kitchen door and through lane are untouched. */
export function verandaAccents(m:Materials){
  const g=floorGroup("near_house_veranda", -3.814,.45,-1.761);
  g.rotation.y=Math.PI/2;
  const seat=bench(m,.925,.235,.329);
  seat.name="near_house_veranda_bench";
  seat.add(easedSlab(.615,.183,.040,.045,.004,m.pinkDoor,-.107,.369,.008));
  // Open scroll back on the wall side; the reading ledge remains clear.
  for(const s of [-1,1]){
    seat.add(curve([[s*.408,.318,.09],[s*.407,.455,.09],[s*.343,.561,.09],
      [s*.193,.549,.09],[0,.606,.09]],.016,m.windowTrim,10));
    seat.add(curve([[s*.30,.329,.09],[s*.193,.51,.09],[0,.422,.09],
      [s*.09,.344,.09],[s*.156,.4,.09]],.009,m.brassMatte,10));
  }
  const book=openBook(m);
  book.position.set(.336,.329,-.008);book.rotation.y=-.20;
  seat.add(book);g.add(seat);
  return noShadow(g);
}

/** Gilt shoes and open heart backs. Keep the physical seat surface at the 34 cm slot. */
export function terraceChair(m:Materials,name:string,x:number,z:number,angle:number){
  const chair=floorGroup(name,x,0,z);
  chair.rotation.y=angle;
  const cream=m.windowTrim,gold=m.brassMatte;
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      chair.add(curve([[s*.139,.012,t*.130],[s*.093,.166,t*.089],[s*.115,.291,t*.101]],.012,cream,5));
      chair.add(cyl(.014,.018,.025,gold,s*.139,.0125,t*.130,6));
    }
    chair.add(curve([[0,.343,-.152],[s*.111,.464,-.174],[s*.070,.542,-.183],[0,.479,-.177]],.009,gold,8));
  }
  chair.add(curve([[-.12,.29,-.106],[-.153,.428,-.171],[-.107,.574,-.198],
    [0,.603,-.204],[.107,.574,-.198],[.153,.428,-.171],[.12,.29,-.106]],.014,cream,16));
  chair.add(curve([[-.143,.36,-.147],[0,.337,-.152],[.143,.36,-.147]],.011,cream,5));
  const seat=cyl(.149,.158,.036,new T.MeshStandardMaterial({color:0xff91b9,roughness:.89}),0,.322,0,18);
  seat.name="collection_outdoor_seat";
  chair.add(cyl(.171,.161,.023,cream,0,.2935,0,18),seat);
  return noShadow(chair);
}

export function terraceBistro(m:Materials){
  const table=floorGroup("collection_table_terrace",-2.25,0,1.65);
  const top=cyl(.28,.275,.027,m.windowTrim,0,.5245,0,28);
  top.name="collection_tabletop";
  table.add(top,cyl(.276,.271,.01,m.brassMatte,0,.506,0,28));
  table.add(cyl(.024,.035,.414,m.windowTrim,0,.297,0,10));
  for(const s of [-1,1]) for(const t of [-1,1]){
    table.add(curve([[s*.139,.013,t*.139],[s*.107,.074,t*.107],[s*.026,.104,t*.026],
      [s*.014,.227,t*.014],[s*.058,.440,t*.058],[s*.119,.505,t*.119]],.013,m.windowTrim,10));
    table.add(cyl(.015,.019,.025,m.brassMatte,s*.139,.0125,t*.139,6));
  }
  for(const y of [.127,.383])table.add(cyl(.042,.042,.021,m.brassMatte,0,y,0,10));
  return noShadow(table);
}

/** Local to furn_2f (.0 = terrace tile level). Position north of the existing bistro set. */
export function terraceAccents(m:Materials){
  const g=floorGroup("near_house_terrace",0,0,0);
  const chair=terraceChair(m,"near_house_wicker_chair",-2.755,.765,.12);
  const table=floorGroup("near_house_terrace_side_table",-2.105,0,.742);
  table.add(cyl(.092,.107,.031,m.stone,0,.0155,0,14));
  table.add(cyl(.021,.033,.280,m.stoneCap,0,.165,0,10));
  const tray=cyl(.135,.126,.034,m.stoneCap,0,.318,0,20);
  tray.name="near_house_stone_tray";
  table.add(tray);
  const edge=new T.Mesh(new T.TorusGeometry(.129,.006,7,24),m.windowTrim);
  edge.rotation.x=Math.PI/2;edge.position.y=.337;table.add(edge);
  const lamp=floorGroup("near_house_terrace_lamp",.021,.335,-.019);
  lamp.add(cyl(.039,.041,.015,m.brassMatte,0,.0075,0,11));
  lamp.add(cyl(.009,.013,.092,m.brassMatte,0,.055,0,9));
  lamp.add(cyl(.031,.069,.074,m.windowTrim,0,.132,0,14));
  lamp.add(cyl(.047,.048,.008,m.lampWarm,0,.095,0,11));
  table.add(lamp);
  // Paired with the slab's top band; share the cart's warm dusk/night batch.
  for(let i=0;i<10;i++){
    const a=Math.PI/2+(i+.5)*Math.PI/20;
    const bead=new T.Mesh(new T.SphereGeometry(.039,7,4),m.lampWarm);
    bead.position.set(-1.2+2.4*Math.cos(a),.666,.5+2.4*Math.sin(a));
    g.add(bead);
  }
  g.add(chair,table);
  return noShadow(g);
}

/** Tiny supported props: no changes to chairs, bistro layout or routes. */
export function terraceTeaSetting(m:Materials){
  const g=floorGroup("viewing_terrace_tea",-2.25,.538,1.65);
  for(const [x,z] of [[-.116,.053],[.108,.086]]) {
    g.add(cyl(.053,.046,.006,m.windowTrim,x,.003,z,12));
    g.add(cyl(.035,.024,.037,m.shutterPink,x,.0245,z,10));
    g.add(cyl(.028,.028,.003,m.walnut,x,.042,z,10));
  }
  g.add(cyl(.080,.073,.009,m.windowTrim,.004,.0045,-.077,14));
  for(const [x,z] of [[-.034,-.091],[.038,-.101],[.006,-.047]]) {
    g.add(cyl(.021,.020,.018,m.wood,x,.018,z,8));
    g.add(cyl(.023,.023,.010,m.pinkDoor,x,.032,z,8));
  }
  return noShadow(g);
}

export function pergolaReadingBook(m:Materials){
  const book=openBook(m);
  book.name="viewing_garden_reading_book";
  book.position.set(.47,.434,.008);
  book.rotation.y=.18;
  return noShadow(book);
}
