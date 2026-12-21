import * as T from "three";
import { easedSlab } from "./diningDesign";
import { createLinenTexture } from "./interiorTextiles";
import { addBedEnds, addDreamyBedDetails, makeBedAtlas, quiltUV } from "./individualBedDesign";
import { applyTopFinish, type TopFinish } from "./tabletopFinishes";
import { createFurniturePrimitives } from "./furniturePrimitives";

export const MEMBER_FINISH = {
  chii:{label:"小叽",hue:0xf2a7be,edge:0xd86f93,wood:0xfff4ea},
  gemini:{label:"Gemini",hue:0x9fd0e2,edge:0x6ba6c4,wood:0xf6f6f2},
  gpt:{label:"GPT",hue:0xf7d7a3,edge:0xe2a868,wood:0xfff6e8},
  grok:{label:"Grok",hue:0xcab2e0,edge:0x9b7bc0,wood:0xf7f0fa},
} as const;
export type MemberFinish = keyof typeof MEMBER_FINISH;

export function createCollection(materials:T.Material[], textures?:T.Texture[], primitives=createFurniturePrimitives()){
  const mat=(color:number,roughness=.86,metalness=0)=>{const m=new T.MeshStandardMaterial({color,roughness,metalness});materials.push(m);return m;};
  const cream=mat(0xfff9f1,.68),oak=mat(0xdeb894,.68),ash=mat(0xf7e1cc,.68),linen=mat(0xfffcf8,.82);
  const sage=mat(0xa8cfba),sageDark=mat(0x74a691),plum=mat(0xc87f98),rose=mat(0xf2b5c6);
  const brass=new T.MeshStandardMaterial({color:0xe2d5e1,roughness:.36,metalness:.16,emissive:0xf4edf5,emissiveIntensity:.07});
  materials.push(brass);
  const memberTone=(key:MemberFinish)=>{
    const v=MEMBER_FINISH[key];return {textile:mat(v.hue,.88),edge:mat(v.edge,.82),wood:mat(v.wood,.70)};
  };
  const suiteIvory=mat(0xfffaf2,.70);
  const member={chii:memberTone("chii"),gemini:memberTone("gemini"),gpt:memberTone("gpt"),grok:memberTone("grok")};
  const loungeWood=mat(0xf2e6d8,.72), loungePink=mat(0xf5c8d5,.92), loungeTrim=mat(0xd98fa6,.88);
  const atticWood=mat(0xf7efe6,.72), atticTextile=mat(0xdecce8,.92);
  // Crisp solid velvet-knit throw base (no muddy brown plaid weave map!)
  const throwLinen=mat(0xffffff,.90);
  if(textures){
    const weave=createLinenTexture();textures.push(weave);
    for(const m of [loungePink,atticTextile])m.map=weave;
  }
  return {primitives,cream,suiteIvory,oak,ash,linen,sage,sageDark,brass,plum,rose,member,loungeWood,loungePink,loungeTrim,atticWood,atticTextile,throwLinen,register:(m:T.Material)=>materials.push(m), registerTexture:(t:T.Texture)=>textures?.push(t)};
}
type Palette=ReturnType<typeof createCollection>;
const give=(name:string,x:number,z:number,rot=0)=>{
  const o=new T.Group();o.name=name;o.position.set(x,0,z);o.rotation.y=rot;return o;
};
const cube=(p:Palette,w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number)=>
  p.primitives.box(w,h,d,m,x,y,z,false);
