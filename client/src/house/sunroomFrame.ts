import * as T from "three";
import type { Materials } from "./materials";
import { LAYOUT } from "./villaConfig";

const {cx,cz,rGlass}=LAYOUT.sunroom;
const nBay=4, segments=8, start=Math.PI/2, span=Math.PI/2;
const point=(u:number,y:number,r:number)=>new T.Vector3(cx+r*Math.cos(start+u*span),y,cz+r*Math.sin(start+u*span));

/** Tracks the terrace arc. All framing is below the terrace's finished floor. */
export function addSunroomFrame(g:T.Group,m:Materials,H:number){
  function add(name:string,shape:T.BufferGeometry,material:T.Material){
    const mesh=new T.Mesh(shape,material);mesh.name=name;mesh.receiveShadow=true;g.add(mesh);return mesh;
  }
  function bead(u:number,y:number,r:number){
    const p=point(u,y,r);
    add("sunroom_cornice_relief",new T.SphereGeometry(1,5,3).scale(.023,.024,.014).rotateY(-(start+u*span)-Math.PI/2).translate(p.x,p.y,p.z),m.windowTrim);
  }
  // Profiles are swept on one quarter-circle, as opposed to boxes overlapping
  // the seam. Different radii create a clean sill, fillet and projecting lip.
  function sweep(name:string,profile:[number,number][],height:(u:number)=>number,u0=0,u1=1,steps=24,mat=m.windowTrim){
    const xyz:number[]=[];
    function p(i:number,j:number){
      const u=T.MathUtils.lerp(u0,u1,i/steps);
      const [r,y]=profile[j]!;
      return point(u,height(u)+y,r).toArray();
    }
    for(let i=0;i<steps;i++)for(let j=0;j<profile.length;j++){
      const k=(j+1)%profile.length;
      xyz.push(...p(i,j),...p(i+1,j),...p(i+1,k),...p(i,j),...p(i+1,k),...p(i,k));
    }
    for(const i of [0,steps])for(let j=1;j<profile.length-1;j++){
      const pair=i===0?[j,j+1]:[j+1,j];xyz.push(...p(i,0),...p(i,pair[0]!),...p(i,pair[1]!));
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute("position",new T.Float32BufferAttribute(xyz,3));geometry.setAttribute("uv",new T.BufferAttribute(new Float32Array(xyz.length/3*2),2));geometry.computeVertexNormals();
    add(name,geometry,mat);
  }
  const upper=H-.109, glazeR=rGlass-.026;
  const glass=add("sunroom_clear_arc",new T.CylinderGeometry(glazeR,glazeR,upper-.054,nBay*segments,1,true,Math.PI*1.5,span),m.glass);
  glass.position.set(cx,(upper+.054)/2,cz);
  glass.renderOrder=10;

  sweep("sunroom_continuous_foot",[[rGlass-.057,.005],[rGlass-.057,.055],[rGlass+.012,.055],[rGlass+.022,.03],[rGlass+.022,.005]],()=>0);
  const topProfile:[number,number][]=[
    [rGlass-.068,-.112],[rGlass-.068,.013],[rGlass+.012,.013],[rGlass+.035,-.002],[rGlass+.036,-.023],
    [rGlass+.007,-.04],[rGlass+.009,-.071],[rGlass-.007,-.078],[rGlass+.010,-.094],[rGlass+.010,-.112],
  ];
  sweep("sunroom_ivory_relief_cornice",topProfile,()=>upper,0,1,24);
  for(let j=1;j<16;j++)bead(j/16,upper-.064,rGlass+.009);

  const spring=upper-.492;
  for(let i=0;i<=nBay;i++){
    const u=i/nBay, a=start+u*span;
    const p=point(u,(spring+.055)/2,glazeR);
    const post=add("sunroom_slim_mullion",new T.BoxGeometry(.053,spring-.055,.071),m.windowTrim);
    post.rotation.y=-a-Math.PI/2;
    post.position.copy(p);
    // 弧柱不受影（主人 2026-12-14 定）：檐影不再把白柱切成黑灰一截；
    // 投影本就关（Mesh 默认 false），这里只补受影。
    post.receiveShadow=false;
    const cap=point(u,spring+.007,glazeR);
    const capital=add("sunroom_mullion_cap",new T.BoxGeometry(.079,.063,.087),m.windowTrim);
    capital.rotation.y=post.rotation.y;
    capital.position.copy(cap);
    capital.receiveShadow=false;
  }
  for(let i=0;i<nBay;i++){
    const u0=i/nBay,u1=(i+1)/nBay;
    const arch=(u:number)=>spring+.407*Math.sqrt(Math.max(0,1-(2*(u-u0)/(u1-u0)-1)**2));
    sweep("sunroom_french_arch",[[glazeR-.035,-.022],[glazeR-.035,.027],[glazeR+.031,.027],[glazeR+.047,.015],[glazeR+.047,-.010],[glazeR+.031,-.022]],arch,u0,u1,segments+2,m.windowTrim);
    for(const u of i===0?[u0,u1]:[u1]){
      const middle=(upper+spring)/2, p=point(u,middle,glazeR-.001);
      const above=add("sunroom_glass_transom_post",new T.BoxGeometry(.033,upper-spring,.044),m.windowTrim);
      above.rotation.y=-(start+u*span)-Math.PI/2;above.position.copy(p);
      above.receiveShadow=false;
    }
    const key=point((u0+u1)/2,spring+.418,rGlass-.006);
    const detail=add("sunroom_arch_keystone",new T.BoxGeometry(.069,.069,.033),m.windowTrim);
    detail.rotation.y=-(start+(u0+u1)/2*span)-Math.PI/2; detail.position.copy(key);
  }
}
