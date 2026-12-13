import * as T from "three";
import {easedSlab} from "./diningDesign";
import {createLinenTexture} from "./interiorTextiles";
import {addAtticPrincessEnds,addBedEnds,makeBedAtlas,quiltUV} from "./individualBedDesign";
import {applyTopFinish,type TopFinish} from "./tabletopFinishes";

export const MEMBER_FINISH = {
  chii:{label:"小叽",hue:0xff93b9,edge:0xcd5084,wood:0xf1d9c5},
  gemini:{label:"Gemini",hue:0x9dd9ef,edge:0x528bb8,wood:0xe0e4df},
  gpt:{label:"GPT",hue:0xffdc8f,edge:0xc68944,wood:0xf2e4cd},
  grok:{label:"Grok",hue:0xdaa3dc,edge:0x9e5b97,wood:0xebc6d8},
} as const;
export type MemberFinish = keyof typeof MEMBER_FINISH;

export function createCollection(materials:T.Material[], textures?:T.Texture[]){
  const mat=(color:number,roughness=.86)=>{const m=new T.MeshStandardMaterial({color,roughness});materials.push(m);return m;};
  const cream=mat(0xfff3e6,.74),oak=mat(0xc89370,.72),ash=mat(0xf3cdb1,.72),linen=mat(0xfff6ef);
  const sage=mat(0x9fdac5),sageDark=mat(0x589e92),brass=mat(0xdfa954,.43),plum=mat(0xa97782),rose=mat(0xffadc8);
  const memberTone=(key:MemberFinish)=>{
    const v=MEMBER_FINISH[key];return {textile:mat(v.hue),edge:mat(v.edge),wood:mat(v.wood)};
  };
  const suiteIvory=mat(0xfff2de,.76);
  const member={chii:memberTone("chii"),gemini:memberTone("gemini"),gpt:memberTone("gpt"),grok:memberTone("grok")};
  const loungeWood=mat(0xc4a796), loungePink=mat(0xe6d0d4,.97), loungeTrim=mat(0xcdafb3,.94);
  const atticWood=mat(0x9e7e84), atticTextile=mat(0xc6a9b3,.97);
  const throwLinen=mat(0xffffff,.98);
  if(textures){
    const weave=createLinenTexture();textures.push(weave);
    for(const m of [loungePink,atticTextile,throwLinen])m.map=weave;
  }
  return {cream,suiteIvory,oak,ash,linen,sage,sageDark,brass,plum,rose,member,loungeWood,loungePink,loungeTrim,atticWood,atticTextile,throwLinen,register:(m:T.Material)=>materials.push(m), registerTexture:(t:T.Texture)=>textures?.push(t)};
}
type Palette=ReturnType<typeof createCollection>;
const give=(name:string,x:number,z:number,rot=0)=>{
  const o=new T.Group();o.name=name;o.position.set(x,0,z);o.rotation.y=rot;return o;
};
const cube=(w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number)=>{
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.receiveShadow=true;return o;
};
const egg=(m:T.Material,x:number,y:number,z:number,r:number,sx=1,sy=1,sz=1)=>{
  const o=new T.Mesh(new T.SphereGeometry(r,r<.02?6:10,r<.02?4:7),m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);return o;
};
const curve=(m:T.Material,points:number[][],r:number)=>{
  const pts=points.map(([x,y,z])=>new T.Vector3(x,y,z));
  const o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),r<.016?6:10,r,r<.016?5:6,false),m);o.receiveShadow=true;return o;
};
function carvedLeg(g:T.Group,p:Palette,x:number,z:number,h:number,tint:T.Material=p.cream){
  const sign=x<0?-1:1, fore=z<0?-1:1;
  g.add(curve(tint,[[x+sign*.010,.015,z],[x,.048,z+fore*.008],[x-sign*.012,h*.56,z],
    [x+sign*.011,h-.014,z],[x,h,z]],.014));
  g.add(egg(p.brass,x+sign*.010,.012,z,.012,1.25,1,1));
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
    g.add(cube(.012,.064,.876,m.textile,side*.319,.181,0));
    g.add(cube(.015,.011,.887,p.brass,side*.319,.213,0));
    for(let i=-3;i<=3;i++){
      const stud=cube(.008,.025,.025,p.brass,side*.326,.178,i*.124);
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

  // Tailored folds stay within the existing foot-throw envelope.
  const throwMat=p.throwLinen.clone();
  throwMat.color.copy(m.edge.color).lerp(p.linen.color,atticIvory?.32:.24);
  p.register(throwMat);
  const width=kind==="gemini"?.493:kind==="gpt"?.552:kind==="grok"?.538:.585;
  const fold=easedSlab(width,kind==="gpt"?.137:.188,.023,kind==="chii"?.037:.017,.003,
    throwMat,kind==="gemini"?.039:0,.383,.296);
  fold.name="collection_bed_throw_"+kind;g.add(fold);
  for(const edge of [-1,1]){
    g.add(cube(width-.064,.003,.009,p.linen,kind==="gemini"?.039:0,.384,.296+edge*(kind==="gpt"?.052:.073)));
  }
  if(kind==="chii"||kind==="grok"){
    const count=kind==="chii"?8:6;
    for(let i=0;i<count;i++){
      const edge=egg(kind==="chii"?p.rose:p.atticTextile,
        -width*.45+i*(width*.90/(count-1)),.367,.387,.018,1.24,.75,1.02);
      edge.name="bed_scalloped_coverlet";g.add(edge);
    }
  }else{
    for(const zz of kind==="gemini"?[.233,.259]:[.337,.344]){
      const seam=easedSlab(width-.035,.006,.0024,.002,.0005,kind==="gpt"?m.wood:p.cream,
        kind==="gemini"?.039:0,.385,zz);
      seam.name="bed_throw_seam";g.add(seam);
    }
  }

  const ends=kind==="gpt"
    ? {frame:p.ash,panel:p.linen,trim:m.edge,contrast:p.brass,ivory:p.cream}
    : kind==="grok"
    ? {frame:p.atticWood,panel:p.atticTextile,trim:m.edge,contrast:p.brass,ivory:p.cream}
    : {frame:creamWood,panel:m.textile,trim:m.edge,contrast:p.brass,ivory:p.suiteIvory};
  if(atticIvory)addAtticPrincessEnds(g,high,atticIvory,m.textile,p.brass);
  else addBedEnds(g,kind,high,ends);
  g.add(easedSlab(.554,.166,.073,.053,.005,p.linen,0,.403,-.366));
  if(kind==="gemini"){
    for(const dx of [-.133,.121]){
      const cushion=easedSlab(.181,.107,.042,.033,.004,dx<0?m.textile:p.cream,dx,.444,-.354);
      cushion.rotation.z=dx<0?-.16:.12;g.add(cushion);
    }
  }else{
    const pillow=easedSlab(kind==="gpt"?.292:.234,.113,.043,.040,.004,
      kind==="gpt"&&!customQuilt?p.linen:m.textile,kind==="chii"?-.04:0,.446,-.353);
    pillow.rotation.z=kind==="gpt"?0:kind==="grok"?-.06:.13;g.add(pillow);
  }
  return g;
}

export function collectionLounge(p:Palette,x:number,z:number,rot:number,kind:MemberFinish| "shared",wide=false,atticCheck=false){
  const g=give("collection_lounge_"+kind,x,z,rot);
  const m=atticCheck?{wood:p.cream,textile:p.loungePink,edge:p.loungeTrim}:
      kind==="shared"?{wood:p.loungeWood,textile:p.loungePink,edge:p.loungeTrim}:
      kind==="grok"?{wood:p.atticWood,textile:p.atticTextile,edge:p.member.grok.edge}:p.member[kind];
  const w=wide?1.26:.59,d=wide?.56:.55;
  for(const ix of [-1,1])for(const iz of [-1,1])carvedLeg(g,p,ix*(w/2-.071),iz*(d/2-.059),.126,m.wood);
  g.add(easedSlab(w,d,.11,.085,.007,m.wood,0,.215,0));
  // A fine champagne under-seat welt, recessed inside the original seat envelope.
  g.add(easedSlab(w-.026,d-.025,.012,.072,.002,p.brass,0,.219,0));
  for(const cx of wide?[-.261,.261]:[0]){
    const seat=easedSlab(wide?.50:.441,d-.137,.085,.071,.007,m.textile,cx,.30,.025);
    seat.name="collection_lounge_seat";g.add(seat);
  }
  const high=wide?.652:kind==="gemini"?.608:.667;
  g.add(flatPanel(fabricBack(w-.12,.185,high,"gpt"),m.wood,-d/2+.010,.077));
  g.add(flatPanel(fabricBack(w-.169,.249,high-.036,kind==="shared"?"chii":kind),m.textile,-d/2+.083,.038));
  for(const side of [-1,1]){
    const armX=side*(w/2-.061);
    g.add(curve(m.wood,[[armX,.24,d/2-.045],[armX,.377,d/2-.057],[armX,.408,.01],[armX,.450,-d/2+.081]],.037));
    g.add(curve(m.edge,[[armX,.396,d/2-.054],[armX,.427,.010],[armX,.465,-d/2+.083]],.008));
    if(wide||side===1)g.add(egg(m.edge,wide?side*.34:.065,wide?.389:.361,-d/2+.133,.082,wide?1.28:1.14,1,.44));
  }
  // Fan-pleated upholstery within the curved timber back.
  for(let i=-2;i<=2;i++){
    const pleat=egg(m.textile,i*w*.14,high-.190,-d/2+.119,.1,w*.43,1.49-.15*Math.abs(i),.27);
    pleat.rotation.z=-i*.105;g.add(pleat);
  }
  for(const dx of wide?[-.367,-.18,0,.18,.367]:[-.125,0,.125])g.add(egg(p.brass,dx,high-.156,-d/2+.146,.009));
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
      g.add(egg(p.brass,xx,w*.030,zz,w*.030));
    }
  }else{
    for(const side of [-1,1])for(const end of [-1,1])carvedLeg(g,p,side*w*(style==="island"?.42:.31),end*d*(style==="island"?.40:.26),top-.041);
    if(style==="island")g.add(easedSlab(w*.82,d*.81,.036,.032,.004,p.ash,0,.178,0));
  }
  return g;
}

