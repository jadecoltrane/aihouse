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

// Plant directly on the original .33-high limestone plinth. No extra
// ground-level stone step, no change to the structural slab or the stairs.
// Jade 2026-12-16: plant the FULL arc end to end (the plinth arc runs
// 1.80..2.91) — two dense rows, sprigs at both ends, no bare stretches.
export function sunroomLedgeFlowers(m:Materials){
  const g=new T.Group();g.name="sunroom_ledge_flowers";
  const {cx,cz,rGlass,rBed}=LAYOUT.sunroom;
  const inner=rGlass+.047,outer=rBed-.030,center=(inner+outer)/2;
  const a0=1.815,a1=2.895;
  const shape=new T.Shape();
  shape.moveTo(cx+outer*Math.cos(a0),-cz-outer*Math.sin(a0));
  shape.absarc(cx,-cz,outer,-a0,-a1,true);
  shape.absarc(cx,-cz,inner,-a1,-a0,false);
  shape.closePath();
  // The thin recessed soil surface rises just .035 above the existing
  // ledge; it reads as a planted inset, not a second limestone platform.
  const soil=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.060,bevelEnabled:false,curveSegments:20}),m.wood);
  soil.name="sunroom_ledge_soil";soil.rotation.x=-Math.PI/2;
  soil.position.y=.305;soil.castShadow=false;soil.receiveShadow=true;g.add(soil);
  const sites:Sprig[]=[],n=Math.ceil(center*(a1-a0)/.068);
  for(let i=0;i<=n;i++){
    for(const [rr,off] of [[inner+.028,0],[outer-.028,.5]] as const){
      const aa=a0+(a1-a0)*Math.min(1,i/n+off/n);
      sites.push({x:cx+rr*Math.cos(aa),y:.365,z:cz+rr*Math.sin(aa),angle:aa+Math.PI/2,scale:.84+.07*Math.sin(i*2.1+off*3)});
    }
  }
  foliage(g,m,sites,1.25);
  return g;
}
