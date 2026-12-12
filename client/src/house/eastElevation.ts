import * as T from "three";
import { box, type Materials } from "./materials";
import { WINDOWS } from "./villaConfig";

type P=[number,number,number];

// Very shallow, outward-facing folded surfaces on solid backing. Reuse the
// villa's vertex-colour buckets instead of a texture or a draw per blossom.
function relief(g:T.Group, m:Materials){
  const bins=new Map<T.Material,number[]>();
  function tri(mat:T.Material,a:P,b:P,c:P){
    let out=bins.get(mat); if(!out){out=[];bins.set(mat,out);}
    out.push(...a,...b,...c);
  }
  function quad(mat:T.Material,a:P,b:P,c:P,d:P){tri(mat,a,b,c);tri(mat,c,d,a);}
  function rose(x:number,y:number,z:number,r:number,mat:T.Material,angle:number){
    const p=(i:number,scale:number,depth:number):P=>{
      const t=angle+i*Math.PI/5;
      return [x+depth*r,y+r*scale*Math.cos(t),z+r*scale*Math.sin(t)];
    };
    for(let i=0;i<10;i++){
      const rim=(j:number)=>p(j,j%2?.81:1,j%2?.09:.24);
      tri(mat,[x+.42*r,y,z],rim(i),rim(i+1));
    }
    for(let j=0;j<4;j++)tri(mat===m.awningPink?m.shutterPink:m.fence,
      [x+.6*r,y,z],p(j*2.5,.46,.32),p((j+1)*2.5,.46,.32));
  }
  function leaf(x:number,y:number,z:number,h:number,w:number,mat:T.Material){
    const a:P=[x,y,z],b:P=[x+.013,y+h,z+w];
    const l:P=[x+.025,y+h*.45+w*.29,z+w*.45-h*.29],r:P=[x+.021,y+h*.45-w*.29,z+w*.45+h*.29];
    quad(mat,a,l,b,r);
  }
  function finish(){
    for(const [mat,p] of bins){
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
      geo.setAttribute("uv",new T.BufferAttribute(new Float32Array(p.length/3*2),2));
      geo.computeVertexNormals();
      const o=new T.Mesh(geo,mat);o.receiveShadow=true;g.add(o);
    }
  }
  return {rose,leaf,tri,quad,finish};
}

function roses(m:Materials,id:string,z:number,y:number){
  const g=new T.Group();g.name="facade_box_"+id;g.position.set(3.6,y,z);
  for(const side of [-1,1])g.add(box(.182,.099,.057,m.stoneCap,.163,-.307,side*.348,false));
  g.add(box(.183,.107,1.01,m.windowTrim,.196,-.217,0,false));
  g.add(box(.207,.032,1.05,m.fence,.196,-.156,0,false));
  g.add(box(.021,.019,1.02,m.brassMatte,.315,-.231,0,false));
  for(const u of [-.48,0,.48])g.add(box(.027,.116,.024,m.fence,.301,-.214,u,false));
  const a=relief(g,m);
  for(let i=0;i<13;i++){
    const u=(i-6)*.075,h=-.107+.015*Math.sin(i*1.8+z);
    for(const s of [-1,1])a.leaf(.275,-.15,u,.074,.078*s,s===1?m.leaf:m.mintLeaf);
    a.rose(.311,h,u,.058+.005*Math.cos(i),i%3===1?m.fence:i%3?m.shutterPink:m.awningPink,i);
  }
  for(const u of [-.39,-.14,.215,.407]){
    for(let j=0;j<4;j++){
      const side=j%2?-1:1;
      a.leaf(.316,-.135-j*.05,u,-.086,.053*side,j%3?m.leaf:m.mintLeaf);
    }
    a.rose(.334,-.205,u-.021,.042,u>0?m.shutterPink:m.fence,u*5);
  }
  a.finish();return g;
}