const egg=(p:Palette,m:T.Material,x:number,y:number,z:number,r:number,sx=1,sy=1,sz=1)=>{
  const o=new T.Mesh(p.primitives.sphere(r,r<.02?6:10,r<.02?4:7),m);
  o.position.set(x,y,z);o.scale.set(sx,sy,sz);return o;
};
const curve=(m:T.Material,points:number[][],r:number)=>{
  const pts=points.map(([x,y,z])=>new T.Vector3(x,y,z));
  const o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),r<.016?6:10,r,r<.016?5:6,false),m);o.receiveShadow=true;return o;
};
function carvedLeg(g:T.Group,p:Palette,x:number,z:number,h:number,tint:T.Material=p.cream){
  const sign=x<0?-1:1, fore=z<0?-1:1;
  g.add(curve(tint,[[x+sign*.010,.015,z],[x,.048,z+fore*.008],[x-sign*.012,h*.56,z],
    [x+sign*.011,h-.014,z],[x,h,z]],.014));
  g.add(egg(p,p.brass,x+sign*.010,.012,z,.012,1.25,1,1));
}
function oval(m:T.Material,w:number,d:number,h:number,x:number,y:number,z:number){
  const r=w/2,o=new T.Mesh(new T.CylinderGeometry(r,r,h,24),m);
  o.scale.z=d/w;o.position.set(x,y,z);o.receiveShadow=true;return o;
}
function flatPanel(shape:T.Shape, material:T.Material, z:number, depth:number) {
  const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:10}),material);
  mesh.position.z=z;mesh.receiveShadow=true;return mesh;
}
function fabricBack(w:number,y0:number,y1:number,kind:MemberFinish){
  const x=w/2,s=new T.Shape();s.moveTo(-x,y0);s.lineTo(x,y0);s.lineTo(x,y1-.060);
  switch(kind){
    case "chii":
      s.quadraticCurveTo(x*.60,y1+.007,0,y1-.020);s.quadraticCurveTo(-x*.60,y1+.007,-x,y1-.060);break;
    case "gemini":
      s.bezierCurveTo(x*.64,y1-.021,x*.31,y1,0,y1);s.bezierCurveTo(-x*.31,y1,-x*.64,y1-.021,-x,y1-.060);break;
    case "gpt":
      s.bezierCurveTo(x*.92,y1-.018,x*.43,y1,0,y1);s.bezierCurveTo(-x*.43,y1,-x*.92,y1-.018,-x,y1-.060);break;
    case "grok":
      s.lineTo(x*.82,y1-.020);s.quadraticCurveTo(0,y1+.010,-x*.82,y1-.020);s.lineTo(-x,y1-.060);break;
  }
  s.lineTo(-x,y0);s.closePath();return s;
}

