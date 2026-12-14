import * as T from "three";
import type { Materials } from "./materials";

type P=[number,number,number];
const tau=2*Math.PI, sin=Math.sin, cos=Math.cos;

/** Local 1F coordinates. Use ordinary opaque materials already in each batch. */
function florist(g:T.Group){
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
  return {part,stem,fold};
}

/** Slab-mounted details disappear together with the other 1F pendants. */
export function addSunroomCanopy(g:T.Group,m:Materials,top:number){
  const {part,stem,fold}=florist(g);
  const x=-1.97,z=1.65,y=top-.398;
  // Existing canopy bulb is a gentler third main source. Capture its authored
  // world position before the slab/furniture batch removes child groups.
  const lightAnchor=new T.Object3D();lightAnchor.name="sunroom_main_lamp_anchor";
  lightAnchor.position.set(x,y-.093,z);
  lightAnchor.userData.roomLamp={y:0,range:3.55,power:1.02,kind:"pendant",priority:8,main:true};
  g.add(lightAnchor);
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
