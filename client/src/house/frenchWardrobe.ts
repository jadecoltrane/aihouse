import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";

type Palette=ReturnType<typeof createCollection>;

/** A freestanding ivory armoire; origin at floor center, front faces local +Z. */
export function buildFrenchWardrobe(p:Palette,{w,d,h}:{w:number;d:number;h:number}){
  const group=new T.Group();
  group.name="french_ivory_wardrobe";
  group.scale.set(w/.80,h/1.10,d/.37);
  const milk=p.linen, carving=p.cream;
  function put(geo:T.BufferGeometry,m:T.Material,x:number,y:number,z:number){
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.receiveShadow=true;group.add(o);return o;
  }
  function block(w0:number,h0:number,d0:number,x:number,y:number,z:number,m:T.Material){
    return put(new T.BoxGeometry(w0,h0,d0),m,x,y,z);
  }
  function profile(shape:T.Shape,thickness:number,m:T.Material,x:number,y:number,z:number){
    return put(new T.ExtrudeGeometry(shape,{depth:thickness,curveSegments:5,bevelEnabled:false}),m,x,y,z);
  }
  // Set the case back from the front moulding, with separate under-case toe space.
  block(.743,.902,.323,0,.527,-.013,milk);
  group.add(easedSlab(.80,.37,.039,.028,.003,milk,0,.101,0));
  group.add(easedSlab(.80,.37,.035,.027,.003,milk,0,1.012,0));
  const crown=new T.Shape();
  crown.moveTo(-.369,.993);crown.lineTo(-.369,1.014);
  crown.bezierCurveTo(-.243,1.014,-.151,1.100,0,1.100);
  crown.bezierCurveTo(.151,1.100,.243,1.014,.369,1.014);
  crown.lineTo(.369,.993);crown.closePath();
  profile(crown,.053,milk,0,0,.111).name="french_wardrobe_moulded_crown";
  for(const s of [-1,1]){
    const x=s*.174;
    block(.333,.835,.016,x,.535,.144,milk).name="french_wardrobe_door";
    const panel=new T.Shape();
    panel.moveTo(-.141,-.368);panel.lineTo(.141,-.368);panel.lineTo(.141,.238);
    panel.bezierCurveTo(.141,.312,.039,.337,0,.364);
    panel.bezierCurveTo(-.039,.337,-.141,.312,-.141,.238);panel.closePath();
    const recess=new T.Path();
    recess.moveTo(-.121,-.348);recess.lineTo(-.121,.231);
    recess.bezierCurveTo(-.121,.294,-.043,.315,0,.339);
    recess.bezierCurveTo(.043,.315,.121,.294,.121,.231);
    recess.lineTo(.121,-.348);recess.closePath();
    // Silk-lined door with a fan of ivory ribs rising from the lower rail.
    const lining=new T.Shape(recess.getPoints(8));
    profile(lining,.005,p.rose,x,.535,.150);
    panel.holes.push(recess);
    for(let i=-2;i<=2;i++){
      const ray=new T.Shape();
      const end=i*.052, high=.234-.022*Math.abs(i);
      ray.moveTo(-.005,-.229);ray.lineTo(end-.007,high);
      ray.lineTo(end+.007,high);ray.lineTo(.005,-.229);ray.closePath();
      profile(ray,.005,carving,x,.535,.155);
    }
    const seal=put(new T.SphereGeometry(.028,8,5),p.brass,x,.305,.161);
    seal.scale.set(1,1.34,.35);
    block(.236,.012,.007,x,.242,.158,p.brass);
    profile(panel,.008,carving,x,.535,.151).name="french_wardrobe_carved_panel";
    const handleX=s*.066;
    const handle=put(new T.CapsuleGeometry(.010,.048,3,8),p.brass,handleX,.494,.169);
    handle.name="french_wardrobe_champagne_pull";
    for(const z of [-.102,.102]){
      const leg=put(new T.CylinderGeometry(.021,.014,.065,7),milk,s*.326,.0325,z);
      leg.name="french_wardrobe_short_leg";
    }
  }
  return group;
}