/** Inset doors and restrained brass; their profiles stay inside the old footprint. */
export function collectionCabinet(p:Palette,name:string,x:number,z:number,w:number,d:number,h:number,tint:T.Material=p.cream,rot=0,surface?:T.MeshStandardMaterial,finish:TopFinish="limestone"){
  const g=give("collection_cabinet_"+name,x,z,rot), drawers=w>=.60?3:2;
  for(const ix of [-1,1])for(const iz of [-1,1])carvedLeg(g,p,ix*(w/2-.040),iz*(d/2-.033),.078,tint);
  g.add(easedSlab(w-.025,d-.024,h-.098,.031,.004,tint,0,h-.029,0));
  const board=easedSlab(w,d,.029,.035,.004,p.ash,0,h,0);
  board.name="collection_cabinet_top";g.add(board);
  if(surface)applyTopFinish(board,surface,finish);
  for(let i=0;i<drawers;i++){
    const hh=(h-.149)/drawers, yy=.102+hh*(i+.5);
    // Waterfall pulls framed by lacquer reeds at either side.
    for(const side of [-1,1])for(const offset of [.029,.041]){
      g.add(cube(.007,hh-.008,.009,p.brass,side*(w/2-offset),yy,d/2-.008));
    }
    g.add(cube(w-.082,hh-.011,.012,name==="tea"?p.sageDark:p.linen,0,yy,d/2-.011));
    for(const side of [-1,1]){
      g.add(cube(w-.108,.007,.006,p.ash,0,yy+side*(hh/2-.015),d/2-.003));
      g.add(cube(.007,hh-.037,.006,p.ash,side*(w-.115)/2,yy,d/2-.003));
      g.add(egg(p.brass,side*w*.17,yy,d/2-.001,.008));
    }
    g.add(curve(p.brass,[[-w*.17,yy,d/2-.002],[0,yy-.012,d/2+.004],[w*.17,yy,d/2-.002]],.0037));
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
