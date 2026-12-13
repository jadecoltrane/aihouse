import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { applyTopFinish } from "./tabletopFinishes";

type Palette=ReturnType<typeof createCollection>;
export function addAtticBath(parent:T.Group,p:Palette,tabletop?:T.MeshStandardMaterial){
  function tone(color:number,roughness=.7,metalness=0,glow=0){
    const m=new T.MeshStandardMaterial({color,roughness,metalness,emissive:glow?color:0,emissiveIntensity:glow});
    p.register(m);return m;
  }
  const enamel=tone(0xfff5e4,.31), paleGold=p.brass, powder=tone(0xf3c7d4,.89);
  const water=tone(0xc0dfda,.29), suds=tone(0xfffaf0,.88), mirror=tone(0xcbdadd,.32,.18);
  const amber=tone(0xffce8a,.7,0,.45);
  function group(name:string,x:number,z:number,ry=0){
    const g=new T.Group();g.name=name;g.position.set(x,0,z);g.rotation.y=ry;parent.add(g);return g;
  }
  function mesh(g:T.Group,geo:T.BufferGeometry,m:T.Material,x=0,y=0,z=0,name=""){
    const o=new T.Mesh(geo,m);o.name=name;o.position.set(x,y,z);o.receiveShadow=true;g.add(o);return o;
  }
  function box(g:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,name=""){
    return mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z,name);
  }
  function cylinder(g:T.Group,m:T.Material,x:number,y:number,z:number,r1:number,r2:number,h:number,s=10,name=""){
    return mesh(g,new T.CylinderGeometry(r1,r2,h,s),m,x,y,z,name);
  }
  function oval(g:T.Group,m:T.Material,x:number,y:number,z:number,r:number,sx=1,sy=1,sz=1){
    const o=mesh(g,new T.SphereGeometry(r,8,5),m,x,y,z);o.scale.set(sx,sy,sz);return o;
  }
  function pipe(g:T.Group,m:T.Material,r:number,points:number[][],segments=12){
    return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q as [number,number,number]))),segments,r,6,false),m);
  }
  // Rounded rectangular basin loft, including visible inner wall and rounded lip.
  function bowl(g:T.Group, name:string, rows:readonly (readonly [number,number,number])[]){
    const N=32, verts:number[]=[], uv:number[]=[], indices:number[]=[];
    for(const [j,[rx,ry,y]] of rows.entries())for(let i=0;i<=N;i++){
      const a=2*Math.PI*i/N, c=Math.cos(a),s=Math.sin(a);
      verts.push(Math.sign(c)*Math.pow(Math.abs(c),.72)*rx,y,Math.sign(s)*Math.pow(Math.abs(s),.72)*ry);
      uv.push(i/N,j/(rows.length-1));
      if(j&&i){const b=j*(N+1)+i;indices.push(b-1,b,b-N-2,b,b-N-1,b-N-2);}
    }
    const geo=new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(verts,3))
      .setAttribute("uv",new T.Float32BufferAttribute(uv,2)).setIndex(indices);
    geo.computeVertexNormals();mesh(g,geo,enamel,0,0,0,name);
  }
  const tub=group("attic_bubble_tub",2.55,-2.24);
  bowl(tub,"attic_tub_rolled_enamel",[
    [.392,.188,.100],[.436,.223,.135],[.483,.250,.302],[.505,.270,.352],[.501,.271,.371],
    [.484,.255,.379],[.464,.237,.368],[.454,.224,.345],[.413,.188,.250],[.382,.147,.179],
  ]);
  for(const x of [-.326,.326])for(const z of [-.14,.14]){
    const s=Math.sign(z), f=Math.sign(x);
    pipe(tub,paleGold,.022,[[x+f*.038,.019,z+s*.034],[x+f*.012,.052,z+s*.018],[x,.092,z+s*.016],[x-f*.012,.130,z]],5);
    oval(tub,paleGold,x+f*.041,.017,z+s*.036,.026,1.23,.65,1);
  }
  // Opaque water in the rim, with small irregular foam clusters and a few rose petals.
  const surface=mesh(tub,new T.CircleGeometry(1,32),water,0,.338,0,"attic_tub_water");
  surface.rotation.x=-Math.PI/2;surface.scale.set(.470,.230,1);
  // A puffy continuous bed covers most of the water, with a few narrow sea-glass gaps.
  for(const [x,z,r,sx] of [[-.327,.021,.130,.91],[-.076,-.028,.139,1.08],[.130,.028,.146,1.20],[.329,-.012,.131,.84]] as const){
    oval(tub,suds,x,.344,z,r,sx,.112,1.11);
  }
  for(const [i,[x,z]] of ([[-.382,-.086],[-.333,-.131],[-.293,-.075],[-.262,-.128],[-.211,-.068],
    [-.390,.015],[-.351,.087],[-.270,.112],[-.254,.052],[-.219,.110],
    [-.111,-.076],[-.057,-.127],[-.025,-.038],[.047,-.116],[.130,-.132],[.191,-.087],[.265,-.113],[.332,-.085],
    [-.101,.067],[-.071,.122],[.004,.073],[.065,.128],[.135,.100],[.198,.139],[.266,.069],[.337,.100],[.376,.022]] as const).entries()){
    const r=.040+(i%4)*.008;
    oval(tub,suds,x,.352,z,r,1.16,.39,1.02);
  }
  for(const [i,[x,z]] of ([[-.079,.080],[.153,-.044],[.251,.074],[-.147,-.112],[.319,-.075]] as const).entries()){
    oval(tub,powder,x,.378,z,.020,.71,.27,.44).rotation.y=i*1.16;
  }
  pipe(tub,paleGold,.010,[[.385,.335,-.159],[.385,.472,-.165],[.387,.532,-.142],[.386,.534,-.100],[.386,.504,-.080]],12);
  cylinder(tub,paleGold,.386,.497,-.079,.016,.021,.014);
  pipe(tub,paleGold,.006,[[.428,.360,-.146],[.453,.392,-.159],[.461,.494,-.182],[.445,.528,-.156]],8);
  oval(tub,paleGold,.444,.533,-.153,.017,1,1,.73);
  const tray=easedSlab(.139,.577,.019,.034,.003,p.linen,-.178,.401,0);
  tray.name="attic_bath_caddy";tub.add(tray);
  cylinder(tub,powder,-.179,.431,.093,.026,.023,.060,10,"attic_bath_candle");
  oval(tub,amber,-.179,.473,.093,.011,.52,1.04,.52);
  cylinder(tub,suds,-.178,.425,-.075,.021,.026,.048,9,"attic_bath_salts");
  cylinder(tub,paleGold,-.178,.451,-.075,.024,.024,.007,9);

  const mat=group("attic_cloud_bath_mat",2.55,-1.62);
  const cloud=new T.Shape();
  for(let i=0;i<64;i++){
    const a=2*Math.PI*i/64, r=1+.052*Math.sin(7*a)+.032*Math.sin(5*a+.9);
    const x=.369*Math.cos(a)*r,y=.166*Math.sin(a)*r;
    if(i)cloud.lineTo(x,y);else cloud.moveTo(x,y);
  }
  cloud.closePath();
  const matMesh=mesh(mat,new T.ExtrudeGeometry(cloud,{depth:.007,bevelEnabled:false}),powder,0,.0015);
  matMesh.rotation.x=-Math.PI/2;

  const wash=group("attic_bath_washbasin",3.24,-1.36,-Math.PI/2);
  const counter=easedSlab(.653,.350,.036,.042,.004,enamel,0,.494,0);
  counter.name="attic_ivory_sink_counter";
  if(tabletop)applyTopFinish(counter,tabletop,"honed-cream");
  wash.add(counter);
  box(wash,p.linen,0,.239,-.014,.515,.438,.269);
  const plinth=easedSlab(.544,.291,.034,.028,.003,p.linen,0,.035,-.014);
  wash.add(plinth);
  for(const s of [-1,1]){
    box(wash,enamel,s*.123,.259,.125,.230,.314,.018);
    box(wash,p.cream,s*.123,.266,.136,.172,.241,.008);
    oval(wash,paleGold,s*.049,.269,.146,.011);
  }
  bowl(wash,"attic_marble_vessel_sink",[
    [.078,.054,.494],[.120,.085,.500],[.153,.099,.545],[.149,.098,.565],
    [.136,.086,.565],[.121,.078,.550],[.093,.061,.515],[0,0,.509],
  ]);
  pipe(wash,paleGold,.008,[[.005,.497,-.119],[.005,.605,-.119],[.005,.635,-.084],[.005,.611,-.040]],10);
  cylinder(wash,paleGold,.005,.608,-.040,.010,.008,.013);
  cylinder(wash,powder,-.215,.521,.063,.016,.017,.054,8,"attic_bath_perfume");
  cylinder(wash,paleGold,-.215,.550,.063,.010,.010,.009,8);
  box(wash,p.linen,.211,.517,.055,.047,.046,.030,"attic_bath_skincare");
  cylinder(wash,paleGold,.211,.545,.055,.010,.011,.011,8);
  const arch=(width:number,bottom:number,spring:number)=>{
    const a=new T.Shape();a.moveTo(-width,bottom);a.lineTo(width,bottom);a.lineTo(width,spring);
    a.quadraticCurveTo(width,spring+width*.84,0,spring+width*.88);
    a.quadraticCurveTo(-width,spring+width*.84,-width,spring);a.closePath();return a;
  };
  mesh(wash,new T.ExtrudeGeometry(arch(.132,.619,.738),{depth:.012,curveSegments:10,bevelEnabled:false}),p.linen,0,0,-.115);
  mesh(wash,new T.ShapeGeometry(arch(.119,.628,.739),11),amber,0,0,-.102);
  mesh(wash,new T.ShapeGeometry(arch(.112,.635,.738),11),mirror,0,0,-.101,"attic_bath_arched_mirror");

  const rack=group("attic_bath_towel_rack",3.397,-1.90,-Math.PI/2);
  for(const x of [-.202,.202]){
    box(rack,paleGold,x,.641,0,.023,.044,.054);
    oval(rack,paleGold,x,.642,.049,.016);
  }
  const bar=cylinder(rack,paleGold,0,.646,.05,.009,.009,.408,9);
  bar.rotation.z=Math.PI/2;
  for(const [x,m,h] of [[-.103,powder,.177],[.085,suds,.150]] as const){
    box(rack,m,x,.639-h/2,.046,.140,h,.027);
    box(rack,p.linen,x,.649-h,.063,.135,.019,.003);
  }

  const screen=group("attic_bath_privacy_screen",2.975,-.94);
  const screenPane=arch(.424,.172,.591);
  const curve=(x:number)=> .591+.376*Math.sqrt(1-(x/.424)**2);
  // Keep high point central and arch ends below the attic rafter.
  const outline=screenPane.getPoints(12);
  const glass=new T.MeshStandardMaterial({color:0xf5e3d9,transparent:true,opacity:.40,roughness:.88,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true});
  p.register(glass);
  mesh(screen,new T.ShapeGeometry(screenPane,10),glass,0,0,0,"attic_bath_fluted_translucent_pane").receiveShadow=false;
  pipe(screen,enamel,.014,outline.map(v=>[v.x,v.y,.007]),36);
  box(screen,p.linen,0,.164,0,.863,.094,.042);
  for(const s of [-1,1]){
    box(screen,p.linen,s*.376,.068,0,.047,.136,.115);
    oval(screen,paleGold,s*.376,.050,.051,.018,1,.54,1.52);
  }
  for(let i=-8;i<=8;i++){
    const x=i*.044, yTop=curve(x)-.080;
    if(yTop<.223)continue;
    box(screen,p.linen,x,(yTop+.214)/2,.003,.0054,yTop-.214,.008);
  }
}