const quiltAtlases=new WeakMap<Palette,T.MeshStandardMaterial>();
export function collectionBed(p:Palette,x:number,z:number,rot:number,kind:MemberFinish,low:boolean,customQuilt?:T.MeshStandardMaterial,atticIvory?:T.Material){
  const g=give("collection_bed_"+kind,x,z,rot), m=p.member[kind];
  const high=low ? .610 : .707;
  const creamWood=kind==="chii"||kind==="gemini"?p.suiteIvory:m.wood;
  const bedFrame=atticIvory ?? creamWood;
  // All four beds retain the established load-bearing footprint, mattress, and sleep origin.
  for(const side of [-1,1])for(const end of [-1,1])carvedLeg(g,p,side*.295,end*.476,.166,bedFrame);
  g.add(easedSlab(.64,1.025,.090,.047,.005,bedFrame,0,.225,0));
  // Gold reveal and matching inset side rails under the upholstered mattress.
  for(const side of [-1,1]){
    g.add(cube(p,.012,.064,.876,m.textile,side*.319,.181,0));
    g.add(cube(p,.015,.011,.887,p.brass,side*.319,.213,0));
    for(let i=-3;i<=3;i++){
      const stud=cube(p,.008,.025,.025,p.brass,side*.326,.178,i*.124);
      stud.rotation.x=Math.PI/4;g.add(stud);
    }
  }
  g.add(easedSlab(.593,.975,.105,.057,.006,p.linen,0,.330,0));

  let fabric=customQuilt ?? quiltAtlases.get(p);
  if(!fabric){
    const map=makeBedAtlas();
    fabric=new T.MeshStandardMaterial({map,roughness:.97});
    p.register(fabric);p.registerTexture(map);quiltAtlases.set(p,fabric);
  }
  const quilt=easedSlab(.592,.711,.030,.055,.004,fabric,0,.360,.087);
  if(customQuilt){
    const uv=quilt.geometry.getAttribute("uv"),pos=quilt.geometry.getAttribute("position");
    for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)/.592+.5,pos.getY(i)/.711+.5);
  }else quiltUV(quilt.geometry,kind,.592,.711);
  quilt.name="collection_sleep_surface";g.add(quilt);

  // Color-coordinated pastel velvet-knit bed throws with crisp pearl lace & gold trim.
  const throwPalette: Record<MemberFinish, number> = {
    chii: 0xe684a6,   // 莓果玫瑰粉
    gemini: 0x7cbcd8, // 法式晴空矢车菊蓝
    gpt: 0xf4be82,    // 暖杏蜜桃金
    grok: 0xb796dc,   // 梦幻法式丁香紫
  };
  const throwMat=new T.MeshStandardMaterial({color:throwPalette[kind],roughness:.84});
  p.register(throwMat);
  const width=kind==="gemini"?.525:kind==="gpt"?.548:kind==="grok"?.542:.582;
  const fold=easedSlab(width,kind==="gpt"?.148:.178,.022,.028,.004,throwMat,0,.382,.298);
  fold.name="collection_bed_throw_"+kind;g.add(fold);
  // 珍珠白缎面滚边＋细香槟金压线
  for(const edge of [-1,1]){
    g.add(cube(p,width-.052,.004,.012,p.linen,0,.384,.298+edge*(kind==="gpt"?.056:.068)));
    g.add(cube(p,width-.078,.003,.005,p.brass,0,.3855,.298+edge*(kind==="gpt"?.042:.052)));
  }
  // 浪漫珍珠流苏小圆球花边
  const count=7;
  for(let i=0;i<count;i++){
    const tassel=egg(p,p.linen,-width*.44+i*(width*.88/(count-1)),.369,.387,.014,1.1,.85,1.0);
    tassel.name="bed_scalloped_coverlet";g.add(tassel);
  }

  const ends = {
    frame: bedFrame,
    panel: m.textile,
    trim: m.edge,
    contrast: p.brass,
    ivory: bedFrame,
  };
  addBedEnds(g, kind, high, ends);
  addDreamyBedDetails(g, kind, {
    linen: p.linen,
    ivory: bedFrame,
    accent: m.textile,
    brass: p.brass,
    register: p.register,
  });

  // Layered romantic ruffled French pillows (wide ruffled cream pillow + pastel accent pillow)
  g.add(easedSlab(.556,.170,.074,.054,.005,p.linen,0,.403,-.366));
  // The flange is a low fabric lip, not a second pillow face almost
  // coplanar with the main pillow top (.403). Keep the bottom at .330.
  g.add(easedSlab(.586,.192,.024,.062,.004,p.linen,0,.354,-.368));
  if(kind==="gemini"){
    for(const dx of [-.128,.115]){
      const cushion=easedSlab(.196,.116,.045,.036,.004,dx<0?m.textile:p.cream,dx,.446,-.350);
      cushion.rotation.z=dx<0?-.14:.10;g.add(cushion);
    }
  }else if(kind==="chii"){
    const leftP=easedSlab(.225,.118,.046,.040,.004,p.linen,-.115,.446,-.352);
    leftP.rotation.z=.10;g.add(leftP);
  }else if(kind==="gpt"){
    const rightP=easedSlab(.235,.118,.046,.040,.004,m.textile,.105,.446,-.352);
    rightP.rotation.z=-.08;g.add(rightP);
  }else{
    const rightP=easedSlab(.225,.118,.046,.040,.004,m.textile,.105,.446,-.352);
    rightP.rotation.z=-.10;g.add(rightP);
  }
  return g;
}

