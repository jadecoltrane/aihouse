import * as T from "three";
import { PIANO_NOOK as plan } from "./pianoLayout";

type Palette={linen:T.Material; ash:T.Material;};
type XYZ=[number,number,number];
function add(g:T.Group,geo:T.BufferGeometry,m:T.Material,x=0,y=0,z=0,name=""){
  const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.name=name;g.add(o);return o;
}
function box(g:T.Group,m:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,name=""){
  return add(g,new T.BoxGeometry(w,h,d),m,x,y,z,name);
}
function rod(g:T.Group,m:T.Material,a:XYZ,b:XYZ,r:number,r2=r,name="",facets=6){
  const A=new T.Vector3(...a), B=new T.Vector3(...b), d=B.clone().sub(A), mid=A.clone().lerp(B,.5);
  const o=add(g,new T.CylinderGeometry(r2,r,d.length(),facets),m,mid.x,mid.y,mid.z,name);
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o;
}
// Sweeping bass shoulder with a tapered tail and concave treble side, not an upright case.
function outline(hole=false){
  const s=hole?new T.Path():new T.Shape();
  s.moveTo(-.438,-.070);s.lineTo(.438,-.070);
  s.bezierCurveTo(.446,.02,.414,.105,.347,.151);
  s.bezierCurveTo(.137,.263,.192,.392,.101,.500);
  s.bezierCurveTo(.022,.602,-.188,.600,-.291,.499);
  s.bezierCurveTo(-.411,.380,-.443,.172,-.438,-.070);
  return s;
}
function caseLayer(g:T.Group,m:T.Material,h:number,y:number,scale=1, ring=false,name=""){
  const shape=outline() as T.Shape;
  if(ring){
    const hole=outline(true); const inner=new T.Path(hole.getPoints(5).map(p=>p.multiplyScalar(.915)));shape.holes.push(inner);
  }
  const mesh=add(g,new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:5}),m,0,y,0,name);
  mesh.rotation.x=-Math.PI/2;mesh.scale.set(scale,scale,1);return mesh;
}
function cabriole(g:T.Group,m:T.Material,x:number,z:number,top:number,name:string,sz=1){
  const points:XYZ[]=[[x,.009,z],[x*.98,.039,z-.012],[x*.91,top*.54,z-.021],[x,top*.88,z],[x,top,z]];
  const rings=[[.011,.012],[.015,.018],[.016,.019],[.030,.027],[.025,.023]] as const;
  const vertices:number[]=[],indices:number[]=[];
  points.forEach(([u,y,v],j)=>{
    for(let i=0;i<8;i++){const a=i*Math.PI/4;vertices.push(u+Math.cos(a)*rings[j]![0]*sz,y,v+Math.sin(a)*rings[j]![1]*sz);}
  });
  for(let j=0;j<4;j++)for(let i=0;i<8;i++){
    const a=j*8+i,b=j*8+(i+1)%8;indices.push(a,a+8,b,b,a+8,b+8);
  }
  for(let i=1;i<7;i++)indices.push(0,i,i+1,32,32+i+1,32+i);
  const geometry=new T.BufferGeometry();geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));geometry.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(vertices.length/3*2),2));geometry.setIndex(indices);geometry.computeVertexNormals();
  add(g,geometry,m,0,0,0,name);
}
function rounded(g:T.Group,m:T.Material,w:number,d:number,h:number,r:number,y:number,name:string){
  const a=w/2,b=d/2,s=new T.Shape();
  s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);
  s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
  s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
  const mesh=add(g,new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:3}),m,0,y,0,name);
  mesh.rotation.x=-Math.PI/2;return mesh;
}

