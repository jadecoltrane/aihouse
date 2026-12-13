import * as T from "three";
import { box, type Materials } from "./materials";

type Point=readonly [number,number];
export const STUDIO_BOARD={x:-1.93,y:1.44,z:.326,w:1.27,h:.86} as const;

/** Slim enamel board with a compact collection of pinned notes and sketches.
 * All flat ink is grouped by colour into the usual opaque furniture batch. */
export function addSharedStudioBoard(host:T.Group,m:Materials){
  const {x,y,z,w,h}=STUDIO_BOARD;
  const g=new T.Group();g.name="studio_shared_whiteboard";
  g.position.set(x,y,z);g.rotation.y=Math.PI;
  host.add(g);
  const back=box(w,h,.034,m.brassMatte,0,0,.015,false);
  back.name="whiteboard_blush_frame";
  const linenBoard=m.windowTrim.clone();
  linenBoard.color.setHex(0xf8f0e4);
  const enamel=box(w-.048,h-.048,.021,linenBoard,0,0,.031,false);
  enamel.name="whiteboard_enamel_surface";
  const ledge=box(.79,.025,.070,m.brassMatte,0,-h/2+.006,.069,false);
  g.add(back,enamel,ledge);
  const colors={
    pink:m.awningPink.clone(), yellow:m.awningPink.clone(),
    mint:m.awningPink.clone(), lavender:m.awningPink.clone(),
    ink:m.awningPink.clone(), berry:m.awningPink.clone(), blue:m.awningPink.clone(),
    linenBoard,
  };
  colors.pink.color.setHex(0xeac7d1);colors.yellow.color.setHex(0xf3e4c6);
  colors.mint.color.setHex(0xcbd9cd);colors.lavender.color.setHex(0xe0d5df);
  colors.ink.color.setHex(0x847674);colors.berry.color.setHex(0xc8899c);colors.blue.color.setHex(0x88a8a8);
  type Tint=keyof typeof colors;
  const vertices=new Map<Tint,number[]>();
  const zap=(t:Tint,z:number,...poly:Point[])=>{
    let buf=vertices.get(t);if(!buf){buf=[];vertices.set(t,buf);}
    for(let i=1;i+1<poly.length;i++)for(const p of [poly[0]!,poly[i]!,poly[i+1]!])buf.push(p[0],p[1],z);
  };
  const stick=(t:Tint,coords:Point[],r=.007,z=.050)=>{
    for(let i=1;i<coords.length;i++){
      const [ax,ay]=coords[i-1]!,[bx,by]=coords[i]!;
      const len=Math.hypot(bx-ax,by-ay);
      const ox=(by-ay)*r/len,oy=(ax-bx)*r/len;
      zap(t,z,[ax+ox,ay+oy],[bx+ox,by+oy],[bx-ox,by-oy],[ax-ox,ay-oy]);
    }
  };
  const paper=(t:Tint,x:number,y:number,w:number,h:number,a:number)=>{
    const pp=(u:number,v:number):Point=>[x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a)];
    zap(t,.056,pp(-w/2,-h/2),pp(w/2,-h/2),pp(w/2,h/2),pp(-w/2,h/2));
    zap("ink",.060,pp(-.008,h/2-.022),pp(.005,h/2-.022),pp(.011,h/2-.009),pp(-.005,h/2-.009));
    for(const [j,scale] of [1,.68,.83].entries())
      stick("ink",[pp(-w*.31,h*.19-j*.037),pp(w*(-.31+.58*scale),h*.19-j*.037)],.0038,.060);
  };
  paper("pink",-.400,.155,.21,.212,.08);paper("yellow",-.152,.195,.19,.165,-.085);
  paper("mint",-.380,-.144,.217,.175,-.06);paper("lavender",-.122,-.125,.172,.175,.13);
  // A few dry-erase sketch marks rather than text that becomes noise when zoomed out.
  stick("berry",[[.224,.119],[.149,.188],[.140,.217],[.149,.244],[.183,.248],[.224,.220],
    [.263,.248],[.295,.246],[.311,.219],[.301,.184],[.224,.119]],.008);
  stick("blue",[[.438,.217],[.438,.110]],.006);stick("blue",[[.381,.163],[.489,.163]],.006);
  stick("ink",[[.071,.007],[.512,.007]],.0055);
  for(const [y,w] of [[-.082,.196],[-.158,.232],[-.231,.173]] as const){
    stick("blue",[[.088,y],[.118,y-.020],[.149,y+.021]],.006);
    stick("ink",[[.194,y],[.194+w,y]],.005);
  }
  stick("berry",[[.452,-.225],[.465,-.192],[.495,-.186],[.470,-.171],[.465,-.141],[.449,-.169],
    [.415,-.173],[.442,-.193],[.452,-.225]],.005);
  for(const [key,pos] of vertices){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
    geo.computeVertexNormals();
    const mark=new T.Mesh(geo,colors[key]);
    mark.castShadow=false;mark.receiveShadow=true;mark.name="whiteboard_layer_"+key;
    g.add(mark);
  }
  for(const [i,mat] of [colors.blue,colors.berry,m.trim].entries()){
    const marker=box(.111,.018,.026,mat,.03+i*.144,-h/2+.031,.080,false);
    marker.rotation.y=i===1?.14:0;g.add(marker);
  }
  return {materials:Object.values(colors)};
}
