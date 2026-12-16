import * as T from "three";
import {box,type Materials} from "./materials";
import {LAYOUT} from "./villaConfig";

type Pt=readonly [number,number];
// Beds are wall-following runs, interrupted only at real access points.
// East wall and tea room share one run; the northeast and southeast corners
// turn through the same vertices rather than overlapping or leaving gaps.
export const FOUNDATION_RUNS=[
  [[2.20,3.25],[3.96,3.25],[3.96,-5.52],[2.55,-5.52]],
  [[-3.52,-3.25],[-.35,-3.25],[-.35,-5.52],[1.05,-5.52]],
] as const;

type Sprig={x:number;y:number;z:number;angle:number;scale:number};
function foliage(g:T.Group,m:Materials,sites:Sprig[],size=1){
  const matrix=new T.Matrix4(),q=new T.Quaternion(),p=new T.Vector3(),s=new T.Vector3();
  const leaves=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),m.leaf,sites.length*2);
  const tips=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),m.mintLeaf,sites.length);
  const pink=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),m.shutterPink,Math.ceil(sites.length/2));
  const white=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),m.windowTrim,Math.floor(sites.length/2));
  function place(mesh:T.InstancedMesh,i:number,x:number,y:number,z:number,w:number,h:number,d:number,angle:number){
    p.set(x,y,z);q.setFromAxisAngle(new T.Vector3(0,1,0),angle);s.set(w,h,d);
    mesh.setMatrixAt(i,matrix.compose(p,q,s));
  }
  sites.forEach(({x,y,z,angle,scale},i)=>{
    const k=size*scale,dx=Math.cos(angle),dz=Math.sin(angle);
    for(const [j,side] of [-1,1].entries())place(leaves,i*2+j,x+side*dx*.052*k,y+.046*k,z+side*dz*.052*k,.115*k,.059*k,.080*k,-angle);
    place(tips,i,x-dz*.035*k,y+.071*k,z+dx*.035*k,.082*k,.053*k,.073*k,-angle+.6);
    place(i%2?white:pink,Math.floor(i/2),x,y+.123*k,z,.063*k,.047*k,.061*k,angle);
  });
  for(const mesh of [leaves,tips,pink,white]){
    if(mesh.count===0){mesh.geometry.dispose();continue;}
    mesh.castShadow=false;mesh.receiveShadow=true;g.add(mesh);
  }
}

// Same cream box, gold trim, green foliage and alternating blush/ivory
// flowers on all four facades. Positive local z faces outward.
export function facadeWindowFlowers(m:Materials,id:string,x:number,y:number,z:number,width:number,facing:"n"|"s"|"e"|"w"){
  const g=new T.Group();g.name="facade_box_"+id;g.position.set(x,y,z);
  g.rotation.y=facing==="e"?Math.PI/2:facing==="w"?-Math.PI/2:facing==="n"?Math.PI:0;
  const w=width-.12;
  for(const side of [-1,1])g.add(box(.055,.094,.178,m.stoneCap,side*w*.34,-.302,.156,false));
  g.add(box(w,.138,.188,m.windowTrim,0,-.229,.185,false));
  g.add(box(w+.024,.028,.208,m.fence,0,-.151,.185,false));
  g.add(box(w-.036,.013,.012,m.brassMatte,0,-.242,.283,false));
  const count=Math.max(5,Math.ceil(w/.135)),sites:Sprig[]=[];
  for(let i=0;i<count;i++)sites.push({x:(i/(count-1)-.5)*(w-.15),y:-.148,z:.188+(i%2?.022:-.016),angle:i%2?.45:-.45,scale:.68});
  foliage(g,m,sites);
  return g;
}

