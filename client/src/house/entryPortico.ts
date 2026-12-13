import * as T from "three";
import { archShape, box, cyl, type Materials } from "./materials";
import { DOOR_H } from "./villaConfig";

const cx=.55, z=2.9;
type Outline=readonly (readonly [number,number])[];
function profile(points:Outline,depth:number){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
}

/** Coordinates relative to the landing. All of the relief belongs to the
 * wall's existing cutaway batch. Nothing is left behind in front of the room. */
export function addEntryPortico(g:T.Group,m:Materials){
  const paint=(color:number)=>new T.MeshStandardMaterial({color,roughness:.68});
  const white=m.windowTrim, ivory=paint(0xfff6e7), recess=paint(0xe2ccb1);
  const blush=paint(0xff9fbe), petal=paint(0xffdee9);
  function add(name:string,mesh:T.Mesh){
    mesh.name="entry_"+name;mesh.castShadow=false;
    mesh.receiveShadow=mesh.material!==m.glass;
    g.add(mesh);
    return mesh;
  }
  function part(name:string,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,depth:number){
    const mesh=new T.Mesh(geo,mat);
    mesh.position.set(x,y,depth);
    return add(name,mesh);
  }
  const slab=(name:string,w:number,h:number,d:number,mat:T.Material,x:number,y:number,depth:number)=>
    add(name,box(w,h,d,mat,x,y,depth,false));

  // Fluted shafts, square plinths and a turned torus/echinus profile.
  for(const s of [-1,1]){
    const x=cx+s*.81, at=3.765;
    slab("plinth",.36,.094,.36,ivory,x,.047,at);
    slab("base",.33,.154,.33,white,x,.171,at);
    slab("base_lip",.352,.048,.352,m.brassMatte,x,.272,at);
    const turned=(name:string,points:Outline)=>
      part(name,new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),12),white,x,0,at);
    turned("foot",[[.165,.296],[.163,.324],[.131,.352],[.143,.369],[.127,.394]]);
    const shaft=new T.CylinderGeometry(.112,.124,1.803,48,1,true);
    const pos=shaft.getAttribute("position");
    for(let i=0;i<pos.count;i++){
      const k=[1,.924,.924,1][i%49%4]!;
      pos.setXYZ(i,pos.getX(i)*k,pos.getY(i),pos.getZ(i)*k);
    }
    const flutes=shaft.toNonIndexed();shaft.dispose();flutes.computeVertexNormals();
    part("shaft",flutes,ivory,x,1.2955,at);
    turned("capital",[[.113,2.197],[.13,2.211],[.13,2.237],[.116,2.245],[.123,2.287],[.167,2.333],[.17,2.35]]);
    slab("abacus",.36,.07,.36,white,x,2.385,at);
  }

  // A continuous raking cornice returns to the facade on both sides.
  // The inset tympanum sits behind two chevrons, never a flat graphic.
  slab("architrave",2.01,.051,1.005,white,cx,2.4455,3.4725);
  slab("frieze",1.975,.101,.982,ivory,cx,2.5215,3.461);
  slab("cornice",2.12,.053,1.055,white,cx,2.5985,3.4975);
  const pitch=.38, bottom=2.625, peak=bottom+pitch;
  part("tympanum",profile([[-1,bottom],[1,bottom],[0,peak]],.959),recess,cx,0,2.97);
  function rake(half:number,y:number,h:number,back:number,front:number,mat:T.Material){
    const v=y-half*pitch;
    part("rake",profile([[-half,v],[0,y],[half,v],[half,v+h],[0,y+h],[-half,v+h]],front-back),mat,cx,0,back);
  }
  rake(1.055,peak,.058,2.97,3.984,ivory);
  rake(1.112,peak+.058,.049,2.97,4.034,white);
  rake(.822,peak-.068,.026,3.929,3.961,white);
  slab("fillet",1.646,.026,.032,white,cx,bottom+.023,3.945);
  part("inset",profile([[-.646,2.68],[.646,2.68],[0,2.68+.646*pitch]],.015),ivory,cx,0,3.929);

  // Use the actual spring line of the existing 1.05-wide arch, including
  // the fanlight, so glass and the curved wall reveal line up edge to edge.
  const r=.525, spring=DOOR_H+.44-r;
  function surround(inner:number,outer:number,back:number,front:number,mat:T.Material){
    const a=new T.Shape();
    a.moveTo(-outer,0);a.lineTo(-outer,spring);
    a.absarc(0,spring,outer,Math.PI,0,true);
    a.lineTo(outer,0);a.lineTo(inner,0);a.lineTo(inner,spring);
    a.absarc(0,spring,inner,0,Math.PI,false);
    a.lineTo(-inner,0);a.closePath();
    part("surround",new T.ExtrudeGeometry(a,{depth:front-back,bevelEnabled:false,curveSegments:14}),mat,cx,0,back);
  }
  surround(.515,.635,2.975,3.040,white);
  surround(.492,.515,2.938,3.066,ivory);
  surround(.615,.635,3.040,3.074,ivory);
  function glass(geo:T.BufferGeometry,x:number,y:number){
    const pane=part("glazing",geo,m.glass,x,y,z);
    pane.renderOrder=10;pane.userData.glassLayer="outer";
  }
  glass(new T.ShapeGeometry(archShape(2*r,r),16),cx,spring+r/2);
  slab("transom",2*r,.054,.104,white,cx,spring-.027,z);
  for(let i=1;i<6;i++){
    const a=Math.PI*i/6, length=.478;
    const bar=slab("fan",.018,length,.03,white,cx+Math.cos(a)*.257,spring+Math.sin(a)*.257,z+.054);
    bar.rotation.z=a-Math.PI/2;
  }
  part("fan_pivot",new T.CylinderGeometry(.046,.046,.05,12).rotateX(Math.PI/2),white,cx,spring,z+.055);
  const panelH=.84, upperH=spring-.054-panelH;
  for(const s of [-1,1]){
    const x=cx+s*r/2;
    slab("leaf",r,panelH,.065,blush,x,panelH/2,z);
    // Raised fields with clipped corners and a bevel on the bolection.
    const field=new T.Shape();
    field.moveTo(-.135,-.315);field.lineTo(.135,-.315);
    field.lineTo(.169,-.281);field.lineTo(.169,.281);
    field.lineTo(.135,.315);field.lineTo(-.135,.315);
    field.lineTo(-.169,.281);field.lineTo(-.169,-.281);field.closePath();
    part("panel",new T.ExtrudeGeometry(field,{depth:.017,bevelSegments:1,bevelThickness:.012,bevelSize:.018}),petal,x,.42,2.9445);
    slab("field",.255,.516,.028,blush,x,.42,2.9875);
    const cy=panelH+upperH/2;
    for(const dir of [-1,1])slab("stile",.045,upperH,.068,white,x+dir*.24,cy,z);
    slab("rail",.435,.048,.068,white,x,panelH+.024,z);
    glass(new T.PlaneGeometry(.435,upperH-.048),x,cy+.024);
    slab("muntin",.435,.019,.029,white,x,cy+.024,z+.041);
    const gripX=cx+s*.062;
    for(const y of [.578,.772]){
      const anchor=add("handle_anchor",cyl(.023,.023,.094,m.gold,gripX,y,2.978,8));
      anchor.rotation.x=Math.PI/2;
    }
    add("handle",cyl(.014,.014,.24,m.gold,gripX,.675,3.026,8));
  }
}
