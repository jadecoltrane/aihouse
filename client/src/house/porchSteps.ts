import * as T from "three";
import { box, type Materials } from "./materials";

export const MANOR_STEPS={
  x:.55,width:2.56,
  // Top landing lip, then three actual risers (world y and z).
  front:[[3.95,.45],[4.135,.3375],[4.32,.225],[4.505,.1125]],
  urns:[-.885,1.985],
} as const;
type Profile=readonly (readonly [number,number])[];

function stairSolid(p:Profile,x0:number,width:number,m:T.Material,top?:T.Material){
  // Shape x is -world z. This gives one closed, watertight stepped
  // profile for the stair run and cheek walls, with no stacked side planes.
  const shape=new T.Shape();
  shape.moveTo(-p[0]![0],p[0]![1]);
  for(const [z,y] of p.slice(1))shape.lineTo(-z,y);
  shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false,curveSegments:1});
  geo.rotateY(Math.PI/2).translate(x0,0,0);
  if(!top){
    const mesh=new T.Mesh(geo,m);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  // Split existing triangles by their world-space normal. No second
  // coplanar cap or overlay is placed on the original stone.
  const flat=geo.index?geo.toNonIndexed():geo;
  const pos=flat.getAttribute("position"),normal=flat.getAttribute("normal"),uv=flat.getAttribute("uv");
  const group=new T.Group();
  const bins=[{p:[] as number[],n:[] as number[],uv:[] as number[]},{p:[] as number[],n:[] as number[],uv:[] as number[]}];
  for(let i=0;i<pos.count;i+=3){
    const bin=bins[normal.getY(i)>.99&&normal.getY(i+1)>.99&&normal.getY(i+2)>.99?1:0]!;
    for(let j=i;j<i+3;j++){
      bin.p.push(pos.getX(j),pos.getY(j),pos.getZ(j));
      bin.n.push(normal.getX(j),normal.getY(j),normal.getZ(j));
      bin.uv.push(uv.getX(j),uv.getY(j));
    }
  }
  for(const [i,bin] of bins.entries()){
    if(!bin.p.length)continue;
    const part=new T.BufferGeometry();
    part.setAttribute("position",new T.Float32BufferAttribute(bin.p,3));
    part.setAttribute("normal",new T.Float32BufferAttribute(bin.n,3));
    part.setAttribute("uv",new T.Float32BufferAttribute(bin.uv,2));
    const mesh=new T.Mesh(part,i===1?top:m);
    mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
  if(flat!==geo)flat.dispose();geo.dispose();
  return group;
}

/** One solid limestone stair profile for every villa entrance. The fourth
 * level is the existing .45 landing; three equal steps rise to it. */
export function addStoneStairRun(g:T.Group,m:Materials,x:number,width:number,deckZ:number,dir:1|-1,run=.555){
  const rise=.1125,tread=run/3;
  const profile:[number,number][]=[[deckZ,0],[deckZ,3*rise]];
  for(let j=1;j<=3;j++){
    const z=deckZ+dir*tread*j;
    profile.push([z,(4-j)*rise],[z,(3-j)*rise]);
  }
  g.add(stairSolid(profile,x-width/2,width,m.exteriorStoneBase,m.exteriorStoneTread));
  for(let j=0;j<=3;j++){
    const z=deckZ+dir*tread*j,y=.45-j*rise;
    g.add(box(width-.008,.024,.018,m.exteriorStoneTread,x,y-.012,z+dir*.009));
  }
}

function urn(m:Materials,x:number,z:number,y:number,seed:number){
  const v=new T.Group();v.name="manor_hydrangea_urn";v.position.set(x,y,z);
  const solid=(g:T.BufferGeometry,mat:T.Material,dx=0,dy=0,dz=0)=>{
    const mesh=new T.Mesh(g,mat);mesh.position.set(dx,dy,dz);mesh.receiveShadow=true;v.add(mesh);return mesh;
  };
  // Foot, neck, stepped rim and recessed bowl are a continuous turned
  // stone profile; shallow carved ribs use true geometry, not a decal.
  solid(new T.LatheGeometry([
    [.119,0],[.136,.018],[.136,.044],[.106,.063],[.087,.093],[.067,.135],
    [.071,.182],[.097,.218],[.132,.241],[.171,.280],[.205,.337],
    [.221,.392],[.229,.412],[.224,.439],[.188,.44],[.181,.421],[.168,.398],[.125,.336],
  ].map(([r,h])=>new T.Vector2(r,h)),15),m.windowTrim);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5;
    const c=new T.CatmullRomCurve3([
      new T.Vector3(.093*Math.cos(a),.222,.093*Math.sin(a)),
      new T.Vector3(.146*Math.cos(a),.262,.146*Math.sin(a)),
      new T.Vector3(.193*Math.cos(a),.316,.193*Math.sin(a)),
      new T.Vector3(.218*Math.cos(a),.385,.218*Math.sin(a)),
    ]);
    solid(new T.TubeGeometry(c,3,.008,4),m.trim);
  }
  solid(new T.CylinderGeometry(.175,.149,.024,16),m.wood,0,.401,0);
  const white=new T.MeshStandardMaterial({color:0xfff7f1,roughness:.79}), blush=new T.MeshStandardMaterial({color:0xf2b8c5,roughness:.81});
  const leafGeometry=new T.SphereGeometry(1,6,3);
  for(let i=0;i<11;i++){
    const a=i*2.399+seed,leaf=solid(leafGeometry.clone(),i%3?m.leaf:m.mintLeaf,.165*Math.cos(a),.447+.022*(i%3),.161*Math.sin(a));
    leaf.scale.set(.134,.022,.054);leaf.rotation.set(.16,a,.24+ .11*(i%2));
  }
  leafGeometry.dispose();
  // Heads are layered individual florets with irregular heights and
  // overlapping outer petals. No dark spherical crown.
  const floret=new T.IcosahedronGeometry(1,0);
  for(let i=0;i<8;i++){
    const a=i*2.399+seed, r=i?.113+.032*Math.sin(i*1.8):0;
    const bx=r*Math.cos(a),bz=r*Math.sin(a),h=i?.52+.055*Math.sin(a*2):.65;
    for(let j=0;j<6;j++){
      const k=a+j*(2*Math.PI/5), d=j?.042:0;
      const b=solid(floret.clone(),i%4===1||i%4===2?blush:white,bx+d*Math.cos(k),h+(j?.003:.034),bz+d*Math.sin(k));
      b.rotation.set(.26*j,k,.17*i);b.scale.set(.052,.042+.005*(j%3),.052);
    }
  }
  floret.dispose();
  return v;
}

