import * as T from "three";

type Palette={
  cream:T.Material; linen:T.Material; ash:T.Material; oak:T.Material; rose:T.Material;
  brass:T.Material; sage:T.Material; sageDark:T.Material; plum:T.Material;
};
export const PIANO_NOOK = {
  // East study bay, set clear of the window sill; +local Z faces the existing bench.
  x:3.17,z:-1.58,benchX:2.67,angle:-Math.PI/2,
  bodyBounds:{x0:2.965,x1:3.39,z0:-2.08,z1:-1.08},
  benchBounds:{x0:2.52,x1:2.82,z0:-1.81,z1:-1.35},
} as const;

// Small props use a single bevel ring rather than the larger furniture tessellation.
function easedSlab(w:number,d:number,h:number,r:number,bevel:number,mat:T.Material,x:number,top:number,z:number){
  const sx=w*.5-bevel, sy=d*.5-bevel;
  const c=Math.min(r,sx*.48,sy*.48), s=new T.Shape();
  s.moveTo(-sx+c,-sy);s.lineTo(sx-c,-sy);s.quadraticCurveTo(sx,-sy,sx,-sy+c);
  s.lineTo(sx,sy-c);s.quadraticCurveTo(sx,sy,sx-c,sy);
  s.lineTo(-sx+c,sy);s.quadraticCurveTo(-sx,sy,-sx,sy-c);
  s.lineTo(-sx,-sy+c);s.quadraticCurveTo(-sx,-sy,-sx+c,-sy);s.closePath();
  const geo=new T.ExtrudeGeometry(s,{depth:h-2*bevel,bevelEnabled:true,
    bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:3});
  const mesh=new T.Mesh(geo,mat);mesh.rotation.x=-Math.PI/2;mesh.position.set(x,top-h+bevel,z);
  mesh.receiveShadow=true;return mesh;
}
const block=(material:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,name="")=>{
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);mesh.name=name;mesh.receiveShadow=true;return mesh;
};
const detail=(mat:T.Material,points:[number,number,number][],r:number,seg=10)=>{
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const mesh=new T.Mesh(new T.TubeGeometry(curve,seg,r,5,false),mat);
  mesh.receiveShadow=true;return mesh;
};
const pearl=(mat:T.Material,x:number,y:number,z:number,r:number)=>{
  const mesh=new T.Mesh(new T.SphereGeometry(r,7,5),mat);
  mesh.position.set(x,y,z);mesh.receiveShadow=true;return mesh;
};

function foot(x:number,z:number,mat:T.Material,top:number){
  const foot=detail(mat,[[x,.007,z],[x*.965,.044,z],[x*.926,top*.63,z],[x,top,z]],.010,6);
  return foot;
}
function carvedPanel(width:number,bottom:number,top:number,z:number,m:T.Material){
  const w=width/2;
  const s=new T.Shape();
  s.moveTo(-w,bottom+.011);s.quadraticCurveTo(-w,bottom,-w+.013,bottom);
  s.lineTo(w-.013,bottom);s.quadraticCurveTo(w,bottom,w,bottom+.011);
  s.lineTo(w,top-.040);
  s.bezierCurveTo(w*.80,top-.045,w*.37,top,0,top);s.bezierCurveTo(-w*.37,top,-w*.80,top-.045,-w,top-.040);
  s.closePath();
  const part=new T.Mesh(new T.ExtrudeGeometry(s,{depth:.008,bevelEnabled:false,curveSegments:5}),m);
  part.position.z=z;part.receiveShadow=true;return part;
}
function musicLeaves(mat:Palette,dark:T.Material){
  const g=new T.Group();g.name="piano_score";
  g.position.set(.006,.494,.121);g.rotation.x=-.15;g.rotation.z=-.040;
  g.add(block(mat.rose,.23,.131,.012,0,.065,0));
  for(const side of [-1,1]){
    g.add(block(mat.linen,.108,.121,.006,side*.054,.066,.008));
    for(let i=0;i<5;i++){
      g.add(block(mat.oak,.079,.0011,.0019,side*.054,.038+i*.012,.012));
    }
    for(const [j,v] of [-.009,.009,.020,-.014].entries()){
      const x=side*.054-.029+j*.017,y=.062+v;
      const head=pearl(dark,x,y,.013,.0027);head.scale.set(1.35,.80,.50);g.add(head);
      g.add(block(dark,.0014,.012,.0018,x+.0023,y+.005,.014));
    }
  }
  return g;
}

