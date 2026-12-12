import * as T from "three";
import {easedSlab} from "./diningDesign";
import {createLinenTexture} from "./interiorTextiles";

export const MEMBER_FINISH = {
  chii:{label:"小叽",hue:0xd8a0ad,edge:0xae6e86,wood:0xe6cdb5},
  gemini:{label:"Gemini",hue:0xaabdc9,edge:0x7e9aa8,wood:0xd8dedb},
  gpt:{label:"GPT",hue:0xe6d7ba,edge:0xc5aa78,wood:0xf0e4ce},
  grok:{label:"Grok",hue:0xa2707b,edge:0x765360,wood:0xae8182},
} as const;
export type MemberFinish = keyof typeof MEMBER_FINISH;

export function createCollection(materials:T.Material[], textures?:T.Texture[]){
  const mat=(color:number,roughness=.86)=>{const m=new T.MeshStandardMaterial({color,roughness});materials.push(m);return m;};
  const cream=mat(0xefdfc7),oak=mat(0xc09578),ash=mat(0xe2bca0),linen=mat(0xece1d5);
  const sage=mat(0xa5b49d),sageDark=mat(0x7c8f7a),brass=mat(0xc5a375,.57),plum=mat(0xa97782),rose=mat(0xe0b9bd);
  const memberTone=(key:MemberFinish)=>{
    const v=MEMBER_FINISH[key];return {textile:mat(v.hue),edge:mat(v.edge),wood:mat(v.wood)};
  };
  const member={chii:memberTone("chii"),gemini:memberTone("gemini"),gpt:memberTone("gpt"),grok:memberTone("grok")};
  const loungeWood=mat(0xc4a796), loungePink=mat(0xe6d0d4,.97), loungeTrim=mat(0xcdafb3,.94);
  const atticWood=mat(0x9e7e84), atticTextile=mat(0xc6a9b3,.97);
  const throwLinen=mat(0xffffff,.98);
  if(textures){
    const weave=createLinenTexture();textures.push(weave);
    for(const m of [loungePink,atticTextile,throwLinen])m.map=weave;
  }
  return {cream,oak,ash,linen,sage,sageDark,brass,plum,rose,member,loungeWood,loungePink,loungeTrim,atticWood,atticTextile,throwLinen,register:(m:T.Material)=>materials.push(m)};
}
type Palette=ReturnType<typeof createCollection>;
const give=(name:string,x:number,z:number,rot=0)=>{
  const o=new T.Group();o.name=name;o.position.set(x,0,z);o.rotation.y=rot;return o;
};
const cube=(w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number)=>{
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.receiveShadow=true;return o;
};
const egg=(m:T.Material,x:number,y:number,z:number,r:number,sx=1,sy=1,sz=1)=>{
  const o=new T.Mesh(new T.SphereGeometry(r,10,7),m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);return o;
};
const curve=(m:T.Material,points:number[][],r:number)=>{
  const pts=points.map(([x,y,z])=>new T.Vector3(x,y,z));
  const o=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),12,r,7,false),m);o.receiveShadow=true;return o;
};
function carvedLeg(g:T.Group,p:Palette,x:number,z:number,h:number,tint:T.Material=p.cream){
  const sign=x<0?-1:1, fore=z<0?-1:1;
  g.add(curve(tint,[[x+sign*.010,.015,z],[x,.048,z+fore*.008],[x-sign*.012,h*.56,z],
    [x+sign*.011,h-.014,z],[x,h,z]],.014));
  g.add(egg(p.brass,x+sign*.010,.012,z,.012,1.25,1,1));
}
function oval(m:T.Material,w:number,d:number,h:number,x:number,y:number,z:number){
  const r=w/2,o=new T.Mesh(new T.CylinderGeometry(r,r,h,28),m);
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

export function collectionBed(p:Palette,x:number,z:number,rot:number,kind:MemberFinish,low:boolean){
  const g=give("collection_bed_"+kind,x,z,rot),m=p.member[kind], W=.68, L=1.08;
  const high=low ? .610 : .707;
  for(const side of [-1,1])for(const end of [-1,1])carvedLeg(g,p,side*.295,end*.476,.166,m.wood);
  g.add(easedSlab(.64,1.025,.090,.047,.005,m.wood,0,.225,0));
  g.add(easedSlab(.593,.975,.105,.057,.006,p.linen,0,.330,0));
  const quilt=easedSlab(.592,.711,.030,.055,.004,m.textile,0,.360,.087);
  quilt.name="collection_sleep_surface";g.add(quilt);
  // Folded throw uses the existing end-of-bed volume, leaving sleep coordinates unchanged.
  const throwMat=p.throwLinen.clone();
  throwMat.color.copy(m.edge.color).lerp(p.linen.color,.25);
  p.register(throwMat);
  const fold=easedSlab(.585,.198,.023,.026,.003,throwMat,0,.383,.292);
  fold.name="collection_bed_throw_"+kind;g.add(fold);
  for(const zz of kind==="grok"?[.242,.348]:kind==="gemini"?[.229,.250,.351]:[.221,.360]){
    g.add(easedSlab(.54,.009,.003,.003,.0006,kind==="gpt"?m.wood:p.cream,0,.385,zz));
  }
  // Upholstered crest and contrasting piping are shaped separately, not painted blocks.
  g.add(flatPanel(fabricBack(.60,.162,high,kind),m.wood,-.514,.038));
  g.add(flatPanel(fabricBack(.543,.212,high-.038,kind),m.textile,-.475,.018));
  for(const side of [-1,1]){
    g.add(curve(m.edge,[[side*.263,.267,-.455],[side*.264,high-.091,-.455],[side*.204,high-.059,-.455]],.006));
    g.add(egg(p.brass,side*.229,.242,-.452,.010));
  }
  if(kind==="gemini"){
    for(const dx of [-.13,0,.13])g.add(curve(m.edge,[[dx,.363,-.455],[dx,.459,-.455],[dx*.85,high-.055,-.455]],.0045));
  }else if(kind==="grok"){
    for(const side of [-1,1])g.add(curve(p.brass,[[side*.17,.402,-.455],[side*.045,.468,-.455],[-side*.071,high-.092,-.455]],.0045));
  }else if(kind==="chii"){
    for(const side of [-1,1])g.add(curve(p.cream,[[0,high-.088,-.453],[side*.075,high-.067,-.453],[side*.079,high-.102,-.453],[0,high-.088,-.453]],.005));
  }else{
    for(const dx of [-.12,0,.12])g.add(egg(p.brass,dx,high-.110,-.452,.009));
  }
  g.add(easedSlab(W-.126,.166,.073,.053,.005,p.linen,0,.403,-.366));
  const pillow=easedSlab(.234,.113,.047,.040,.004,m.textile,0,.448,-.353);
  pillow.rotation.z=.10;g.add(pillow);
  // Low shaped foot rail preserves a clear end approach.
  g.add(flatPanel(fabricBack(.58,.158,.318,"gpt"),m.wood,L/2-.054,.042));
  return g;
}

export function collectionLounge(p:Palette,x:number,z:number,rot:number,kind:MemberFinish| "shared",wide=false){
  const g=give("collection_lounge_"+kind,x,z,rot);
  const m=kind==="shared"?{wood:p.loungeWood,textile:p.loungePink,edge:p.loungeTrim}:
      kind==="grok"?{wood:p.atticWood,textile:p.atticTextile,edge:p.member.grok.edge}:p.member[kind];
  const w=wide?1.26:.59,d=wide?.56:.55;
  for(const ix of [-1,1])for(const iz of [-1,1])carvedLeg(g,p,ix*(w/2-.071),iz*(d/2-.059),.126,m.wood);
  g.add(easedSlab(w,d,.11,.085,.007,m.wood,0,.215,0));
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
    g.add(egg(m.edge,wide?side*.34:.065,wide?.389:.361,-d/2+.133,.082,wide?1.28:1.14,1,.44));
  }
  for(const dx of wide?[-.367,-.18,0,.18,.367]:[-.125,0,.125])g.add(egg(p.brass,dx,high-.156,-d/2+.125,.009));
  return g;
}