export function dressEast(g:T.Group,m:Materials,wall:"e1"|"e2",floor:number){
  const a=relief(g,m);
  const sakura=new T.MeshStandardMaterial({color:0xffcdd8,roughness:.83});
  for(const w of WINDOWS.filter(w=>w.wall===wall)){
    const y=w.sillY-floor,z=w.center,r=w.width/2, rise=w.height-r;
    // The recessed sash and cross have already been fitted by dressWindow.
    g.add(box(.07,.119,.117,m.windowTrim,3.735,y+w.height+.027,z,false));
    for(const s of [-1,1]){
      g.add(box(.02,.018,r-.038,m.windowTrim,3.590,y+rise*.51,z+s*(r-.022)/2,false));
      const c=z+s*(r+.235), h=rise+.088;
      g.add(box(.062,h,.31,m.shutterPink,3.706,y+.047+h/2,c,false));
      for(let i=0;i<7;i++){
        const low=y+.10+i*(h-.1)/7, high=low+(h-.1)/7-.016;
        a.quad(sakura,[3.776,low,c-.12],[3.739,high,c-.12],[3.739,high,c+.12],[3.776,low,c+.12]);
      }
      g.add(box(.074,.065,.10,m.windowTrim,3.732,y+rise,z+s*(r+.025),false));
    }
    if(wall==="e2")g.add(roses(m,w.id,z,y));
    // Single café awning on the tea side. The hem is above the spring line.
    if(wall==="e1"&&z<0){
      for(let i=0;i<9;i++){
        const l=z-.81+i*.18,b=l+.18,mat=i%2?m.fence:m.awningPink;
        const top=y+w.height+.197,edge=top-.161;
        a.quad(mat,[3.675,top,l],[3.675,top,b],[4.07,edge,b],[4.07,edge,l]);
        a.quad(mat,[4.07,edge-.063,l],[4.07,edge,l],[4.07,edge,b],[4.07,edge-.063,b]);
        for(let k=0;k<5;k++){
          const pt=(j:number):P=>[4.07,edge-.063-.064*Math.sin(j*Math.PI/5),l+.09-.09*Math.cos(j*Math.PI/5)];
          a.tri(mat,[4.07,edge-.063,l+.09],pt(k+1),pt(k));
        }
      }
    }
  }
  for(const z of [-2.745,2.745]){
    const start=wall==="e1"?0:.05, end=wall==="e1"?2.518:2.55;
    g.add(box(.068,end-start-.18,.122,m.fence,3.709,(start+end)/2,z,false));
    for(const y of [start+.045,end-.045])g.add(box(.109,.09,.201,m.windowTrim,3.7295,y,z,false));
  }
  a.finish();
}

export function teaRoseTrellis(parent:T.Group,m:Materials){
  const g=new T.Group();g.name="east_tea_rose_trellis";g.position.set(3.675,0,-4);parent.add(g);
  const a=relief(g,m);
  for(const z of [-.44,-.22,0,.22,.44])g.add(box(.036,1.72,.029,m.fence,.018,1.08,z,false));
  for(let j=0;j<8;j++)g.add(box(.025,.026,.975,m.windowTrim,.0485,.296+j*.225,0,false));
  for(const side of [-1,1]){
    let last=side*.361,base=.273;
    for(let i=0;i<13;i++){
      const u=side*(.332+.077*Math.sin(i*1.15+side)+Math.min(0,8-i)*.070),h=.332+i*.121;
      a.quad(m.leaf,[.062,base,last-.015],[.062,h,u-.015],[.062,h,u+.015],[.062,base,last+.015]);
      for(const s of [-1,1])a.leaf(.065,h,u,.068+.069*Math.cos(i*.7+s),(.09+.06*Math.cos(i*1.5))*s,s===side?m.leaf:m.mintLeaf);
      if((i+side)%3!==0)a.rose(.095,h+.032,u+.04*Math.cos(i),.074+.024*Math.cos(i*1.6),i%4===0?m.shutterPink:m.awningPink,i+side);
      last=u;base=h;
    }
  }
  // A tapered brass cap above the existing warm diffuser, no second light.
  const cap=new T.Mesh(new T.ConeGeometry(.117,.093,8,1,true),m.gold);
  cap.scale.x=.63;cap.position.set(.075,2.4115,0);g.add(cap);
  a.finish();
}