export function buildPianoNook(m:Palette, keysDark:T.Material){
  const {x,z,angle,benchX}=PIANO_NOOK;
  const piano=new T.Group();piano.name="interior_french_upright";
  piano.rotation.y=angle;piano.position.set(x,0,z);
  // Rounded cabinet, classic legs, two inset French raised panels and a piano crown.
  for(const sx of [-1,1])for(const sz of [-1,1])piano.add(block(m.ash,.054,.022,.048,sx*.410,.011,sz*.090));
  piano.add(easedSlab(.972,.294,.061,.038,.004,m.cream,0,.079,-.047));
  piano.add(easedSlab(.924,.249,.330,.033,.004,m.cream,0,.345,-.065));
  piano.add(easedSlab(.938,.255,.340,.033,.004,m.cream,0,.718,-.063));
  piano.add(easedSlab(.982,.318,.035,.042,.004,m.cream,0,.756,-.055));
  piano.add(easedSlab(.915,.278,.010,.034,.002,m.ash,0,.719,-.059));
  piano.add(carvedPanel(.737,.112,.278,.064,m.ash));
  const lowerPanel=carvedPanel(.692,.122,.261,.073,m.linen);
  lowerPanel.name="piano_lower_inlay";piano.add(lowerPanel);
  piano.add(carvedPanel(.760,.470,.687,.066,m.ash));
  const upperPanel=carvedPanel(.719,.483,.672,.075,m.cream);
  upperPanel.name="piano_upper_inlay";piano.add(upperPanel);
  // Front side cheeks and curved ivory supports leave the dark key bed unambiguous.
  for(const s of [-1,1]){
    const xx=s*.449;
    piano.add(easedSlab(.064,.159,.064,.021,.003,m.cream,xx,.445,.102));
    piano.add(detail(m.cream,[[xx,.048,.101],[xx*.97,.134,.124],[xx*.96,.233,.108],[xx,.395,.127]],.021,12));
    piano.add(detail(m.ash,[[xx,.488,.055],[xx*.99,.566,.055],[xx,.687,.051]],.009,8));
    const handle=pearl(m.brass,s*.394,.566,.075,.013);handle.scale.set(.72,1.32,.64);piano.add(handle);
  }
  const keyShelf=easedSlab(.876,.193,.033,.018,.002,m.cream,0,.402,.101);
  keyShelf.name="piano_key_shelf";piano.add(keyShelf);
  piano.add(block(keysDark,.821,.006,.142,0,.405,.099,"piano_dark_keybed"));
  const nWhite=37, span=.808,step=span/nWhite;
  for(let i=0;i<nWhite;i++){
    const xx=-span/2+(i+.5)*step;
    piano.add(block(m.linen,step-.0015,.009,.129,xx,.412,.103,"piano_ivory_key"));
    if(i===nWhite-1||i%7===2||i%7===6)continue; // two and three raised notes per octave
    piano.add(block(keysDark,step*.54,.013,.084,xx+step*.5,.424,.076,"piano_dark_key"));
  }
  piano.add(easedSlab(.848,.027,.014,.010,.002,m.ash,0,.427,.028)); // fallboard rail behind the notes
  piano.add(easedSlab(.271,.072,.015,.010,.002,m.ash,0,.494,.106)); // score ledge
  piano.add(musicLeaves(m,keysDark));
  for(const dx of [-.054,0,.054]){
    piano.add(detail(m.brass,[[dx,.042,.076],[dx,.040,.107],[dx,.028,.145]],.009,6));
    const pedal=pearl(m.brass,dx,.029,.147,.013);pedal.scale.set(1,.41,1.42);piano.add(pedal);
  }
  const bench=new T.Group();bench.name="interior_piano_bench";
  bench.rotation.y=angle;bench.position.set(benchX,0,z);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    bench.add(foot(sx*.159,sz*.094,m.cream,.194));
    // Ground contact is a slim solid foot, rather than depending on a tube's endcap.
    bench.add(block(m.cream,.023,.018,.023,sx*.159,.009,sz*.094));
  }
  bench.add(easedSlab(.451,.287,.040,.042,.004,m.cream,0,.225,0));
  bench.add(easedSlab(.398,.247,.046,.045,.005,m.rose,0,.271,0));
  bench.add(easedSlab(.379,.228,.007,.04,.002,m.linen,0,.275,0));
  return {piano,bench};
}

function placement(name:string,x:number,y:number,z:number){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);return g;
}

