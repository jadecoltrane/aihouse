import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { ROUND_WINDOWS, FLOOR_Y } from "./villaConfig";

type Palette=ReturnType<typeof createCollection>;
export const ATTIC_ACCENTS={
  liftPlant:{x:.47,z:-.95,r:.18},
  bookPlant:{x:3.29,z:-1.05,r:.17},
  sideTable:{x:2.56,z:-1.19,r:.13},
  floorLamp:{x:2.83,z:-2.45,r:.09},
  pillows:[{x:1.34,z:1.67,r:.145},{x:2.4,z:1.70,r:.145}],
} as const;

function textile(p:Palette,kind:"pile"|"check"){
  const canvas=typeof document==="undefined"?undefined:document.createElement("canvas");
  if(canvas){
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle=kind==="pile"?"#eee5d2":"#efdbd0";ctx.fillRect(0,0,128,128);
    if(kind==="check")for(let n=0;n<128;n+=32){
      ctx.fillStyle="rgba(181,92,109,.24)";
      ctx.fillRect(n,0,15,128);ctx.fillRect(0,n,128,15);
      ctx.fillStyle="rgba(246,236,217,.6)";
      ctx.fillRect(n+17,0,1,128);ctx.fillRect(0,n+17,128,1);
    }
    let seed=23523;
    const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<3800;i++){
      ctx.fillStyle=kind==="pile" ? (i%3?"rgba(255,251,237,.23)":"rgba(152,111,72,.06)") : (i%3?"rgba(255,248,232,.34)":"rgba(112,82,60,.20)");
      ctx.fillRect(rand()*128,rand()*128,1+rand()*2,1+rand()*(kind==="pile"?4:1.2));
    }
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  if(kind==="check")tex.repeat.set(2.8,2.8);
  p.registerTexture(tex);
  return tex;
}

export function atticPalette(p:Palette):Palette{
  const tone=(color:number,map?:T.Texture)=>{
    const m=new T.MeshStandardMaterial({color,map:map??null,roughness:.96});
    p.register(m);return m;
  };
  const cream=tone(0xeedcc1), linen=tone(0xf3e4cf), ash=tone(0xe1bda0), rose=tone(0xe5a8b0);
  return {
    ...p,cream,linen,ash,rose,
    atticWood:cream,atticTextile:rose,
    loungePink:tone(0xffffff,textile(p,"check")),
    loungeTrim:rose,
    member:{
      ...p.member,
      gpt:{wood:cream,edge:tone(0xe1ba71),textile:tone(0xf3d491)},
      grok:{wood:cream,edge:tone(0xc98696),textile:rose},
    },
  };
}

export function atticQuilt(p:Palette,warm:boolean){
  const c=(typeof document==="undefined"?undefined:document.createElement("canvas"));
  if(c){
    c.width=c.height=256;
    const ctx=c.getContext("2d")!;
    ctx.fillStyle=warm?"#f3e1ad":"#eec6c5";ctx.fillRect(0,0,256,256);
    ctx.strokeStyle=warm?"#e4c991":"#dda3ab";ctx.lineWidth=1.45;
    for(let i=-256;i<512;i+=36){
      ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+256,256);ctx.stroke();
      ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i-256,256);ctx.stroke();
    }
    ctx.fillStyle=warm?"#fff0ca":"#fae1d6";
    for(let row=0;row<256;row+=18)for(let col=0;col<256;col+=36){
      const x=col+(row%36),y=row;ctx.beginPath();
      ctx.arc(x,y,1.7,0,Math.PI*2);ctx.fill();
    }
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;p.registerTexture(map);
  const mat=new T.MeshStandardMaterial({map,roughness:.97});p.register(mat);return mat;
}

