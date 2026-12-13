import * as T from "three";
import type { Materials } from "./materials";
import { LAYOUT } from "./villaConfig";

type P=[number,number,number];

/** One closed, shallow ivory profile per exposed edge. The crown rises at
 * a ridge; the matching valance drops at the eaves. All parts stay in the
 * owning panel's material batches and disappear with it in cutaway mode. */
export function roofLace(g:T.Group,m:Materials,from:P,to:P,crown=false,depth=.043){
  const [x,y,z]=from,dx=to[0]-x,dy=to[1]-y,dz=to[2]-z;
  const length=Math.hypot(dx,dz),n=Math.round(Math.hypot(length,dy)/.31);
  const profile=new T.Shape();
  const up=crown?1:-1,base=crown?-.035:.012;
  const point=(t:number,h:number)=>profile.lineTo(length*t,dy*t+up*h);
  profile.moveTo(0,base);
  point(0,.041);
  for(let j=0;j<n;j++){
    point((j+.24)/n,.076);
    point((j+.50)/n,.086);
    point((j+.76)/n,.076);
    point((j+1)/n,.041);
    const u=(j+.5)/n;
    const jewel=new T.Mesh(new T.OctahedronGeometry(.032),m.windowTrim);
    jewel.name="roof_porcelain_pearl";
    jewel.position.set(x+u*dx,y+u*dy+up*.086,z+u*dz);
    g.add(jewel);
  }
  profile.lineTo(length,dy+base);
  profile.closePath();
  const geo=new T.ExtrudeGeometry(profile,{depth,bevelEnabled:false});
  geo.translate(0,0,-depth/2).rotateY(-Math.atan2(dz,dx)).translate(x,y,z);
  const trim=new T.Mesh(geo,m.windowTrim); // 檐口/脊花边统一纯白 #FFFFFF
  trim.name=crown?"ridge_lace":"eave_lace";
  g.add(trim);
}

/** Decorative chimney, not a roof penetration. Both the skirt and shaft
 * meet the finished sloping tile face without reaching the attic lining. */
export function addChimney(g:T.Group,m:Materials,pitch:number){
  const x=2.37,z=-1.40;
  const tile=(u:number)=>LAYOUT.ridgeY-(u-LAYOUT.ridgeX)*Math.tan(pitch)+.05/Math.cos(pitch);
  const bottom=tile(x);
  function course(w:number,d:number,lo:number,hi:number,rakedBase=false,rakedTop=false){
    const geo=new T.BoxGeometry(w,hi-lo,d);
    const p=geo.getAttribute("position");
    for(let i=0;i<p.count;i++){
      const top=p.getY(i)>0;
      if(top?rakedTop:rakedBase)p.setY(i,p.getY(i)+tile(x+p.getX(i))-bottom);
    }
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,m.trim);
    mesh.name="chimney_moulding";
    mesh.position.set(x,(lo+hi)/2,z);
    g.add(mesh);
  }
  course(.375,.409,bottom-.018,bottom+.044,true,true);
  course(.286,.324,bottom+.027,8.217,true);
  course(.333,.361,8.128,8.174);
  course(.366,.406,8.206,8.263);
  course(.281,.325,8.249,8.337);
  course(.414,.452,8.324,8.382);
  course(.337,.371,8.367,8.409);
}
