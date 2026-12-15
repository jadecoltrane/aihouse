import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { applyTopFinish } from "./tabletopFinishes";
import { ATTIC_BATH_LAYOUT } from "./atticBathLayout";

type Palette=ReturnType<typeof createCollection>;
export function addAtticBath(parent:T.Group,p:Palette,tabletop?:T.MeshStandardMaterial){
  function tone(color:number,roughness=.7,metalness=0,glow=0){
    const m=new T.MeshStandardMaterial({color,roughness,metalness,emissive:glow?color:0,emissiveIntensity:glow});
    p.register(m);return m;
  }
  const enamel=tone(0xfff6ea,.30), paleGold=p.brass, powder=tone(0xe3adbc,.88);
  const creamMat=tone(0xf4eadc,.94), tileBase=tone(0xf6efe4,.52), tileTrim=tone(0xe8dcd0,.58);
  const water=tone(0xa5dce1,.30), suds=tone(0xfffaf4,.82), mirror=tone(0xbfe2f2,.32,.18);
  // Keep the single water surface distinct from the shared mobile matte batch.
  water.userData.bathWater=true;water.userData.noShadow=true;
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
  const {tub:t,wash:w,towels,screen:sl,southPartition:sp,toilet:tl,mat:ml}=ATTIC_BATH_LAYOUT;

  const tub=group("attic_bubble_tub",t.x,t.z);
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
    oval(tub,suds,x,.352,z,r,1.10,.48,1.04);
  }
  for(const [i,[x,z]] of ([[-.079,.080],[.153,-.044],[.251,.074],[-.147,-.112],[.319,-.075]] as const).entries()){
    oval(tub,powder,x,.378,z,.020,.71,.27,.44).rotation.y=i*1.16;
  }
  // Invisible beneath the opaque water, but a real supporting bowl surface for authored pose contacts.
  const tubFloor=mesh(tub,new T.CircleGeometry(1,24),enamel,0,.179,0,"attic_tub_contact_floor");
  tubFloor.rotation.x=-Math.PI/2;tubFloor.scale.set(.383,.147,1);
  // The deck ring is centered on the end rim, with both the faucet and hand-shower holder grounded on it.
  cylinder(tub,paleGold,.482,.381,0,.020,.023,.012,12,"attic_tub_faucet_deck");
  pipe(tub,paleGold,.010,[[.482,.386,0],[.482,.487,0],[.467,.535,0],[.414,.545,0],[.385,.521,0]],12);
  cylinder(tub,paleGold,.384,.517,0,.013,.017,.012,12,"attic_tub_faucet_spout");
  cylinder(tub,paleGold,.480,.381,-.067,.011,.015,.009);
  pipe(tub,paleGold,.005,[[.480,.385,-.067],[.481,.415,-.066],[.474,.475,-.065],[.449,.494,-.064]],8);
  oval(tub,paleGold,.449,.497,-.063,.013,1.32,.70,.83);
  const tray=easedSlab(.139,.577,.019,.034,.003,p.linen,-.178,.401,0);
  tray.name="attic_bath_caddy";tub.add(tray);
  cylinder(tub,powder,-.179,.431,.093,.026,.023,.060,10,"attic_bath_candle");
  oval(tub,amber,-.179,.473,.093,.011,.52,1.04,.52);
  cylinder(tub,suds,-.178,.425,-.075,.021,.026,.048,9,"attic_bath_salts");
  cylinder(tub,paleGold,-.178,.451,-.075,.024,.024,.007,9);

  const mat=group("attic_cloud_bath_mat",ml.x,ml.z);
  const cloud=new T.Shape();
  for(let i=0;i<64;i++){
    const a=2*Math.PI*i/64, r=1+.052*Math.sin(7*a)+.032*Math.sin(5*a+.9);
    const x=.369*Math.cos(a)*r,y=.166*Math.sin(a)*r;
    if(i)cloud.lineTo(x,y);else cloud.moveTo(x,y);
  }
  cloud.closePath();
  const matMesh=mesh(mat,new T.ExtrudeGeometry(cloud,{depth:.007,bevelEnabled:false}),creamMat,0,.0085);
  matMesh.rotation.x=-Math.PI/2;

  const wash=group("attic_bath_washbasin",w.x,w.z,-Math.PI/2);
  const counter=easedSlab(.653,.350,.036,.042,.004,enamel,0,.494,0);
  counter.name="attic_ivory_sink_counter";
  if(tabletop)applyTopFinish(counter,tabletop,"honed-cream");
  wash.add(counter);
  // Open console with porcelain balusters and a low towel shelf.
  wash.add(easedSlab(.564,.279,.107,.047,.006,powder,0,.459,0));
  wash.add(easedSlab(.578,.292,.013,.042,.002,paleGold,0,.354,0));
  wash.add(easedSlab(.526,.254,.024,.038,.003,enamel,0,.128,0));
  const spindle=[[.015,0],[.022,.02],[.012,.075],[.019,.119],[.012,.271],[.026,.31],[.022,.35]];
  for(const s of [-1,1]){
    for(const end of [-1,1]){
      const x=s*.231,z=end*.099;
      mesh(wash,new T.LatheGeometry(spindle.map(([r,y])=>new T.Vector2(r,y)),8),enamel,x,0,z);
      cylinder(wash,paleGold,x,.323,z,.027,.027,.012);
    }
    const roll=cylinder(wash,s<0?p.sage:p.linen,s*.064,.176,0,.048,.048,.209,12);
    roll.rotation.x=Math.PI/2;
    oval(wash,paleGold,s*.109,.403,.139,.012,2,1,1);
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
  // The knee wall ends below the arch; a rear pedestal on the countertop supports the lit mirror.
  box(wash,enamel,0,.542,-.071,.032,.096,.039);
  mesh(wash,new T.ExtrudeGeometry(arch(.128,.582,.674),{depth:.011,curveSegments:10,bevelEnabled:false}),p.linen,0,0,-.085);
  mesh(wash,new T.ShapeGeometry(arch(.116,.588,.674),11),amber,0,0,-.073);
  mesh(wash,new T.ShapeGeometry(arch(.110,.594,.674),11),mirror,0,0,-.072,"attic_bath_arched_mirror");

  // French porcelain toilet tucked against the east knee wall, completing the attic bathroom.
  const toilet=group("attic_bath_toilet",tl.x,tl.z,-Math.PI/2);
  // Base pedestal & sculpted bowl
  cylinder(toilet,enamel,0,.085,.035,.105,.122,.170,14,"attic_toilet_pedestal");
  oval(toilet,enamel,0,.205,.045,.135,.92,.72,1.15);
  // Soft rounded rim & closed porcelain lid
  const seatRim=mesh(toilet,new T.TorusGeometry(.108,.020,8,18),enamel,0,.255,.045,"attic_toilet_seat");
  seatRim.rotation.x=Math.PI/2;seatRim.scale.set(.92,1.16,1);
  const lid=cylinder(toilet,enamel,0,.272,.042,.118,.122,.020,16,"attic_toilet_lid");
  lid.scale.set(.92,1,1.14);
  // Tank cistern + molded cap + champagne-gold dual flush button & side paper roll holder
  toilet.add(easedSlab(.245,.128,.255,.026,.004,enamel,0,.495,-.102));
  toilet.add(easedSlab(.265,.146,.024,.028,.004,enamel,0,.518,-.102));
  cylinder(toilet,paleGold,0,.528,-.102,.016,.016,.012,10,"attic_toilet_flush");
  // Petite brass tissue holder beside tank
  box(toilet,paleGold,.178,.31,-.085,.055,.010,.010);
  const tissue=cylinder(toilet,suds,.195,.31,-.045,.034,.034,.072,12);
  tissue.rotation.x=Math.PI/2;

  const rack=group("attic_bath_towel_rack",towels.x,towels.z,-Math.PI/2);
  for(const x of [-.202,.202]){
    box(rack,paleGold,x,.608,0,.023,.044,.054);
    oval(rack,paleGold,x,.608,.049,.016);
  }
  const bar=cylinder(rack,paleGold,0,.612,.05,.009,.009,.408,9);
  bar.rotation.z=Math.PI/2;
  for(const [x,m,h] of [[-.103,powder,.177],[.085,suds,.150]] as const){
    box(rack,m,x,.605-h/2,.046,.140,h,.027);
    box(rack,p.linen,x,.615-h,.063,.135,.019,.003);
  }

  const screen=group("attic_bath_privacy_screen",sl.x,sl.z,Math.PI/2);
  // Low waterproof cream-tiled dado half-wall grounding the fluted glass privacy screen.
  box(screen,tileBase,0,.225,0,.73,.45,.052,"attic_bath_dado_halfwall");
  box(screen,tileTrim,0,.458,0,.76,.024,.068,"attic_bath_dado_cap");
  box(screen,paleGold,0,.474,0,.75,.008,.062);
  const pane=arch(.350,.478,.680);
  // One sheet and one draw; normal ripples suggest reeded glass without parallel bars.
  const pixels=new Uint8Array(64*4);
  for(let i=0;i<64;i++){
    const bend=.33*Math.sin(i/64*2*Math.PI), a=i*4;
    pixels[a]=128+Math.round(127*bend);pixels[a+1]=128;
    pixels[a+2]=128+Math.round(127*Math.sqrt(1-bend*bend));pixels[a+3]=255;
  }
  const normals=new T.DataTexture(pixels,64,1);
  normals.wrapS=T.RepeatWrapping;normals.repeat.set(19,1);normals.needsUpdate=true;
  p.registerTexture(normals);
  const glass=new T.MeshStandardMaterial({color:0xf4f0ea,transparent:true,opacity:.44,roughness:.44,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,normalMap:normals,normalScale:new T.Vector2(.75,1)});
  // Reeded privacy glass is transparent, so the opaque room-bounce pass
  // deliberately skips it. Correct its cool night cast here, preserving
  // the daytime tint, transparency, normal map and single surface.
  const screenLight={night:{value:0},awake:{value:1}};
  glass.name="attic_privacy_glass";
  glass.userData.atticScreenLight=screenLight;
  glass.customProgramCacheKey=()=>"attic-privacy-neutral-v1";
  glass.onBeforeCompile=shader=>{
    shader.uniforms.atticScreenNight=screenLight.night;
    shader.uniforms.atticScreenAwake=screenLight.awake;
    shader.fragmentShader="uniform float atticScreenNight,atticScreenAwake;\n"+shader.fragmentShader.replace(
      "#include <opaque_fragment>",`
      float glassLum=dot(outgoingLight,vec3(.2126,.7152,.0722));
      // A neutral warm-grey reflection, not purple glass or a glowing panel.
      vec3 pearl=vec3(1.,.975,.94)*max(glassLum,mix(.018,.16,atticScreenAwake));
      outgoingLight=mix(outgoingLight,pearl,atticScreenNight*.88);
      #include <opaque_fragment>`);
  };
  p.register(glass);
  const geom=new T.ShapeGeometry(pane,8), position=geom.getAttribute("position"),uv=geom.getAttribute("uv");
  for(let i=0;i<uv.count;i++)uv.setXY(i,(position.getX(i)+.350)/.700,position.getY(i));
  const glassMesh=mesh(screen,geom,glass,0,0,0,"attic_bath_fluted_translucent_pane");
  glassMesh.receiveShadow=false;
  glassMesh.userData.skipVillaPicking=true;
  const frame=arch(.358,.474,.682);
  frame.holes.push(new T.Path(arch(.345,.485,.674).getPoints(8)));
  mesh(screen,new T.ExtrudeGeometry(frame,{depth:.011,curveSegments:8,bevelEnabled:false}),paleGold,0,0,-.0055);

  // French paneled wainscoting + stepped twin-arched fluted glass partition separating the toilet/bath from Grok's bed.
  const southPartition=group("attic_bath_south_partition",sp.x,sp.z);
  const pw=sp.w; // 1.40m (x = 2.12..3.52)
  // Solid porcelain-cream French boiserie half-wall (h = 0.64m, strictly clear under 0.78m east roof eave)
  box(southPartition,enamel,0,.32,0,pw,.64,.054,"attic_bath_south_dado_wall");
  box(southPartition,tileTrim,0,.045,0,pw+.016,.09,.066);
  box(southPartition,enamel,0,.652,0,pw+.024,.026,.074,"attic_bath_south_dado_cap");
  box(southPartition,paleGold,0,.670,0,pw+.016,.010,.066);
  // Three recessed French paneling frames on both faces of the half-wall
  for(const face of [-1,1] as const){
    for(const cx of [-.44,0,.44]){
      box(southPartition,tileTrim,cx,.365,face*.029,.34,.38,.008);
      box(southPartition,enamel,cx,.365,face*.033,.29,.33,.006);
    }
  }
  // West doorway architectural post with pearl-silver finial ball (local x = -0.69, world x = 2.13)
  box(southPartition,enamel,-.69,.71,0,.056,1.42,.068,"attic_bath_partition_post");
  box(southPartition,paleGold,-.69,1.425,0,.064,.014,.074);
  oval(southPartition,paleGold,-.69,1.452,0,.024,1,1.05,1);
  // Two stepped arched fluted-glass bays following the east attic roof slope without clipping
  const bays: readonly { cx:number; halfW:number; springY:number }[] = [
    { cx: -.44, halfW: .225, springY: 1.20 }, // west bay (world x = 2.155..2.605, crown = 1.39m < 1.60m roof)
    { cx: .03, halfW: .205, springY: .92 },   // east bay (world x = 2.645..3.055, crown = 1.10m < 1.18m roof)
  ];
  for(const [idx,bay] of bays.entries()){
    const paneShape=arch(bay.halfW,.676,bay.springY);
    const pGeo=new T.ShapeGeometry(paneShape,10);
    const pPos=pGeo.getAttribute("position"), pUv=pGeo.getAttribute("uv");
    for(let i=0;i<pUv.count;i++){
      pUv.setXY(i,(pPos.getX(i)+bay.halfW)/(bay.halfW*2),pPos.getY(i));
    }
    const gMesh=mesh(southPartition,pGeo,glass,bay.cx,0,0,`attic_bath_south_glass_${idx}`);
    gMesh.receiveShadow=false;
    gMesh.userData.skipVillaPicking=true;
    const fShape=arch(bay.halfW+.018,.672,bay.springY+.006);
    fShape.holes.push(new T.Path(arch(bay.halfW-.004,.684,bay.springY-.004).getPoints(10)));
    mesh(southPartition,new T.ExtrudeGeometry(fShape,{depth:.026,curveSegments:10,bevelEnabled:false}),enamel,bay.cx,0,-.013);
    const gTrim=arch(bay.halfW+.006,.676,bay.springY);
    gTrim.holes.push(new T.Path(arch(bay.halfW-.006,.684,bay.springY-.006).getPoints(10)));
    mesh(southPartition,new T.ExtrudeGeometry(gTrim,{depth:.030,curveSegments:10,bevelEnabled:false}),paleGold,bay.cx,0,-.015);
  }
  // Center divider mullion between the two arched glass bays
  box(southPartition,enamel,-.195,.95,0,.034,.56,.042);

  return {tub,screen,southPartition,mat,wash,rack,toilet};
}
