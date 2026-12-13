import * as T from "three";

import { SALON_ACCENTS } from "./firstFloorLayout";

type P=[number,number,number];

export function buildSalonAccents() {
  const materials:T.Material[]=[];
  function matte(color:number,roughness=.76) {
    const m=new T.MeshStandardMaterial({color,roughness});
    materials.push(m);return m;
  }
  const cream=matte(0xf0e3cf), ivory=matte(0xfff4e2);
  const oak=matte(0xbb956d), brass=matte(0xae8858), stem=matte(0x69774b);
  const rose=matte(0xd7abb3), linen=matte(0xe9c7c6);
  const creamware=matte(0xf3e4ca,.49);
  const green=[matte(0x55794e),matte(0x729352),matte(0x73915e),matte(0x90a76d)];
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

  return {objects:[plant,chair,lamp],materials};
}