export function collectionTable(p:Palette,name:string,x:number,z:number,w:number,d:number,top:number,style:"oval"|"petal"|"island"|"metal"){
  const g=give("collection_table_"+name,x,z);
  const board=style==="island"?easedSlab(w,d,.050,.066,.006,p.ash,0,top,0):oval(style==="metal"?p.sage:p.ash,w,d,.036,0,top-.018,0);
  board.name="collection_tabletop";g.add(board);
  if(style!=="island")g.add(oval(style==="metal"?p.sageDark:p.cream,w*.966,d*.966,.011,0,top-.0415,0));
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
export function collectionCabinet(p:Palette,name:string,x:number,z:number,w:number,d:number,h:number,tint:T.Material=p.cream,rot=0){
  const g=give("collection_cabinet_"+name,x,z,rot), drawers=w>=.60?3:2;
  for(const ix of [-1,1])for(const iz of [-1,1])carvedLeg(g,p,ix*(w/2-.040),iz*(d/2-.033),.078,tint);
  g.add(easedSlab(w-.025,d-.024,h-.098,.031,.004,tint,0,h-.029,0));
  g.add(easedSlab(w,d,.029,.035,.004,p.ash,0,h,0));
  for(let i=0;i<drawers;i++){
    const hh=(h-.149)/drawers, yy=.102+hh*(i+.5);
    g.add(cube(w-.082,hh-.011,.012,tint,0,yy,d/2-.011));
    for(const side of [-1,1]){
      g.add(cube(w-.108,.004,.004,p.cream,0,yy+side*(hh/2-.013),d/2-.004));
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