export function buildBabyGrand(m:Palette){
  const lacquer=new T.MeshPhysicalMaterial({color:0xfffdf8,roughness:.28,metalness:.02,clearcoat:.75,clearcoatRoughness:.24});
  const champagne=new T.MeshStandardMaterial({color:0xf2dce6,metalness:.16,roughness:.28,emissive:0xfff1f6,emissiveIntensity:.08});
  const blush=new T.MeshStandardMaterial({color:0x98cbb4,roughness:.84});
  const ivoryKey=new T.MeshStandardMaterial({color:0xfffaf2,roughness:.48,metalness:0,emissive:0xfff9ef,emissiveIntensity:.07});
  const black=new T.MeshStandardMaterial({color:0x4a403e,roughness:.54,metalness:0});
  const keyBed=new T.MeshStandardMaterial({color:0xdcd2c8,roughness:.78});
  const keyFelt=new T.MeshStandardMaterial({color:0x9d6d76,roughness:.92});
  const soundboard=new T.MeshStandardMaterial({color:0xedd4a6,roughness:.46});
  const lamplight=new T.MeshStandardMaterial({color:0xffebd3,emissive:0xeeb27a,emissiveIntensity:.27,roughness:.86,side:T.DoubleSide});
  const piano=new T.Group();piano.name="interior_french_baby_grand";piano.position.set(plan.x,0,plan.z);piano.rotation.y=plan.angle;piano.scale.setScalar(plan.scale);
  caseLayer(piano,lacquer,.029,.423,1,false,"piano_case_base");
  caseLayer(piano,soundboard,.006,.455,.94,false,"piano_soundboard");
  caseLayer(piano,lacquer,.060,.452,1,true,"piano_curved_case");
  caseLayer(piano,champagne,.008,.512,1.005,true,"piano_champagne_case_rim");
  for(const [x,z] of [[-.354,.053],[.347,.055],[-.140,-.456]] as const){
    cabriole(piano,lacquer,x,z,.436,"piano_cabriole_leg");
    add(piano,new T.CylinderGeometry(.020,.022,.012,8),champagne,x,.006,z,"piano_caster");
  }
  const lid=new T.Group();lid.name="piano_half_propped_lid";lid.position.set(-.389,.528,0);lid.rotation.z=.54;
  const lidInset=new T.Group();lidInset.position.x=.389;lid.add(lidInset);piano.add(lid);
  // Bright pearl-white lid underside with a delicate champagne-gold outer ring (no muddy dark underside!)
  caseLayer(lidInset,lacquer,.018,.002,1.009,false,"piano_pearl_white_lid");
  caseLayer(lidInset,champagne,.008,0,1.012,true,"piano_lid_champagne_edge");
  rod(piano,champagne,[.272,.471,-.115],[.201,.878,-.155],.007,.005,"piano_gold_lid_prop");
  for(let i=0;i<17;i++){
    const a=-.326+i*.038;
    const t=-.308+i*.018;
    rod(piano,champagne,[a,.471,.054],[t,.471,-.475+i*.018],.0014,.0014,"piano_string",4);
  }
  box(piano,lacquer,.879,.039,.153,0,.423,.134,"piano_key_shelf");
  // Full 88-key layout (A0 through C8). Very fine ivory seams and
  // softly rounded, muted espresso sharps; every surface has a distinct
  // height so the tiny contacts cannot flicker against the keybed.
  box(piano,keyBed,.766,.008,.128,0,.446,.137,"piano_keyboard_inset");
  box(piano,keyFelt,.754,.004,.007,0,.454,.078,"piano_key_felt");
  box(piano,lacquer,.790,.008,.012,0,.448,.204,"piano_ivory_front_lip");
  const whiteCount=52,step=.752/whiteCount;
  const keyShape=(width:number,length:number,height:number,bevel:number)=>{
    const shape=new T.Shape(),w=width/2,d=length/2;
    shape.moveTo(-w,-d);shape.lineTo(w,-d);shape.lineTo(w,d);shape.lineTo(-w,d);shape.closePath();
    const geo=new T.ExtrudeGeometry(shape,{depth:height-2*bevel,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:1});
    geo.rotateX(-Math.PI/2);geo.translate(0,bevel,0);return geo;
  };
  // Share authored geometry; the villa's existing static furniture batch
  // merges the keys. Disable key shadows to avoid thin black shadow acne.
  const whiteGeo=keyShape(step-.00145-.0006,.112,.010,.00030);
  const sharpGeo=keyShape(step*.53-.0007,.064,.009,.00035);
  const sharpAfter=[true,false,true,true,false,true,true]; // A B C D E F G
  for(let i=0;i<whiteCount;i++){
    const x=-.376+(i+.5)*step;
    const white=add(piano,whiteGeo.clone(),ivoryKey,x,.4515,.139,"piano_ivory_key");
    white.castShadow=white.receiveShadow=false;
    if(i<whiteCount-1&&sharpAfter[i%7]){
      const sharp=add(piano,sharpGeo.clone(),black,x+step/2,.4628,.114,"piano_dark_key");
      sharp.castShadow=sharp.receiveShadow=false;
    }
  }
  whiteGeo.dispose();sharpGeo.dispose();
  for(const x of [-.415,.415]) box(piano,lacquer,.049,.025,.132,x,.453,.131,"piano_key_cheek");
  box(piano,champagne,.790,.006,.006,0,.470,.072,"piano_fallboard_gold_line");
  const lyre=new T.Group();lyre.name="piano_ornate_pedal_lyre";piano.add(lyre);
  const scroll=(mat:T.Material,points:XYZ[],r:number,n:number)=>
    add(lyre,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),n,r,5,false),mat);
  // Ivory lyre shoulders meet the key shelf and curve into a scalloped gold pedal rail.
  rounded(lyre,lacquer,.206,.080,.026,.022,.379,"piano_lyre_crown").position.z=.124;
  rounded(lyre,champagne,.201,.079,.007,.020,.378,"piano_lyre_crown_inlay").position.z=.124;
  for(const sign of [-1,1]){
    scroll(lacquer,[[sign*.096,.37,.123],[sign*.099,.302,.131],[sign*.089,.254,.147],
      [sign*.061,.207,.147],[sign*.073,.136,.151],[sign*.069,.064,.157]],.013,11);
    scroll(champagne,[[sign*.072,.351,.140],[sign*.081,.294,.147],[sign*.052,.238,.158],
      [sign*.038,.205,.162],[sign*.053,.173,.163],[sign*.061,.106,.165]],.005,12);
  }
  scroll(champagne,[[-.080,.068,.166],[-.035,.058,.167],[0,.064,.167],[.035,.058,.167],[.080,.068,.166]],.006,8);
  rounded(lyre,lacquer,.174,.067,.031,.020,.024,"piano_carved_pedal_shoe").position.z=.158;
  add(lyre,new T.SphereGeometry(.013,8,5),champagne,0,.269,.155).scale.set(.66,1.45,.47);
  for(const [i,p] of plan.pedalLocal.entries()){
    rod(lyre,champagne,[p.x,.355,.121],[p.x,.069,.165],.003,.003);
    rod(lyre,champagne,[p.x,.063,.154],[p.x,.039,.211],.006,.010);
    const pedal=rounded(lyre,champagne,.027,.064,.014,.012,.032,"piano_pedal");
    pedal.position.x=p.x;pedal.position.z=.220;
    const anchor=new T.Object3D();anchor.name="piano_pedal_target_"+i;anchor.position.set(p.x,p.y,p.z);lyre.add(anchor);
  }
  const score=new T.Group();score.name="piano_score";score.position.set(0,.512,.057);score.rotation.x=-.25;piano.add(score);
  box(score,lacquer,.267,.016,.048,0,.018,0,"piano_music_rest");
  for(const s of [-1,1]){
    const page=new T.Group();page.rotation.y=s*.12;score.add(page);
    box(page,blush,.119,.130,.007,s*.060,.084,.000);
    box(page,m.linen,.115,.125,.006,s*.058,.085,.006);
    const ink=(m:T.Material,w:number,h:number,x:number,y:number,z:number)=>add(page,new T.PlaneGeometry(w,h),m,x,y,z);
    for(let row=0;row<2;row++){
      for(let line=0;line<5;line++)ink(m.ash,.086,.0011,s*.058,.063+row*.046+line*.004,.010);
      for(let note=0;note<4;note++){
        const x=s*.058-.030+note*.017,y=.066+row*.046+(note*3%5)*.0035;
        ink(black,.004,.0025,x,y,.011);ink(black,.001,.010,x+.0017,y+.005,.011);
      }
    }
  }

  const keysAnchor=new T.Object3D();keysAnchor.name="piano_keyboard_target";keysAnchor.position.set(plan.keyboardLocal.x,plan.keyboardLocal.y,plan.keyboardLocal.z);piano.add(keysAnchor);
  const bench=new T.Group();bench.name="interior_piano_bench";bench.position.set(plan.seat.x,0,plan.seat.z);bench.rotation.y=plan.angle;
  for(const x of [-.190,.190])for(const z of [-.092,.092]){
    cabriole(bench,lacquer,x,z,.231,"piano_bench_cabriole_leg",.76);
    add(bench,new T.CylinderGeometry(.014,.014,.011,8),lacquer,x,.0055,z);
  }
  rounded(bench,lacquer,.494,.263,.038,.036,.195,"piano_bench_ivory_apron");
  rounded(bench,champagne,.475,.247,.006,.035,.230,"piano_bench_piping");
  rounded(bench,blush,.462,.238,plan.seatLocal-.234,.047,.234,"piano_bench_blush_cushion");

  const rug=new T.Group();rug.name="interior_piano_cream_rug";rug.position.set(plan.rug.x,.012,plan.rug.z);
  add(rug,new T.CylinderGeometry(plan.rug.radius,plan.rug.radius,.004,40),m.ash,0,.002,0,"piano_rug_binding");
  add(rug,new T.CylinderGeometry(plan.rug.radius-.013,plan.rug.radius-.013,.004,40),m.linen,0,.0037,0,"piano_cream_rug_pile");

  const lamp=new T.Group();lamp.name="interior_piano_floor_lamp";lamp.position.set(plan.lamp.x,0,plan.lamp.z);
  add(lamp,new T.CylinderGeometry(.080,.088,.019,16),lacquer,0,.0095,0);
  add(lamp,new T.CylinderGeometry(.049,.071,.015,12),champagne,0,.026,0);
  rod(lamp,champagne,[0,.029,0],[0,.832,0],.009,.0055,"piano_lamp_slender_stem");
  const folds=56, vertices:number[]=[], uv:number[]=[], idx:number[]=[];
  const profile=[[.152,.754],[.132,.798],[.090,.885]] as const;
  for(const [j,[r,y]] of profile.entries())for(let i=0;i<=folds;i++){
    const a=i/folds*Math.PI*2,rad=r+(i%2?.0055:-.0055);
    vertices.push(rad*Math.cos(a),y,rad*Math.sin(a));uv.push(i/folds,j/(profile.length-1));
  }
  for(let j=0;j<profile.length-1;j++)for(let i=0;i<folds;i++){
    const a=j*(folds+1)+i,b=a+folds+1;idx.push(a,a+1,b,a+1,b+1,b);
  }
  const pleat=new T.BufferGeometry();
  pleat.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  pleat.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  pleat.setIndex(idx);pleat.computeVertexNormals();
  add(lamp,pleat,lamplight,0,0,0,"piano_lamp_pleated_ivory_shade");
  add(lamp,new T.TorusGeometry(.152,.0025,4,28),lacquer,0,.754,0).rotation.x=-Math.PI/2;
  add(lamp,new T.CylinderGeometry(.090,.090,.008,18),lacquer,0,.884,0);
  add(lamp,new T.SphereGeometry(.012,8,5),champagne,0,.896,0);
  return {piano,bench,rug,lamp,materials:[lacquer,champagne,blush,ivoryKey,black,keyBed,keyFelt,soundboard,lamplight]};
}
