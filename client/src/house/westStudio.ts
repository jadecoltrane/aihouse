import * as T from "three";
import type { Materials } from "./materials";

/** Local X follows the sill, Z points west. All pieces share the existing
 * wall-cut parent (including the gable ornament and compact planter). */
export function studioCasement(parent:T.Group,m:Materials,cx:number,cy:number,cz:number,
    width:number,height:number,rise:number,decor=true) {
  const hw=width/2, hh=height/2;
  const add=(name:string,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,out:number)=>{
    const o=new T.Mesh(geo,mat);
    o.name="west_studio_"+name;
    o.rotation.y=-Math.PI/2;
    o.position.set(cx-out,cy+y,cz+x);
    o.receiveShadow=true;
    parent.add(o);
    return o;
  };
  const block=(name:string,x:number,y:number,out:number,w:number,h:number,d:number,mat=m.windowTrim)=>
    add(name,new T.BoxGeometry(w,h,d),mat,x,y,out);
  function surface(points:number[],indices:number[]){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  // A single stepped extrusion: deep reveal, flat ivory fillet, raised
  // outer bead and return into masonry. No duplicate faces behind a trim.
  const points:number[]=[], ix:number[]=[];
  const n=12, stride=n+3;
  const profile = decor
    ? [[-.039,-.045],[-.039,.096],[.036,.096],[.059,.131],[.094,.119],[.094,.067]]
    : [[-.039,-.045],[-.039,.043],[.014,.043],[.014,-.045]];
  for(const [offset,out] of profile as [number,number][]){
    const rx=hw+offset;
    points.push(-rx,-hh-offset,out);
    for(let i=0;i<=n;i++){
      const a=Math.PI*i/n;
      points.push(-rx*Math.cos(a),hh+offset-rise+rise*Math.sin(a),out);
    }
    points.push(rx,-hh-offset,out);
  }
  for(let i=0;i<stride*(profile.length-1);i++){
    const j=(i+1)%stride===0 ? i+1-stride : i+1;
    ix.push(i,j,i+stride,j,j+stride,i+stride);
  }
  const faceted=(points:number[],ix:number[])=>{
    const source=surface(points,ix), mesh=source.toNonIndexed();
    source.dispose();
    mesh.computeVertexNormals();
    return mesh;
  };
  const casing=faceted(points,ix);
  add("arch",casing,m.windowTrim,0,0,0);
  const sakura=m.shutterSlat; // Shared phase-controlled finish on the exposed louvers and pink roses.
  for(const side of [-1,1]){
    const x=side*width/6;
    const head=hh-.032-rise*(1-Math.sqrt(1-(x/(hw-.039))**2));
    block("mullion",x,(head-hh+.035)/2,.035,.025,head+hh-.035,.045);
    if(!decor)continue;
    const sx=side*(hw+.318), sy=-rise/2;
    // 百叶板加厚（.052→.068）并整体外移，背板仍嵌墙 .002 不变，
    // 正面多出 .016 的实体厚度，远看不再像贴纸贴墙。
    block("shutter",sx,sy,.107,.358,height-rise,.068,m.shutterBody);
    // Raked slats read as separate louvers while only exposing their fronts.
    const slats:number[]=[], faces:number[]=[];
    for(let i=0;i<10;i++){
      const y=(i-5)*.098;
      slats.push(-.142,y,.034,.142,y,.034,-.142,y+.091,0,.142,y+.091,0);
      const k=i*4;
      faces.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    add("louvers",surface(slats,faces),sakura,sx,sy,.140);
  }
  if(!decor)return;
  // Small circular rosette carved into the pediment.
  const rosetteY=hh+.81;
  // The back of the moulding is embedded in the wall; only the outward
  // half is exposed. Each course rolls towards a raised face.
  const rim:number[]=[], ring:number[]=[];
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, k=i*3, j=(k+3)%48;
    for(const [radius,d] of [[.121,.071],[.148,.119],[.172,.071]] as const){
      rim.push(radius*Math.cos(a),radius*Math.sin(a),d);
    }
    ring.push(k,k+1,j,j,k+1,j+1,k+1,k+2,j+1,j+1,k+2,j+2);
  }
  add("roundel",surface(rim,ring),m.windowTrim,0,rosetteY,0);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    const petal=new T.OctahedronGeometry(1);
    petal.scale(.068,.039,.034);
    petal.rotateZ(a);
    add("petal",petal,m.windowTrim,.064*Math.cos(a),rosetteY+.064*Math.sin(a),.087);
  }
  // Keep blooms below the sightline and leave the sill clear inside.
  block("planter",0,-hh-.212,.17,1.58,.128,.204);
  block("lip",0,-hh-.152,.177,1.64,.044,.232,m.trim);
  block("foot",0,-hh-.261,.172,1.606,.038,.219);
  for(let i=0;i<9;i++){
    const x=(i-4)*.17, y=-hh-.104+.011*Math.sin(i*2);
    const green=surface([-.134,0,0,0,-.045,.05,.134,0,0,0,.045,-.045,0,.02,.07],
      [0,1,4,1,2,4,2,3,4,3,0,4]);
    add("foliage",green,i%2?m.mintLeaf:m.leaf,x,y-.015,.228);
    const bloom:number[]=[0,0,.047], petals:number[]=[];
    for(let j=0;j<10;j++){
      const a=.2*Math.PI*j+i, r=j%2?.058:.076;
      bloom.push(r*Math.cos(a),r*Math.sin(a)*.86,.011);
      petals.push(0,j+1,1+(j+1)%10);
    }
    const rose=faceted(bloom,petals);
    add("rose",rose,i%3===1?sakura:m.windowTrim,x,y,.266);
    add("rose_heart",new T.OctahedronGeometry(.028),i%3===1?m.shutterPink:m.trim,x,y+.004,.312);
  }
}