/** A porcelain key dish stays on the already occupied console, not in the entry lane. */
export function addEntryKeyDish(parent:T.Group,m:Palette,x=1.691,y=.594,z=2.648){
  const g=placement("interior_entry_key_dish",x,y,z);
  const body=new T.Mesh(new T.LatheGeometry([
    new T.Vector2(.018,0),new T.Vector2(.041,.005),new T.Vector2(.055,.020),
    new T.Vector2(.051,.022),new T.Vector2(.037,.011),new T.Vector2(0,.010),
  ],12),m.sage);
  body.scale.z=.78;body.receiveShadow=true;g.add(body);
  const keyring=new T.Mesh(new T.TorusGeometry(.012,.0027,5,12),m.brass);
  keyring.rotation.x=Math.PI/2;keyring.position.set(-.009,.015,0);g.add(keyring);
  g.add(block(m.brass,.032,.003,.006,.012,.014,0));
  g.add(block(m.brass,.006,.003,.010,.025,.014,.002));
  parent.add(g);
}

export function addLandingLetters(parent:T.Group,m:Palette){
  const g=placement("interior_landing_letters",.357,.596,2.644);g.rotation.y=-.15;
  g.add(easedSlab(.167,.096,.011,.010,.002,m.ash,0,.011,0));
  const linen=block(m.linen,.136,.005,.070,0,.0135,.002);linen.rotation.y=.16;g.add(linen);
  const dusty=block(m.rose,.119,.006,.058,-.002,.019,-.006);dusty.rotation.y=-.14;g.add(dusty);
  g.add(detail(m.plum,[[-.033,.022,.020],[0,.023,.001],[.040,.022,.020]],.0016,4));
  g.add(pearl(m.plum,0,.024,.002,.0045));
  parent.add(g);
}

export function addAtticReadingProps(parent:T.Group,m:Palette){
  const g=placement("interior_attic_reading_props",3.287,.600,-1.63);g.rotation.y=-Math.PI/2;
  for(const [i,mat] of [m.sage,m.rose,m.plum].entries()){
    const w=.133-.012*i,d=.091-.005*i,y=.012+i*.021;
    const b=new T.Group();b.position.set(-.069+i*.013,y,.009);b.rotation.y=.11-i*.15;
    b.add(block(mat,w,.018,d,0,0,0));
    b.add(block(m.linen,w-.014,.009,.002,0,.001,d/2+.001));
    g.add(b);
  }
  const jar=new T.Mesh(new T.LatheGeometry([
    new T.Vector2(.027,.001),new T.Vector2(.029,.024),new T.Vector2(.020,.050),
    new T.Vector2(.016,.061),new T.Vector2(.019,.069),new T.Vector2(.013,.069),
    new T.Vector2(.012,.052),
  ],11),m.cream);
  jar.position.set(.061,0,-.027);jar.receiveShadow=true;g.add(jar);
  parent.add(g);
}