function strip(g:T.Group,m:T.Material,rows:readonly (readonly [Pt,Pt])[],lo:number,hi:number){
  const p:number[]=[];
  const tri=(a:number[],b:number[],c:number[])=>p.push(...a,...b,...c);
  const quad=(a:number[],b:number[],c:number[],d:number[])=>{tri(a,b,c);tri(a,c,d);};
  const pt=(p:Pt,y:number)=>[p[0],y,p[1]];
  for(let i=1;i<rows.length;i++){
    const [a,b]=rows[i-1]!,[c,d]=rows[i]!;
    quad(pt(a,hi),pt(b,hi),pt(d,hi),pt(c,hi));
    quad(pt(a,lo),pt(a,hi),pt(c,hi),pt(c,lo));
    quad(pt(b,hi),pt(b,lo),pt(d,lo),pt(d,hi));
  }
  for(const [i,reverse] of [[0,false],[rows.length-1,true]] as const){
    const [a,b]=rows[i]!;
    if(reverse)quad(pt(b,lo),pt(b,hi),pt(a,hi),pt(a,lo));
    else quad(pt(a,lo),pt(a,hi),pt(b,hi),pt(b,lo));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));
  geo.computeVertexNormals();
  // Both orientations are rendered consistently: mirror any inward top
  // triangles in the buffer rather than changing the shared material.
  const normal=geo.getAttribute("normal"),pos=geo.getAttribute("position");
  for(let i=0;i<pos.count;i+=3)if(normal.getY(i)<-.9&&Math.abs(pos.getY(i)-hi)<1e-5&&Math.abs(pos.getY(i+1)-hi)<1e-5&&Math.abs(pos.getY(i+2)-hi)<1e-5){
    const x=pos.getX(i+1),y=pos.getY(i+1),z=pos.getZ(i+1);
    pos.setXYZ(i+1,pos.getX(i+2),pos.getY(i+2),pos.getZ(i+2));pos.setXYZ(i+2,x,y,z);
  }
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,m);mesh.castShadow=false;mesh.receiveShadow=true;g.add(mesh);
}
export function buildFoundationFlowers(m:Materials){
  const g=new T.Group();g.name="facade_foundation_flowers";
  const sites:Sprig[]=[];
  for(const [k,run] of FOUNDATION_RUNS.entries()){
    const part=new T.Group();part.name="foundation_run_"+k;g.add(part);
    const points=run.map(([x,z])=>new T.Vector2(x,z));
    const normals=points.slice(1).map((p,i)=>{const d=p.clone().sub(points[i]!).normalize();return new T.Vector2(-d.y,d.x);});
    const offset=(i:number,d:number):Pt=>{
      const a=normals[Math.max(0,i-1)]!,b=normals[Math.min(normals.length-1,i)]!;
      const v=a.clone().add(b).normalize(),p=points[i]!.clone().addScaledVector(v,d/Math.max(.5,v.dot(b)));
      return [p.x,p.y];
    };
    const rows=(a:number,b:number)=>points.map((_,i)=>[offset(i,a),offset(i,b)] as const);
    strip(part,m.wood,rows(-.155,.155),.025,.080);
    strip(part,m.stoneCap,rows(-.195,-.155),.025,.115);
    strip(part,m.stoneCap,rows(.155,.195),.025,.115);
    for(let j=1;j<points.length;j++){
      const a=points[j-1]!,b=points[j]!,d=b.clone().sub(a),len=d.length(),count=Math.max(1,Math.ceil(len/.16));
      for(let i=0;i<count;i++){
        const t=(i+.5)/count,p=a.clone().lerp(b,t);
        sites.push({x:p.x,y:.08,z:p.y,angle:Math.atan2(d.y,d.x),scale:1.05+.12*Math.sin(i*2.1+j)});
      }
    }
    for(let j=1;j<points.length-1;j++){
      const p=points[j]!;sites.push({x:p.x,y:.08,z:p.y,angle:.8,scale:1.1});
    }
  }
  foliage(g,m,sites,1.10);
  return g;
}

// Plant on the existing plinth. Its circular frontage is clipped by
// the straight west/south foundation faces, so continue the soil band
// around the entire glass quarter arc, narrowing at both returns.
export function sunroomLedgeFlowers(m:Materials){
  const g=new T.Group();g.name="sunroom_ledge_flowers";
  const {cx,cz,rGlass,rBed}=LAYOUT.sunroom;
  const inner=rGlass+.025,a0=Math.PI/2+.024,a1=Math.PI-.024;
  const outer=(a:number)=>Math.min(rBed-.018,
    2.532/Math.max(.001,-Math.cos(a)),2.532/Math.max(.001,Math.sin(a)));
  const n=64;
  const rows=Array.from({length:n+1},(_,i)=>{
    const a=a0+(a1-a0)*i/n;
    const pt=(radius:number):Pt=>[cx+radius*Math.cos(a),cz+radius*Math.sin(a)];
    return {a,outer:outer(a),pt};
  });
  // One connected soil bed, with a low cream edging on the outer side.
  // Neither part extends the structural plinth or overlays a stone face.
  const bands=(lo:number,hi:number)=>rows.map(({outer,pt})=>[
    pt(inner+(outer-inner)*lo),pt(inner+(outer-inner)*hi)
  ] as const);
  strip(g,m.wood,bands(0,.86),.331,.350);
  g.children[g.children.length-1]!.name="sunroom_ledge_soil";
  strip(g,m.exteriorStoneTread,bands(.86,1),.331,.362);
  g.children[g.children.length-1]!.name="sunroom_ledge_edging";
  const sites:Sprig[]=[],count=Math.ceil(rGlass*(a1-a0)/.078);
  for(let i=0;i<=count;i++){
    const a=a0+(a1-a0)*i/count,w=outer(a)-inner;
    const rr=inner+w*.43;
    // Small flowers at the narrow ends; wider middle supports two
    // staggered rows. Keep every sprig inside the original footprint.
    const scale=Math.min(.82,w*4.6);
    sites.push({x:cx+rr*Math.cos(a),y:.350,z:cz+rr*Math.sin(a),angle:a+Math.PI/2,scale});
    if(w>.14&&i<count){
      const aa=a0+(a1-a0)*(i+.5)/count,ww=outer(aa)-inner;
      const ro=inner+ww*.68;
      sites.push({x:cx+ro*Math.cos(aa),y:.350,z:cz+ro*Math.sin(aa),angle:aa+Math.PI/2,scale:.52});
    }
  }
  foliage(g,m,sites);
  return g;
}