const yStar=FLOOR_Y.f3;
const placement=(name:string,x:number,y:number,z:number)=>{
  const g=new T.Group();g.name=name;g.position.set(x,y,z);return g;
};
const std=(p:Palette,color:number)=>{const m=new T.MeshStandardMaterial({color,roughness:.86});p.register(m);return m;};
const glow=(p:Palette,color:number)=>{const m=new T.MeshStandardMaterial({color,roughness:.92,emissive:0xffbf66,emissiveIntensity:.19});p.register(m);return m;};
function cyl(g:T.Group,m:T.Material,r1:number,r2:number,h:number,y:number,facets=18){
  const mesh=new T.Mesh(new T.CylinderGeometry(r1,r2,h,facets),m);mesh.position.y=y;
  mesh.receiveShadow=true;g.add(mesh);return mesh;
}
function dot(g:T.Group,m:T.Material,x:number,y:number,z:number,r:number,sx=1,sy=1,sz=1,segments=10,rings=7){
  const o=new T.Mesh(new T.SphereGeometry(r,segments,rings),m);o.scale.set(sx,sy,sz);
  o.position.set(x,y,z);o.receiveShadow=true;g.add(o);return o;
}

export function addAtticRug(g:T.Group,p:Palette){
  const rugMaterial=new T.MeshStandardMaterial({map:textile(p,"pile"),roughness:1});
  p.register(rugMaterial);
  const rug=easedSlab(1.54,2.01,.011,.235,.003,rugMaterial,1.875,.014,.84);
  rug.name="attic_single_pile_rug";g.add(rug);
  for(const [i,s] of ATTIC_ACCENTS.pillows.entries()){
    const c=placement("attic_floor_cushion_"+i,s.x,.0032,s.z);
    const m=i?p.member.gpt.textile:p.rose;
    dot(c,m,0,.050,0,s.r,1,.27,1);
    const seam=new T.Mesh(new T.TorusGeometry(s.r*.965,.005,6,24),p.linen);
    seam.rotation.x=-Math.PI/2;seam.position.y=.048;c.add(seam);
    dot(c,i?p.member.gpt.edge:p.member.grok.edge,0,.088,0,.014,1,.35,1);
    g.add(c);
  }
}

export function addAtticStars(g:T.Group,p:Palette){
  const rw=ROUND_WINDOWS[0]!;
  // Entire chain is on the room face of the south gable, outside the glass radius.
  const cx=rw.center,cy=rw.y-yStar,r=rw.r+.091,z=2.782;
  const wire=new T.Mesh(new T.TorusGeometry(r,.0025,5,60),p.brass);
  wire.position.set(cx,cy,z);wire.name="attic_star_wire";g.add(wire);
  const s=new T.Shape();
  for(let i=0;i<10;i++){
    const a=Math.PI*.5+i*Math.PI/5,rr=i%2?.012:.026;
    const x=Math.cos(a)*rr,y=Math.sin(a)*rr;
    if(i)s.lineTo(x,y);else s.moveTo(x,y);
  } s.closePath();
  const geometry=new T.ExtrudeGeometry(s,{depth:.007,bevelEnabled:false,curveSegments:1});
  const lights=new T.InstancedMesh(geometry,glow(p,0xf3cb83),18);
  lights.name="attic_warm_star_chain";
  const m=new T.Matrix4();
  for(let i=0;i<lights.count;i++){
    const angle=2*Math.PI*(i+.2)/lights.count;
    m.makeRotationZ(.12*Math.sin(i*1.3));
    m.setPosition(cx+Math.cos(angle)*r,cy+Math.sin(angle)*r,z-.004);
    lights.setMatrixAt(i,m);
  }
  lights.computeBoundingSphere();g.add(lights);
}

function lamp(p:Palette,name:string,x:number,y:number,z:number,tall:boolean){
  const g=placement(name,x,y,z);
  const h=tall?.535:.142,rad=tall?.078:.041;
  cyl(g,p.brass,rad*.89,rad,.017,.0085);
  cyl(g,p.brass,tall?.01:.008,tall?.014:.013,h,h*.5);
  cyl(g,glow(p,0xeecb95),rad*.73,rad*1.36,tall?.13:.072,h,14);
  cyl(g,p.cream,rad*.72,rad*.72,.007,h+(tall?.068:.039),14);
  cyl(g,p.cream,rad*1.34,rad*1.34,.005,h-(tall?.065:.036),14);
  return g;
}

