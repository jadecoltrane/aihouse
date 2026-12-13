import * as T from "three";
import {easedSlab} from "./diningDesign";
import {box,type Materials} from "./materials";
import { DINING_ENTRY_CONSOLE } from "./firstFloorLayout";

/** Low, open-legged divider kept west of the doorway-to-table arrival lane. */
export function buildDiningEntryConsole(m:Materials){
  const {x,z,w,d,h}=DINING_ENTRY_CONSOLE;
  const group=new T.Group();
  group.name="french_dining_entry_console";
  group.position.set(x,0,z);
  const top=easedSlab(w,d,.028,.044,.004,m.windowTrim,0,h,0);
  top.name="french_dining_entry_console_top";top.castShadow=false;
  group.add(top);
  const trim=easedSlab(w-.025,d-.016,.012,.035,.002,m.trim,0,h-.027,0);
  trim.castShadow=false;group.add(trim);
  for(const zSide of [-1,1]){
    const skirt=box(w-.108,.036,.013,m.trim,0,h-.053,zSide*(d/2-.029),false);
    group.add(skirt,box(w-.152,.006,.013,m.windowTrim,0,h-.062,zSide*(d/2-.024),false));
    for(const xSide of [-1,1]){
      const x0=xSide*(w/2-.061), z0=zSide*(d/2-.034);
      const path=new T.CatmullRomCurve3([
        new T.Vector3(x0+xSide*.016,.010,z0+zSide*.003),
        new T.Vector3(x0+xSide*.006,.08,z0),
        new T.Vector3(x0-xSide*.015,.201,z0-zSide*.008),
        new T.Vector3(x0+xSide*.010,h-.093,z0),
        new T.Vector3(x0,h-.032,z0),
      ]);
      const leg=new T.Mesh(new T.TubeGeometry(path,9,.0105,6,false),m.windowTrim);
      leg.name="french_dining_entry_console_leg";leg.receiveShadow=true;
      group.add(leg,box(.025,.012,.020,m.trim,x0+xSide*.016,.006,z0,false));
    }
  }
  // One small rose posy. The open frame and low bouquet keep sightlines clear.
  const posy=new T.Group();posy.name="french_console_roses";posy.position.set(-.112,h,0);group.add(posy);
  const add=(geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number)=>{
    const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);posy.add(mesh);return mesh;
  };
  const vase=add(new T.LatheGeometry([[0,0],[.025,0],[.032,.013],[.030,.028],[.019,.050],
    [.015,.063],[.021,.069],[.022,.073],[.016,.073]].map(([r,y])=>new T.Vector2(r,y)),14),m.windowTrim,0,0,0);
  vase.name="french_console_cream_bud_vase";
  for(const [i,x,z,y] of [[0,-.032,-.004,.139],[1,.006,-.021,.157],[2,.029,.002,.132],[3,-.002,.022,.121]] as const){
    const start=new T.Vector3(0,.059,0),end=new T.Vector3(x,y-.006,z);
    const stem=add(new T.CylinderGeometry(.0028,.0031,start.distanceTo(end),5),m.leaf,(start.x+x)/2,(start.y+end.y)/2,z/2);
    stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
    for(let p=0;p<5;p++){
      const angle=(p+i*.36)*Math.PI*2/5;
      const petal=add(new T.SphereGeometry(.011,6,4),p%3===0?m.windowTrim:m.shutterPink,
        x+.010*Math.cos(angle),y+.003*(p%2),z+.010*Math.sin(angle));
      petal.scale.set(1.06,.73,.84);petal.rotation.y=-angle;
    }
    add(new T.SphereGeometry(.009,6,4),m.shutterPink,x,y+.005,z).scale.y=.69;
    const leaf=add(new T.SphereGeometry(.009,6,4),m.leaf,x*.78+.012,y-.03,z*.72);
    leaf.scale.set(1.7,.25,.65);leaf.rotation.z=.46*(i%2===0?1:-1);
  }
  return group;
}