export function buildManorSteps(m:Materials){
  const g=new T.Group();g.name="manor_entry_steps";
  const {x,width,urns}=MANOR_STEPS;
  const left=x-width/2,right=x+width/2;
  // The base stops outside the plinth; only the .45 cap continues to the
  // casing so the door threshold stays flush with the original floor.
  g.add(box(width,.41, .899,m.exteriorStoneBase,x,.205,3.5005));
  g.add(box(width,.04,.974,m.exteriorStoneTread,x,.43,3.463));
  addStoneStairRun(g,m,x,width,3.95,1);
  for(const [i,u] of urns.entries()){
    const dir=i?1:-1,inner=i?right+.001:left-.001;
    const near=dir>0?inner:inner-.245;
    g.add(stairSolid([[3.795,0],[3.795,.499],[3.964,.499],[4.175,.359],
      [4.505,.359],[4.505,0]],near,.245,m.exteriorStoneBase,m.exteriorStoneTread));
    // Sloping coping follows the solid cheek and ties into the low pilaster.
    const length=Math.hypot(.211,.14);
    const incline=box(.268,.037,length,m.exteriorStoneTread,near+.1225,.44,4.0695);
    incline.rotation.x=Math.atan2(.14,.211);g.add(incline);
    g.add(box(.270,.038,.170,m.exteriorStoneTread,near+.1225,.517,3.88));
    // Stand both urns beyond the cheek's end, not inside its sloping stone.
    const urnZ=4.78;
    g.add(box(.337,.33,.315,m.stone,u,.165,urnZ));
    g.add(box(.366,.050,.344,m.trim,u,.355,urnZ));
    g.add(urn(m,u,urnZ,.380,i*.62));
  }
  return g;
}
