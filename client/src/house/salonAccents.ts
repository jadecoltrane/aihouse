import * as T from "three";

import { SALON_ACCENTS } from "./firstFloorLayout";

type P=[number,number,number];

export function buildSalonAccents() {
  const materials:T.Material[]=[];
  function matte(color:number,roughness=.76) {
    const m=new T.MeshStandardMaterial({color,roughness});
    materials.push(m);return m;
  }
  const cream=matte(0xf0e3cf), ivory=matte(0xfff4e2), underset=matte(0xe8d4b9);
  const oak=matte(0xbb956d), brass=matte(0xae8858), stem=matte(0x69774b);
  const rose=matte(0xd7abb3), linen=matte(0xe9c7c6), coral=matte(0xd798a7);
  const mint=matte(0xc0c9aa), creamware=matte(0xf3e4ca,.49);
  const green=[matte(0x55794e),matte(0x729352),matte(0x73915e),matte(0x90a76d)];
  const glass=new T.MeshStandardMaterial({color:0xdde7dc,roughness:.37,transparent:true,
    opacity:.17,depthWrite:false,side:T.FrontSide});
  glass.userData.noShadow=true;materials.push(glass);
  const shadeMat=new T.MeshStandardMaterial({color:0xf7dcad,emissive:0xf3c788,emissiveIntensity:.20,roughness:.82});
  shadeMat.name="salon_lace_glow";
  materials.push(shadeMat);
  function group(name:string,x:number,z:number,yaw=0){
    const g=new T.Group();g.name=name;g.position.set(x,0,z);g.rotation.y=yaw;return g;
  }
  function mesh(g:T.Group,geo:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0,name=""){
    const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.name=name;
    o.castShadow=false;o.receiveShadow=false;g.add(o);return o;
  }
  const block=(g:T.Group,w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number,name="")=>
    mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z,name);
  const cone=(g:T.Group,rt:number,rb:number,h:number,m:T.Material,x:number,y:number,z:number,n=8,open=false)=>
    mesh(g,new T.CylinderGeometry(rt,rb,h,n,1,open),m,x,y,z);
  function line(g:T.Group,a:P,b:P,at:number,bt:number,m:T.Material,n=5){
    const start=new T.Vector3(...a),v=new T.Vector3(...b).sub(start);
    const o=cone(g,bt,at,v.length(),m,start.x+v.x*.5,start.y+v.y*.5,start.z+v.z*.5,n,true);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  }
  type XZ=[number,number];
  function board(g:T.Group,pts:XZ[],depth:number,m:T.Material,x=0,y=0,z=0,name=""){
    const outline=new T.Shape();outline.moveTo(...pts[0]!);
    for(const v of pts.slice(1))outline.lineTo(...v);
    outline.closePath();
    return mesh(g,new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false}),m,x,y,z,name);
  }
  const chamfer=(w:number,h:number,b:number):XZ[]=>[
    [-w/2+b,-h/2],[w/2-b,-h/2],[w/2,-h/2+b],[w/2,h/2-b],
    [w/2-b,h/2],[-w/2+b,h/2],[-w/2,h/2-b],[-w/2,-h/2+b],
  ];

  const plant=group("salon_tall_lush_plant",SALON_ACCENTS.plant.x,SALON_ACCENTS.plant.z);
  cone(plant,.104,.081,.192,creamware,0,.096,0);
  cone(plant,.112,.111,.028,ivory,0,.190,0);
  cone(plant,.092,.092,.009,oak,0,.206,0);
  function leaf(start:P,end:P,w:number,a:number,mat:T.Material){
    const pos:number[]=[];
    const mid:P=[(start[0]+end[0])*.5,(start[1]+end[1])*.5+.030,(start[2]+end[2])*.5];
    const left:P=[mid[0]+Math.cos(a)*w,mid[1]-.018,mid[2]+Math.sin(a)*w];
    const right:P=[mid[0]-Math.cos(a)*w,mid[1]-.014,mid[2]-Math.sin(a)*w];
    const face=(p:P,q:P,r:P)=>pos.push(...p,...q,...r,...p,...r,...q);
    face(start,left,mid);face(start,mid,right);face(mid,left,end);face(mid,end,right);
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
    geo.computeVertexNormals();mesh(plant,geo,mat);
  }
  for(let i=0;i<5;i++){
    const t=i*2.4,dx=Math.cos(t),dz=Math.sin(t),h=.77+(i%3)*.131;
    const a:P=[i%2?.026:-.021,.205,i%3*.016-.016],tip:P=[dx*.138,h+.164,dz*.153];
    line(plant,a,tip,.011,.004,stem,5);
    for(let j=0;j<3;j++){
      const y=.47+j*.186+i%3*.061, b=t+(j%2?.43:-.63), r=.083+(j%2)*.060;
      const p:P=[dx*(.028+j*.031),y,dz*(.031+j*.028)];
      leaf(p,[Math.cos(b)*(.209+j%2*.010),y+r,Math.sin(b)*.215],.052+j%2*.014,b+Math.PI*.5,green[(i+j)%green.length]!);
    }
    leaf(tip,[dx*.171,h+.278,dz*.175],.041,t+Math.PI*.5,green[(i+1)%green.length]!);
  }

  for(let i=0;i<5;i++){
    const t=.84+i*2.3999,z=Math.sin(t),x=Math.cos(t),h=.53+i*.087;
    leaf([x*.017,h,z*.025],[x*.146,h+.113,z*.153],.062,t+Math.PI*.5,green[(i+1)%green.length]!);
  }

  const c=SALON_ACCENTS.chair;
  const chair=group("salon_rose_armchair",c.x,c.z,c.yaw);
  for(const x of [-.146,.146])for(const z of [-.138,.144])
    line(chair,[x*1.07,0,z*1.10],[x,.148,z],.017,.031,oak,6);
  const seat=board(chair,chamfer(.365,.347,.041),.067,cream,0,.079,.000);
  seat.rotation.x=-Math.PI/2;
  const pad=board(chair,chamfer(.339,.317,.042),.071,rose,0,.146,.000,"salon_chair_cushion");
  pad.rotation.x=-Math.PI/2;
  const back:XZ[]=[[-.163,.135],[.163,.135],[.163,.410],[.122,.505],[.061,.548],[-.061,.548],[-.126,.499],[-.163,.410]];
  board(chair,back,.066,cream,0,0,-.180);
  board(chair,[[-.136,.181],[.136,.181],[.136,.403],[.094,.477],[.044,.51],[-.048,.51],[-.103,.470],[-.136,.399]],.029,rose,0,0,-.115);
  for(const x of [-.167,.167]){
    const arm=board(chair,[[-.132,.235],[-.122,.312],[.104,.307],[.156,.284],[.161,.245],[.126,.224]],.051,cream,x-.026,0,0);
    arm.rotation.y=-Math.PI/2;arm.position.x=x+.026;
    line(chair,[x,.139,.121],[x,.251,.129],.019,.020,oak,5);
  }
  const pillow=board(chair,chamfer(.133,.111,.023),.051,linen,.061,.247,-.098);
  pillow.rotation.z=-.17;

  const p=SALON_ACCENTS.lamp;
  const lamp=group("salon_warm_shaded_floor_lamp",p.x,p.z);
  cone(lamp,.080,.102,.028,brass,0,.014,0,10);
  cone(lamp,.012,.022,.685,brass,0,.362,0,6,true);
  cone(lamp,.024,.014,.046,oak,0,.709,0,6);
  // Pleated linen bell; the scalloped trim is cut into the lower skirt.
  // Its widest fold is still inside the original .24 x .24 placement.
  const pleats = new T.CylinderGeometry(.066,.117,.188,32,2,true);
  const pos=pleats.getAttribute("position");
  for(let i=0;i<pos.count;i++){
    const k=i%33,row=Math.floor(i/33);
    const f=(k%2?.91:1)*(row===1?.91:1);
    pos.setXYZ(i,pos.getX(i)*f,pos.getY(i),pos.getZ(i)*f);
  }
  pleats.computeVertexNormals();
  mesh(lamp,pleats,shadeMat,0,.809,0,"salon_warm_lamp_shade");
  const lace=new T.CylinderGeometry(.117,.119,.025,32,1,true);
  const edge=lace.getAttribute("position");
  for(let i=0;i<edge.count;i++){
    const k=i%33,scale=k%2?.91:1;
    edge.setXYZ(i,edge.getX(i)*scale,edge.getY(i)+(i>=33&&k%2?.014:0),edge.getZ(i)*scale);
  }
  lace.computeVertexNormals();
  mesh(lamp,lace,ivory,0,.704,0,"salon_scalloped_lace");
  cone(lamp,.067,.066,.011,brass,0,.901,0,12);
  cone(lamp,.013,.014,.023,brass,0,.912,0,6);

  const d=SALON_ACCENTS.cabinet;
  const cabinet=group("salon_french_glazed_display",d.x,d.z,d.yaw);
  block(cabinet,.52,.027,.25,underset,0,.036,0);
  for(const x of [-.214,.214])for(const z of [-.096,.094])
    line(cabinet,[x,.00,z],[x,.092,z],.018,.023,cream,5);
  block(cabinet,.52,.19,.244,cream,0,.140,0);
  block(cabinet,.438,.135,.012,ivory,0,.146,.128);
  block(cabinet,.071,.014,.014,brass,0,.166,.139);
  block(cabinet,.50,.672,.020,underset,0,.559,-.111);
  for(const x of [-.245,.245]){
    block(cabinet,.033,.655,.218,cream,x,.559,0);
    block(cabinet,.033,.668,.026,ivory,x,.559,.115);
  }
  for(const y of [.252,.478,.687,.866])
    block(cabinet,.492,.021,.240,y===.866?underset:cream,0,y,0);
  for(const x of [-.228,0,.228])block(cabinet,.020,.607,.022,ivory,x,.557,.121);
  for(const y of [.261,.862])block(cabinet,.467,.024,.024,ivory,0,y,.122);
  // Shallow molded crest has a boned central arch and two lower curved sides.
  board(cabinet,[[-.269,.866],[.269,.866],[.264,.913],[.158,.920],[.091,.957],[.045,.976],[-.049,.976],[-.106,.954],[-.163,.923],[-.264,.913]],.033,ivory,0,0,.106);
  block(cabinet,.535,.021,.248,cream,0,.889,-.001);
  for(const x of [-.021,.021])block(cabinet,.012,.044,.015,brass,x,.522,.135);
  const pane=mesh(cabinet,new T.PlaneGeometry(.455,.598),glass,0,.561,.123,"salon_display_glass");
  pane.renderOrder=9;
  // Shelf 1: cream teapot (body, angular spout, handle) and two pastel cups.
  function cup(x:number,y:number,z:number,mat:T.Material){
    cone(cabinet,.038,.042,.010,creamware,x,y+.005,z,7,true);
    cone(cabinet,.028,.022,.041,mat,x,y+.025,z,7,true);
    line(cabinet,[x+.024,y+.047,z],[x+.041,y+.037,z],.005,.005,mat,4);
    line(cabinet,[x+.041,y+.037,z],[x+.026,y+.020,z],.005,.005,mat,4);
  }
  cone(cabinet,.046,.038,.039,creamware,-.131,.514,.026,7);
  cone(cabinet,.026,.046,.029,creamware,-.131,.548,.026,7);
  line(cabinet,[-.091,.532,.029],[-.068,.556,.029],.013,.007,creamware,5);
  line(cabinet,[-.170,.522,.029],[-.187,.542,.029],.006,.006,creamware,4);
  line(cabinet,[-.187,.542,.029],[-.165,.554,.029],.006,.006,creamware,4);
  cup(.017,.489,.037,rose);cup(.128,.489,.021,mint);
  // Top shelf: blush and pistachio macarons; lower shelf a tiny ribbon box.
  for(const [x,z,m] of [[-.132,.038,rose],[-.022,.048,mint],[.103,.023,coral]] as const){
    cone(cabinet,.039,.038,.011,creamware,x,.704,z,7,true);
    cone(cabinet,.028,.029,.025,m,x,.718,z,7);
    cone(cabinet,.030,.030,.006,ivory,x,.721,z,7,true);
  }
  block(cabinet,.104,.068,.080,linen,-.088,.297,.023);
  block(cabinet,.117,.017,.088,rose,-.088,.333,.023);
  block(cabinet,.013,.018,.088,ivory,-.088,.342,.023);
  cup(.097,.263,.031,creamware);
  // A low posy beside the cabinet, not on the entrance drawer.
  const flowers=group("salon_display_posy",SALON_ACCENTS.posy.x,SALON_ACCENTS.posy.z);
  cone(flowers,.075,.087,.205,ivory,0,.103,0,8);
  cone(flowers,.081,.075,.021,creamware,0,.212,0,7);
  for(const [i,x,y,z] of [[0,-.051,.344,.024],[1,.029,.367,-.039],[2,.064,.302,.036],[3,-.038,.315,-.056]] as const){
    line(flowers,[0,.214,0],[x,y,z],.005,.004,stem,4);
    mesh(flowers,new T.OctahedronGeometry(.048).scale(1.08,.68,1.04),i%2?rose:creamware,x,y,z);
  }
  return {objects:[plant,chair,lamp,cabinet,flowers],materials};
}
