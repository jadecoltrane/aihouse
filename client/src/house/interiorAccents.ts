import * as T from "three";

type Palette={
  cream:T.Material; linen:T.Material; ash:T.Material; oak:T.Material; rose:T.Material;
  brass:T.Material; sage:T.Material; sageDark:T.Material; plum:T.Material;
};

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