export function collectionLounge(p:Palette,x:number,z:number,rot:number,kind:MemberFinish| "shared",wide=false,atticCheck=false){
  const g=give("collection_lounge_"+kind,x,z,rot);
  const m=atticCheck?{wood:p.cream,textile:p.loungePink,edge:p.loungeTrim}:
      kind==="shared"?{wood:p.loungeWood,textile:p.loungePink,edge:p.loungeTrim}:
      kind==="grok"?{wood:p.atticWood,textile:p.atticTextile,edge:p.member.grok.edge}:p.member[kind];
  const w=wide?1.26:.56,d=wide?.56:.53;
  for(const ix of [-1,1])for(const iz of [-1,1])carvedLeg(g,p,ix*(w/2-.068),iz*(d/2-.056),.145,m.wood);
  g.add(easedSlab(w,d,.084,.090,.008,m.wood,0,.216,0));
  // Subtle Pearl Rose-Silver under-seat welt accent.
  g.add(easedSlab(w-.024,d-.024,.010,.076,.002,p.brass,0,.220,0));
  for(const cx of wide?[-.261,.261]:[0]){
    const seat=easedSlab(wide?.50:.432,d-.125,.082,.082,.010,m.textile,cx,.30,.025);
    seat.name="collection_lounge_seat";g.add(seat);
  }
  const high=wide?.652:kind==="gemini"?.628:.648;
  g.add(flatPanel(fabricBack(w-.11,.195,high,"gpt"),m.wood,-d/2+.014,.054));
  g.add(flatPanel(fabricBack(w-.155,.248,high-.032,kind==="shared"?"chii":kind),m.textile,-d/2+.064,.034));
  for(const side of [-1,1]){
    const armX=side*(w/2-.054);
    g.add(curve(m.wood,[[armX,.235,d/2-.052],[armX,.368,d/2-.062],[armX,.396,.01],[armX,.435,-d/2+.074]],.026));
    g.add(curve(p.brass,[[armX,.386,d/2-.058],[armX,.414,.010],[armX,.450,-d/2+.076]],.006));
    if(wide||side===1)g.add(egg(p,p.linen,wide?side*.34:.058,wide?.386:.356,-d/2+.126,.074,wide?1.24:1.08,.96,.42));
  }
  // Soft shell-pleated upholstery within the arched ivory frame.
  for(let i=-2;i<=2;i++){
    const pleat=egg(p,m.textile,i*w*.135,high-.182,-d/2+.098,.094,w*.40,1.42-.14*Math.abs(i),.22);
    pleat.rotation.z=-i*.098;g.add(pleat);
  }
  for(const dx of wide?[-.367,-.18,0,.18,.367]:[-.115,0,.115])g.add(egg(p,p.brass,dx,high-.152,-d/2+.122,.008));
  return g;
}

export function collectionTable(p:Palette,name:string,x:number,z:number,w:number,d:number,top:number,style:"oval"|"petal"|"island"|"metal",surface?:T.MeshStandardMaterial){
  const g=give("collection_table_"+name,x,z);
  const board=style==="island"?easedSlab(w,d,.050,.066,.006,p.ash,0,top,0):oval(style==="metal"?p.sage:name==="terrace_reading"?p.suiteIvory:p.ash,w,d,.036,0,top-.018,0);
  board.name="collection_tabletop";g.add(board);
  const finish:TopFinish|undefined=style==="island"?"honed-cream":name==="living_coffee"?"limestone":name==="sunroom"?"opal":
    name==="tea"||name==="study"?"porcelain":undefined;
  if(surface&&finish)applyTopFinish(board,surface,finish);
  if(style!=="island")g.add(oval(style==="metal"?p.sageDark:name==="terrace_reading"||name==="tea"?p.brass:p.cream,w*.966,d*.966,.011,0,top-.0415,0));
  if(style==="petal"||style==="metal"){
    const wood=style==="metal"?p.sageDark:p.cream;
    g.add(curve(wood,[[0,.027,0],[0,top*.27,0],[0,top*.66,0],[0,top-.046,0]],w*.052));
    for(let i=0;i<3;i++){
      const ang=i*2*Math.PI/3;
      const xx=Math.sin(ang)*w*.258,zz=Math.cos(ang)*d*.258;
      g.add(curve(wood,[[0,.102,0],[xx*.51,.070,zz*.51],[xx,.018,zz]],w*.030));
      g.add(egg(p,p.brass,xx,w*.030,zz,w*.030));
    }
  }else{
    for(const side of [-1,1])for(const end of [-1,1])carvedLeg(g,p,side*w*(style==="island"?.42:.31),end*d*(style==="island"?.40:.26),top-.041);
    if(style==="island")g.add(easedSlab(w*.82,d*.81,.036,.032,.004,p.ash,0,.178,0));
  }
  return g;
}

