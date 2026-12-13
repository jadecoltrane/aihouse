import * as T from "three";
import {box,type Materials} from "./materials";

// Relief is mounted to the same cutaway support as the hanging fixtures.
// All heights are measured down from the plaster, clear of the lift shaft.
export function ceilingPanels(parent:T.Group,m:Materials,y:number,upper=false){
  const panels:[number,number,number,number][]=upper
    ? [[.39,3.37,-1.14,2.66],[1.56,3.37,-2.65,-1.29]]
    : [[-3.35,-1.29,-2.65,.24],[-1.09,1.35,-1.14,1.04],
       [1.55,3.36,-2.65,1.04],[-1.08,3.36,1.25,2.66],[-1.08,.25,-2.65,-1.35]];
  for(const [l,r,n,s] of panels){
    const x=(l+r)/2,z=(n+s)/2;
    for(const [gap,w,h,mat] of [[0,.065,.041,m.windowTrim],[.104,.018,.021,m.brassMatte]] as const){
      const width=r-l-2*gap,depth=s-n-2*gap;
      for(const sign of [-1,1]){
        parent.add(box(width,h,w,mat,x,y-h/2,z+sign*(depth-w)/2,false));
        parent.add(box(w,h,depth-2*w,mat,x+sign*(width-w)/2,y-h/2,z,false));
      }
    }
  }
}

export function ceilingRose(parent:T.Group,m:Materials,x:number,y:number,z:number){
  const g=new T.Group();g.name="plaster_ceiling_rose";g.position.set(x,y,z);parent.add(g);
  // Lathed profile leaves the centre open for the pendant's brass canopy.
  const profile:[number,number][]=[[.05,-.024],[.09,-.034],[.12,-.026],[.17,-.014],
    [.212,-.031],[.233,-.031],[.25,0]];
  g.add(new T.Mesh(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),24),m.windowTrim));
  const rim=new T.Mesh(new T.RingGeometry(.263,.28,32),m.brassMatte);
  rim.rotation.x=Math.PI/2;rim.position.y=-.009;g.add(rim);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5;
    const leaf=new T.Mesh(new T.OctahedronGeometry(1),m.trim);
    leaf.scale.set(.031,.014,.063);leaf.rotation.y=a;
    leaf.position.set(.143*Math.sin(a),-.025,.143*Math.cos(a));g.add(leaf);
  }
}
