import * as T from "three";
import type { Materials } from "./materials";
import { FLOOR_Y, LAYOUT } from "./villaConfig";

type P=[number,number,number];
const {cx,cz,rGlass}=LAYOUT.sunroom;
const tau=2*Math.PI, sin=Math.sin, cos=Math.cos;
const angle=(i:number)=>Math.PI/2+i*Math.PI/8;
const place=(a:number,d:number,r:number,y:number):P=>[cx+cos(a)*r-sin(a)*d,y,cz+sin(a)*r+cos(a)*d];

/** Local 1F coordinates. Use ordinary opaque materials already in each batch. */
function florist(g:T.Group,m:Materials){
  function part(geo:T.BufferGeometry,mat:T.Material){
    g.add(new T.Mesh(geo,mat));
  }
  function stem(from:P,to:P,r:number,mat:T.Material){
    const p=new T.Vector3(...from),q=new T.Vector3(...to);
    const axis=new T.Vector3().subVectors(q,p);
    const shape=new T.CylinderGeometry(r,r,axis.length(),3,1,true);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    part(shape.translate(...p.lerp(q,.5).toArray()),mat);
  }
  function fold(points:P[],mat:T.Material){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(points.flat(),3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(points.length*2),2));
    geo.computeVertexNormals();
    part(geo,mat);
  }
  function leaf([x,y,z]:P,a:number,r:number,lift:number){
    const point=(d:number,t:number,h:number):P=>[x+d*cos(a)-t*sin(a),y+h,z+d*sin(a)+t*cos(a)];
    const p:P=[x,y,z], left=point(.48*r,-.31*r,.47*lift),right=point(.48*r,.31*r,.47*lift);
    const tip=point(r,0,lift),peak=point(.55*r,0,.5*lift+.045);
    fold([p,right,peak,right,tip,peak,tip,left,peak,left,p,peak],m.leaf);
  }
  function rose([x,y,z]:P,a:number,r:number){
    // Five overlapping, pinched lobes around a deeper pink centre.
    const point=(u:number,d:number,h:number):P=>[x+r*(h*cos(a)-d*sin(u)*sin(a)),y+r*d*cos(u),z+r*(h*sin(a)+d*sin(u)*cos(a))];
    const petals:P[]=[];
    for(let j=0;j<5;j++){
      const u=j*tau/5;
      const A=point(u-.65,.795,.22),B=point(u,1,.47),C=point(u+.65,.795,.22);
      petals.push(A,B,[x,y,z],B,C,[x,y,z]);
    }
    fold(petals,m.shutterPink);
    part(new T.OctahedronGeometry(.43*r).translate(...point(0,0,.29)),m.pinkDoor);
  }
  return {part,stem,fold,leaf,rose};
}

function climberPoint(i:number,j:number){
  const u=sin(j*1.16+i*.87);
  return place(angle(i),.072*u,rGlass+.121-.048*u*u,.12+.216*j);
}

// Attach bulbs to the actual segmented stems, not a separate straight row.
export function climberLight(i:number,y:number):P{
  const t=(y-FLOOR_Y.f1-.12)/.216,j=Math.floor(t);
  const a=climberPoint(i,j),b=climberPoint(i,j+1);
  return [T.MathUtils.lerp(a[0],b[0],t-j)+.015*cos(angle(i)),y,
    T.MathUtils.lerp(a[2],b[2],t-j)+.015*sin(angle(i))];
}

export function addSunroomClimbers(g:T.Group,m:Materials){
  const {stem,leaf,rose}=florist(g,m);
  for(let i=0;i<5;i++){
    const a=angle(i);
    // Winding only on the outward half of the posts, clear of the curved glazing.
    const twig=(j:number)=>climberPoint(i,j);
    stem(place(a,0,rGlass+.11,0),twig(0),.013,m.leaf);
    for(let j=0;j<=10;j++){
      if(j)stem(twig(j-1),twig(j),.012,m.leaf);
      const side=(i+j)%2?1:-1;
      leaf(twig(j),a+side*1.34,.141,.088);
      if((j+i)%4===1){
        const p=twig(j);
        rose(p,a,.081);
        leaf(p,a-side*1.03,.123,-.058);
      }
    }
  }
}

/** Slab-mounted details disappear together with the other 1F pendants. */
export function addSunroomCanopy(g:T.Group,m:Materials,top:number){
  const {part,stem,fold,leaf,rose}=florist(g,m);
  for(const i of [.87,3.09]){
    const [x,y,z]=place(angle(i),0,1.94,top-.36);
    for(let j=0;j<3;j++){
      const a=j*tau/3;
      stem([x,top,z],[x+.119*cos(a),y,z+.119*sin(a)],.008,m.brassMatte);
    }
    part(new T.CylinderGeometry(.131,.065,.109,8).translate(x,y-.053,z),m.wood);
    part(new T.CylinderGeometry(.137,.137,.026,8,1,true).translate(x,y,z),m.brassMatte);
    part(new T.OctahedronGeometry(1).scale(.136,.069,.136).translate(x,y,z),m.leaf);
    for(let j=0;j<7;j++){
      const a=j*tau/7;
      leaf([x+.032*cos(a),y+.035,z+.032*sin(a)],a,.19,j%2?.038:-.132);
      if(j===2||j===4)rose([x+.12*cos(a),y+.075,z+.12*sin(a)],a,.064);
    }
  }
  const x=-1.97,z=1.65,y=top-.398;
  stem([x,top,z],[x,y,z],.015,m.brassMatte);
  part(new T.CylinderGeometry(.08,.047,.056,8).translate(x,top-.028,z),m.brassMatte);
  part(new T.IcosahedronGeometry(.112).scale(1,1.16,1).translate(x,y-.093,z),m.lampWarm);
  for(let i=0;i<7;i++){
    const a=i*tau/7;
    const edge=(t:number,r:number,d:number):P=>[x+r*cos(a+t),y+d,z+r*sin(a+t)];
    const A=edge(0,0,.022),B=edge(-.47,.164,-.065),C=edge(0,.236,-.123),D=edge(.47,.164,-.065),E=edge(0,.14,-.013);
    fold([A,E,B,B,E,C,C,E,D,D,E,A,A,B,C,A,C,D],m.shutterPink);
    part(new T.OctahedronGeometry(.023).scale(1,1.65,1).translate(...edge(0,.222,-.141)),m.lampWarm);
  }
}
