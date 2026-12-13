import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { ATTIC_BEDROOM } from "./atticBedroomLayout";
import { ROUND_WINDOWS, FLOOR_Y } from "./villaConfig";

type Palette=ReturnType<typeof createCollection>;
export const ATTIC_ACCENTS={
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

export function atticPalette(p:Palette){
  const tone=(color:number,map?:T.Texture)=>{
    const m=new T.MeshStandardMaterial({color,map:map??null,roughness:.96});
    p.register(m);return m;
  };
  const cream=tone(0xfff2df), linen=tone(0xfff6ed), ash=tone(0xe1bda0), rose=tone(0xfc9fbe);
  return {
    ...p,cream,linen,ash,rose,princessIvory:tone(0xfff1df),
    atticWood:cream,atticTextile:rose,
    loungePink:tone(0xffffff,textile(p,"check")),
    loungeTrim:rose,
    member:{
      ...p.member,
      gpt:{wood:cream,edge:tone(0xd3b17b),textile:tone(0xffdb86)},
      grok:{wood:cream,edge:tone(0xa65b9c),textile:tone(0xdfa3df)},
    },
  };
}

export function atticQuilt(p:Palette,warm:boolean){
  const c=(typeof document==="undefined"?undefined:document.createElement("canvas"));
  if(c){
    c.width=c.height=256;
    const ctx=c.getContext("2d")!;
    ctx.fillStyle=warm?"#f7e9bd":"#f6c7eb";ctx.fillRect(0,0,256,256);
    ctx.strokeStyle=warm?"#d89a4c":"#bc78b5";ctx.lineWidth=1.6;
    ctx.strokeRect(14,15,228,226);
    // Sunbursts on the honey silk, four-point stars on the lilac silk.
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const x=56+col*46+(row%2)*8,y=59+row*45;
      const n=warm?12:4;
      ctx.beginPath();
      for(let i=0;i<n*2;i++){
        const a=i*Math.PI/n,r=i%2?(warm?7:4):14;
        const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;
        if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
      }
      ctx.closePath();ctx.fillStyle=warm?"#fffaf0":"#fff3fe";ctx.fill();ctx.stroke();
    }
    // The embroidered border is painted on the existing quilt atlas, not extra geometry.
    ctx.strokeRect(20,21,216,214);
    for(const yy of [29,227])for(let x=30;x<240;x+=14){
      ctx.beginPath();ctx.moveTo(x-4,yy);ctx.quadraticCurveTo(x,yy-5,x+4,yy);ctx.quadraticCurveTo(x,yy+5,x-4,yy);ctx.stroke();
    }
    ctx.strokeStyle=warm?"#fff5d4":"#fff1ff";ctx.lineWidth=1.3;
    for(let y=25;y<240;y+=5){
      ctx.fillStyle=y%3?"rgba(255,255,244,.17)":"rgba(159,115,96,.075)";
      ctx.fillRect(18,y,220,1.5);
    }
    for(const direction of [-1,1]){
      for(let x=19;x<237;x+=14){
        const y=128+direction*91;ctx.beginPath();
        ctx.moveTo(x,y);ctx.quadraticCurveTo(x+7,y+direction*8,x+14,y);ctx.stroke();
      }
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
  const {rug,tea,cushions}=ATTIC_BEDROOM;
  const pile=easedSlab(1.54,2.01,.011,.235,.003,rugMaterial,rug.x,rug.top,rug.z);
  pile.name="attic_single_pile_rug";g.add(pile);
  for(const [i,s] of cushions.entries()){
    const c=placement("attic_floor_cushion_"+i,s.x,rug.top,s.z);
    const m=std(p,s.color);
    dot(c,m,0,.034,0,s.r,1,.034/s.r,1,12,7);
    const seam=new T.Mesh(new T.TorusGeometry(s.r*.964,.004,5,18),p.linen);
    seam.rotation.x=-Math.PI/2;seam.position.y=.035;c.add(seam);
    dot(c,m,0,.068,0,.012,1,.34,1,8,5);
    g.add(c);
  }
  const table=placement("attic_cloud_tea_table",tea.x,rug.top,tea.z);
  // A single smooth outline, broad lobes rather than intersecting circles.
  const cloud=new T.Shape();
  cloud.moveTo(-.202,-.074);
  cloud.bezierCurveTo(-.218,-.126,-.158,-.156,-.096,-.136);
  cloud.bezierCurveTo(-.055,-.158,.028,-.159,.059,-.131);
  cloud.bezierCurveTo(.131,-.150,.192,-.111,.198,-.061);
  cloud.bezierCurveTo(.237,-.021,.209,.045,.179,.057);
  cloud.bezierCurveTo(.163,.128,.107,.153,.040,.125);
  cloud.bezierCurveTo(-.024,.153,-.099,.140,-.119,.105);
  cloud.bezierCurveTo(-.202,.106,-.224,.056,-.197,.025);
  cloud.bezierCurveTo(-.218,.008,-.221,-.040,-.202,-.074);cloud.closePath();
  const top=new T.Mesh(new T.ExtrudeGeometry(cloud,{depth:.027,curveSegments:5,
    bevelEnabled:true,bevelSegments:1,bevelSize:.003,bevelThickness:.003}),p.linen);
  top.rotation.x=-Math.PI/2;top.position.y=tea.height-.030;top.name="attic_cloud_tabletop";
  top.receiveShadow=true;table.add(top);
  for(const [x,z] of [[-.126,.046],[.005,-.081],[.121,.043]] as const){
    const foot=new T.Mesh(new T.LatheGeometry([
      new T.Vector2(.019,0),new T.Vector2(.022,.012),new T.Vector2(.013,.039),
      new T.Vector2(.015,.084),new T.Vector2(.028,.112),new T.Vector2(.026,.131)
    ],8),p.cream);
    foot.position.set(x,0,z);foot.receiveShadow=true;table.add(foot);
  }
  const porcelain=p.linen, teaFill=std(p,0xb47a54), cookie=std(p,0xe0ac74);
  const plate=placement("attic_cloud_cookies",.072,tea.height,-.002);
  cyl(plate,porcelain,.052,.047,.006,.003,16);
  for(const [x,z] of [[-.017,-.012],[.011,.012],[.016,-.014]] as const)dot(plate,cookie,x,.010,z,.012,1,.33,1,8,5);
  const cup=placement("attic_cloud_tea",-.070,tea.height,.034);
  cyl(cup,p.rose,.045,.038,.007,.0035,16);
  cyl(cup,porcelain,.029,.024,.036,.024,12);
  cyl(cup,teaFill,.025,.025,.002,.043,12);
  const handle=new T.Mesh(new T.TorusGeometry(.014,.0032,5,12),porcelain);handle.position.set(.030,.026,0);cup.add(handle);
  const pot=placement("attic_cloud_teapot",-.044,tea.height,-.068);
  dot(pot,p.rose,0,.036,0,.036,1,.9,1,12,8);
  cyl(pot,porcelain,.021,.029,.009,.063,12);
  dot(pot,p.rose,0,.071,0,.008);
  const spout=new T.Mesh(new T.CylinderGeometry(.006,.011,.035,7),p.rose);
  spout.position.set(.039,.046,0);spout.rotation.z=-.94;pot.add(spout);
  table.add(cup,plate,pot);g.add(table);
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

