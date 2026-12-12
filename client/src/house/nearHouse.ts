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
  g.add(box(length-.068,.043,depth-.051,m.trim,0,rail-.020,0,false));
  for(const s of [-1,1]) for(const t of [-1,1]){
    const x=s*(length/2-.065),z=t*(depth/2-.032);
    g.add(curve([[x+s*.013,.015,z],[x-s*.013,.105,z],[x,.19,z],[x,rail-.023,z]],.012,m.windowTrim,8));
    g.add(cyl(.015,.016,.024,m.windowTrim,x+s*.013,.012,z,8));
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
  stand.add(cyl(.065,.053,.222,m.trim,0,.145,0,14));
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
  const book=openBook(m);
  book.position.set(.336,.329,-.008);book.rotation.y=-.20;
  seat.add(book);g.add(seat);
  return noShadow(g);
}

/** Local to furn_2f (.0 = terrace tile level). Position north of the existing bistro set. */
export function terraceAccents(m:Materials){
  const g=floorGroup("near_house_terrace",0,0,0);
  const chair=floorGroup("near_house_wicker_chair",-2.755,0,.765);
  chair.rotation.y=.12;
  const rattan=m.wood, ribs=m.brassMatte;
  const seat=easedSlab(.322,.298,.025,.065,.004,rattan,0,.298,0);
  chair.add(seat,easedSlab(.271,.247,.028,.060,.004,m.pinkDoor,0,.326,.006));
  for(const s of [-1,1]) for(const t of [-1,1]){
    chair.add(curve([[s*.164,.012,t*.135],[s*.126,.135,t*.113],[s*.127,.274,t*.121]],.012,rattan,8));
    chair.add(cyl(.015,.016,.019,rattan,s*.164,.0095,t*.135,8));
  }
  const crown:[number,number][]=[[-.15,.292],[-.163,.439],[-.122,.553],[0,.598],[.122,.553],[.163,.439],[.15,.292]];
  chair.add(curve(crown.map(([x,y])=>[x,y,-.137-(y-.292)*.175]),.015,rattan,22));
  for(const [i,half,y] of [[0,.130,.368],[1,.144,.406],[2,.148,.443],[3,.130,.477],
    [4,.105,.516],[5,.070,.551]] as const){
    const z=-.131-(y-.292)*.175;
    chair.add(curve([[-half,y,z],[0,y+.010,z-.007],[half,y,z]],i%2?.005:.007,i%2?rattan:ribs,9));
  }
  for(const x of [-.102,-.051,0,.051,.102]){
    const y=.569-Math.abs(x)*.37;
    chair.add(curve([[x,.300,-.135],[x*.91,.449,-.161],[x,y,-.186]],.0055,rattan,10));
  }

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
