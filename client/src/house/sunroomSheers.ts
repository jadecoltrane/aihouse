import * as T from "three";
import { markBreathingCurtain } from "./indoorLife";
import { LAYOUT } from "./villaConfig";
import type { Materials } from "./materials";

/** Two short, hand-tied voile panels on the end posts only. The middle
 * three mullions and the entire eastern approach remain completely open. */
export function addSunroomSheers(parent:T.Group,m:Materials,height:number){
  const {cx,cz,rGlass}=LAYOUT.sunroom;
  const root=new T.Group();root.name="sunroom_end_post_sheers";
  const voile=m.curtainCream.clone();
  voile.color.setHex(0xfffcf5);voile.opacity=.40;voile.side=T.DoubleSide;
  voile.forceSinglePass=true;voile.transparent=true;voile.depthWrite=false;voile.vertexColors=false;
  voile.name="sunroom_ivory_voile";
  const top=height-.17,tie=.92,bottom=.226;
  for(const [id,edge,dir,outward,phase] of [
    ["south",Math.PI/2,1,"s",.83],["west",Math.PI,-1,"w",2.27],
  ] as const){
    const to=(offset:number,r:number)=>{
      const a=edge+dir*offset/rGlass;
      return [cx+Math.cos(a)*r,cz+Math.sin(a)*r] as const;
    };
    const rows=[[top,.054,.475],[top-.24,.066,.400],[top-.48,.098,.31],[1.59,.103,.218],
      [1.21,.110,.137],[tie,.120,.091],[.71,.12,.15],[.45,.115,.206],[bottom,.095,.304]] as const;
    const geo=new T.BufferGeometry(),p:number[]=[],uv:number[]=[],index:number[]=[];
    const segments=8;
    for(const [i,[y,offset,width]] of rows.entries())for(let j=0;j<=segments;j++){
      const f=j/segments,fold=Math.sin(f*5*Math.PI)*.027*(i===5?.30:1);
      const [x,z]=to(offset+width*f,rGlass-.112+fold);
      p.push(x,y,z);uv.push(f,i/(rows.length-1));
      if(i<rows.length-1&&j<segments){
        const a=i*(segments+1)+j,b=a+segments+1;
        if(dir>0)index.push(a,b,a+1,b,b+1,a+1);
        else index.push(a,a+1,b,b,a+1,b+1);
      }
    }
    geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();
    markBreathingCurtain(geo,outward,top,tie,bottom,phase);
    const sheer=new T.Mesh(geo,voile);sheer.name="sunroom_sheer_"+id;
    sheer.castShadow=false;sheer.receiveShadow=false;sheer.renderOrder=12;root.add(sheer);
    // Slim ceiling rail follows the first and last folds and slots into
    // the underside of the existing curved beam, not onto glass.
    for(const [u,v] of [[.05,.215],[.215,.375],[.375,.535]] as const){
      const [a,b]=to(u,rGlass-.112),[c,d]=to(v,rGlass-.112);
      const rail=new T.Mesh(new T.BoxGeometry(Math.hypot(c-a,d-b)+.004,.025,.028),m.trim);
      rail.position.set((a+c)/2,top+.013,(b+d)/2);
      rail.rotation.y=-Math.atan2(d-b,c-a);rail.castShadow=false;root.add(rail);
    }
    for(const u of [.082,.496]){
      const [x,z]=to(u,rGlass-.112);
      const hanger=new T.Mesh(new T.BoxGeometry(.021,.075,.021),m.trim);
      hanger.position.set(x,top+.044,z);hanger.castShadow=false;root.add(hanger);
    }
    const [tieX,tieZ]=to(.166,rGlass-.111);
    const tieMesh=new T.Mesh(new T.CylinderGeometry(.045,.045,.033,8),m.windowTrim);
    tieMesh.name="sunroom_sheer_tie_"+id;tieMesh.position.set(tieX,tie,tieZ);
    tieMesh.castShadow=false;tieMesh.receiveShadow=true;root.add(tieMesh);
    const [finX,finZ]=to(.166,rGlass-.157);
    const pearl=new T.Mesh(new T.SphereGeometry(.022,6,5),m.gold);
    pearl.position.set(finX,tie,finZ);pearl.castShadow=false;root.add(pearl);
  }
  parent.add(root);
  return root;
}