/** A few deliberately grouped books behind a French arched display, not a wall of spines. */
export function quietBookcase(m:Palette,name:string,x:number,z:number,rotation:number,high:boolean){
  const g=placement(name,x,0,z);g.rotation.y=rotation;
  const width=high?.68:.99,depth=high?.266:.273,height=high?1.235:.472;
  const body=high?
    block(m.cream,width-.044,.292,depth-.040,0,.197,-.006,"quiet_closed_body"):
    block(m.cream,.565,.385,depth-.040,.184,.255,-.006,"quiet_closed_body");
  g.add(body,easedSlab(width,depth,.053,.026,.003,m.cream,0,.053,0));
  const closed=high?width-.083:width*.57;
  const n=high?2:1;
  for(let j=0;j<n;j++){
    const doorW=closed/n-.011, center=high?(j-.5)*(doorW+.011):.178;
    g.add(block(m.cream,doorW,.251,.021,center,.195,.105));
    g.add(block(m.ash,doorW-.039,.211,.012,center,.194,.120));
    g.add(block(m.linen,doorW-.052,.193,.009,center,.193,.130));
    const pull=pearl(m.brass,center+(high?(j===0?.066:-.066):-.159),.211,.141,.008);
    g.add(pull);
  }
  if(high){
    for(const side of [-1,1]){
      g.add(block(m.cream,.037,.849,depth-.021,side*.304,.772,-.006));
    }
    g.add(block(m.linen,.584,.848,.018,0,.772,-.113));
    g.add(easedSlab(width,depth,.039,.020,.002,m.ash,0,height,0));
    for(const y of [.366,.677])g.add(easedSlab(.603,.244,.025,.013,.002,m.cream,0,y,-.001));
    // Accent moulding traces the curved front opening, without blocking daylight.
    g.add(detail(m.ash,[
      [-.284,.894,.121],[-.263,1.014,.121],[-.143,1.117,.121],[0,1.150,.121],
      [.143,1.117,.121],[.263,1.014,.121],[.284,.894,.121],
    ],.010,14));
    displayBooks(g,m,-.125,.367,.047,5);
    displayBooks(g,m,.106,.678,.052,3);
    const vase=new T.Mesh(new T.LatheGeometry([
      new T.Vector2(.037,0),new T.Vector2(.041,.031),new T.Vector2(.028,.077),
      new T.Vector2(.013,.120),new T.Vector2(.020,.135),new T.Vector2(.013,.135),
    ],12),m.sage);
    vase.position.set(-.142,.677,-.020);vase.receiveShadow=true;g.add(vase);
  }else{
    // One visible cubby, one enclosed cabinet, and a clean finish below the sill.
    for(const side of [-1,1]){
      g.add(block(m.cream,.037,height-.064,depth-.025,side*.463,.238,-.007));
    }
    g.add(block(m.cream,.028,.376,depth-.033,-.092,.239,-.005));
    g.add(block(m.linen,.35,.365,.016,-.275,.235,-.106));
    g.add(easedSlab(width,depth,.032,.022,.002,m.ash,0,height,0));
    displayBooks(g,m,-.388,.053,.049,3);
  }
  return g;
}
function displayBooks(g:T.Group,m:Palette,x:number,y:number,z:number,count:number){
  const t=[m.sage,m.rose,m.ash,m.plum,m.linen];
  for(let i=0;i<count;i++){
    const h=.141+(i*13%19)*.0018;
    const w=.031+i%2*.009;
    const book=block(t[i]!,w,h,.114,x+i*.040,y+h*.5,z,"quiet_display_book");
    g.add(book);
    // Tiny half-width spine label cast in the same opaque batch.
    g.add(block(m.linen,w*.53,.012,.003,x+i*.040,y+h*.72,z+.058));
  }
}

/** Low solid shade, not an emissive bulb and never a light source. */
export function cozyBedsideLamp(m:Palette,name:string,x:number,y:number,z:number,berry:boolean){
  const g=placement(name,x,y,z);
  const base=new T.Mesh(new T.LatheGeometry([
    new T.Vector2(.027,0),new T.Vector2(.048,0),new T.Vector2(.050,.013),
    new T.Vector2(.037,.024),new T.Vector2(.030,.053),new T.Vector2(.014,.071),
    new T.Vector2(.014,.081),
  ],11),berry?m.rose:m.sage);
  base.receiveShadow=true;g.add(base);
  const shade=new T.Mesh(new T.CylinderGeometry(.034,.063,.082,12),m.linen);
  shade.name="cozy_opaque_pleated_shade";
  const a=shade.geometry.getAttribute("position");
  for(let i=0;i<a.count;i++){
    const xx=a.getX(i), zz=a.getZ(i), r=Math.hypot(xx,zz);
    if(!r)continue;
    const even=Math.round(Math.atan2(zz,xx)*6/Math.PI)%2===0;
    const f=even?1:.939;
    a.setXYZ(i,xx*f,a.getY(i),zz*f);
  }
  shade.geometry.computeVertexNormals();shade.position.y=.121;shade.receiveShadow=true;g.add(shade);
  g.add(pearl(m.brass,0,.166,0,.0075));
  return g;
}

export function cozyAtticCushions(m:Palette,x:number,z:number){
  const g=placement("attic_window_seat_cushions",x,.34,z);
  const pad=easedSlab(.782,.298,.057,.043,.004,m.rose,0,.057,0);
  pad.name="attic_padded_seat";
  g.add(pad,easedSlab(.743,.268,.008,.037,.002,m.linen,0,.060,0));
  // A folded piece at one end, leaves a usable span in the middle.
  const throwFold=easedSlab(.19,.172,.025,.020,.003,m.plum,-.234,.083,.006);
  throwFold.rotation.z=-.065;g.add(throwFold);
  const bolster=easedSlab(.187,.122,.062,.045,.004,m.sage,.236,.115,.034);
  bolster.rotation.z=.12;g.add(bolster);
  for(const zz of [-.058,-.041]){
    g.add(block(m.ash,.166,.003,.003,-.233,.085,zz));
  }
  return g;
}