/** Bow-front commodes. The stone cap is the outer limit for all hardware. */
export function collectionCabinet(p:Palette,name:string,x:number,z:number,w:number,d:number,h:number,tint:T.Material=p.cream,rot=0,surface?:T.MeshStandardMaterial,finish:TopFinish="limestone"){
  const g=give("collection_cabinet_"+name,x,z,rot);
  const small=w<.6,tea=name==="tea";
  const lacquer=tea?p.sage:name==="nightstand_b1"?p.member.gpt.textile:
    name==="nightstand_b2"?p.member.grok.textile:p.rose;
  const front=d/2, bow=small?.025:.042;
  const half=w/2-.046;
  for(const side of [-1,1]){
    for(const end of [-1,1])carvedLeg(g,p,side*(half+.004),end*(front-.057),.092,tint);
  }
  const cap=easedSlab(w,d,.029,.057,.004,p.ash,0,h,0);
  cap.name="collection_cabinet_top";g.add(cap);
  if(surface)applyTopFinish(cap,surface,finish);
  g.add(easedSlab(w-.026,d-.028,.012,.05,.002,p.brass,0,h-.029,0));
  g.add(easedSlab(w-.034,d-bow-.046,h-.116,.038,.004,tint,0,h-.039,-bow/2-.01));

  // A bowed drawer skin in plan, with a shallow ogee at either end.
  const edge=front-bow-.032;
  const face=new T.Shape();
  face.moveTo(-half,-edge+.019);face.lineTo(-half,-edge);
  face.bezierCurveTo(-half*.60,-edge+.012,-half*.57,-edge-bow,0,-edge-bow);
  face.bezierCurveTo(half*.57,-edge-bow,half*.60,-edge+.012,half,-edge);
  face.lineTo(half,-edge+.019);face.closePath();
  const rows=small?2:3,step=(h-.137)/rows;
  for(let i=0;i<rows;i++){
    const base=.086+step*i;
    const drawer=new T.Mesh(new T.ExtrudeGeometry(face,{depth:step-.007,curveSegments:6,bevelEnabled:false}),lacquer);
    drawer.name="manor_bowed_drawer";drawer.rotation.x=-Math.PI/2;
    drawer.position.y=base;drawer.receiveShadow=true;g.add(drawer);
    for(const x of small?[0]:[-half*.45,half*.45]){
      const y=base+step*.60,z=front-(small?.034:.048);
      g.add(egg(p,p.brass,x,y,z,.015,1.35,1,.65));
      const ring=new T.Mesh(p.primitives.torus(small?.019:.025,.004,4,12),p.brass);
      ring.position.set(x,y-(small?.018:.024),z+.011);g.add(ring);
    }
  }
  for(const side of [-1,1]){
    const x=side*(half+.013);
    const pillar=p.primitives.cyl(.016,.011,h-.126,tint,0,0,0,8);
    pillar.castShadow=pillar.receiveShadow=false;
    pillar.position.set(x,(h+.041)/2,edge-.008);g.add(pillar);
    for(const y of [.094,h-.063])g.add(egg(p,p.brass,x,y,edge-.008,.018,1,.58,1));
  }
  return g;
}
export function collectionOutdoorChair(p:Palette,name:string,x:number,z:number,rot:number,tint:MemberFinish){
  const g=give("collection_outdoor_"+name,x,z,rot),m=p.member[tint],sh=.30;
  for(const a of [-1,1])for(const b of [-1,1])carvedLeg(g,p,a*.122,b*.120,.246,p.sageDark);
  g.add(easedSlab(.318,.307,.03,.031,.003,p.sage,0,.272,0));
  const seat=easedSlab(.293,.269,.028,.036,.004,m.textile,0,sh,0);seat.name="collection_outdoor_seat";g.add(seat);
  for(const side of [-1,1])g.add(curve(p.sageDark,[[side*.133,.251,-.132],[side*.128,.389,-.141],[side*.105,.447,-.149]],.009));
  g.add(curve(p.sageDark,[[-.105,.445,-.149],[-.06,.464,-.149],[0,.486,-.149],[.06,.464,-.149],[.105,.445,-.149]],.009));
  for(const side of [-1,1])g.add(curve(p.sageDark,[[side*.126,.365,-.141],[side*.052,.365,-.142],[0,.474,-.149]],.005));
  return g;
}