function broadleaf(g:T.Group,p:Palette,name:string,o:{x:number,z:number},m:T.Material,dark:T.Material){
  const root=placement(name,o.x,0,o.z);
  cyl(root,p.cream,.081,.057,.135,.0675);
  cyl(root,p.rose,.084,.081,.014,.129);
  cyl(root,p.oak,.072,.072,.005,.135);
  for(let i=0;i<7;i++){
    const a=i*2.39996,l=.095+(i%3)*.013,yy=.25+(i%3)*.062;
    const tip=new T.Vector3(Math.cos(a)*l,yy,Math.sin(a)*l);
    const center=new T.Vector3(0,.135,0);
    const mid=tip.clone().lerp(center,.40);mid.y+=.045;
    const stem=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(center,mid,tip),5,.0031,4,false),dark);
    root.add(stem);
    const leaf=dot(root,i%3?m:dark,tip.x,tip.y,tip.z,.073,.67,.21,1.17);
    leaf.rotation.y=Math.PI*.5-a;leaf.rotation.x=i%2?.36:-.19;
  }
  g.add(root);
}

export function addAtticDecor(g:T.Group,p:Palette){
  const green=std(p,0x719c63),deep=std(p,0x4b794e);
  broadleaf(g,p,"attic_plant_shelf",ATTIC_ACCENTS.bookPlant,green,deep);
  broadleaf(g,p,"attic_plant_lift",ATTIC_ACCENTS.liftPlant,green,deep);
  const tl=ATTIC_ACCENTS.sideTable;
  const table=placement("attic_round_side_table",tl.x,0,tl.z);
  cyl(table,p.cream,.095,.103,.021,.0105);
  cyl(table,p.cream,.018,.031,.304,.152);
  cyl(table,p.brass,.129,.129,.014,.308);
  cyl(table,p.linen,.126,.128,.012,.318);
  const cup=placement("attic_side_tea",-.035,.324,.025);
  cyl(cup,p.rose,.029,.03,.006,.003);cyl(cup,p.cream,.020,.014,.026,.018);
  table.add(cup);g.add(table);
  g.add(lamp(p,"attic_floor_lamp",ATTIC_ACCENTS.floorLamp.x,0,ATTIC_ACCENTS.floorLamp.z,true));
}

export function addAtticCabinetDecor(g:T.Group,p:Palette){
  // Cabinet's own sealed limestone top is h=.34; every object is fixed to that support.
  const vase=placement("attic_sakura_bouquet",1.63,.34,2.55);
  const base=new T.Mesh(new T.LatheGeometry([
    new T.Vector2(.035,0),new T.Vector2(.039,.016),new T.Vector2(.049,.047),
    new T.Vector2(.043,.086),new T.Vector2(.029,.103),new T.Vector2(.024,.136),
    new T.Vector2(.027,.142),new T.Vector2(.022,.145),new T.Vector2(.020,.125),
  ],16),p.rose);
  base.receiveShadow=true;vase.add(base);
  const stem=std(p,0x68915b);
  for(let i=0;i<7;i++){
    const a=i*2.4,r=.044+(i%3)*.02,h=.216+(i%4)*.028;
    const v=new T.Vector3(Math.cos(a)*r,h,Math.sin(a)*r);
    const points=[new T.Vector3(0,.099,0),v.clone().multiplyScalar(.46).add(new T.Vector3(0,.094,0)),v];
    vase.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),3,.0022,3,false),stem));
    for(let j=0;j<5;j++){const t=j*2*Math.PI/5;dot(vase,i%3?p.rose:p.linen,v.x+Math.cos(t)*.013,v.y+.004,v.z+Math.sin(t)*.013,.009,1,.55,1,6,4);}
    dot(vase,p.member.gpt.edge,v.x,v.y+.009,v.z,.008,1,.5,1,6,4);
  }
  const rabbit=placement("attic_ceramic_rabbit",1.89,.34,2.54);
  dot(rabbit,p.linen,0,.034,0,.039,.84,.85,1);
  dot(rabbit,p.linen,.002,.081,-.002,.026,.91,1,1);
  for(const a of [-1,1]){
    const ear=dot(rabbit,p.linen,a*.012,.118,-.004,.015,.51,1.75,.55);
    ear.rotation.z=-a*.13;
    dot(rabbit,p.member.grok.edge,a*.009,.087,-.025,.0028);
  }
  dot(rabbit,p.linen,0,.022,.034,.016);
  for(const x of [-.017,.017])dot(rabbit,p.linen,x,.012,-.024,.012,1,1,1.42);
  g.add(vase,rabbit,lamp(p,"attic_window_lamp",2.125,.34,2.55,false));
}
