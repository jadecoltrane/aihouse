import * as T from "three";
import { box, type Materials } from "./materials";
import { LAYOUT } from "./villaConfig";

type Pt = [number, number];

/** A low limestone dado with a pair of inward-rolling scrolls in each bay.
 * Coordinates for the four corners, the two gate posts and the leaves stay
 * in courtyard.ts. Nothing here crosses the opening or changes its swing. */
export function parterreFence(m: Materials) {
  const fence = new T.Group();
  fence.name = "parterre_fence";
  const f = LAYOUT.fence;
  const cream = new T.MeshStandardMaterial({color:0xf1dccb,roughness:.88});
  const iron = new T.MeshStandardMaterial({color:0xfffaf0,roughness:.69,side:T.DoubleSide});
  const scrolls:number[] = [];
  // Centreline in half-bay widths and metres above lawn. The crown just
  // meets the underside of the rail. The lower tip keys into the coping.
  const curl:Pt[] = [
    [.019,.346],[.22,.399],[.51,.442],[.674,.495],[.70,.548],[.636,.603],
    [.494,.645],[.324,.653],[.178,.634],[.095,.589],[.112,.545],[.206,.523],
    [.296,.529],[.339,.553],
  ];
  function run(x:number,z:number,length:number,alongX:boolean,bays:number) {
    const point=(u:number,y:number,d=0):[number,number,number]=>alongX?[x+u,y,z+d]:[x+d,y,z+u];
    function stone(u:number,y:number,w:number,h:number,d:number,mat:T.Material,depth=0) {
      fence.add(box(alongX?w:d,h,alongX?d:w,mat,...point(u,y,depth),false));
    }
    const span=length/bays;
    for(let i=1;i<bays;i++){
      const u=i*span;
      stone(u,.38,.155,.76,.155,m.fence);
      stone(u,.785,.216,.05,.216,m.trim);
      stone(u,.829,.158,.038,.158,cream);
      const bud=new T.Mesh(new T.OctahedronGeometry(.074).scale(.85,1.35,.85),m.fence);
      bud.position.set(...point(u,.908));fence.add(bud);
    }
    for(let i=0;i<bays;i++){
      const a=i*span+(i===0?.09:.0775), b=(i+1)*span-(i===bays-1?.09:.0775);
      const mid=(a+b)/2, w=b-a;
      stone(mid,.183,w,.266,.09,cream);
      stone(mid,.041,w,.082,.126,m.stoneCap);
      stone(mid,.331,w,.05,.128,m.fence);
      stone(mid,.684,w,.052,.063,m.fence);
      const count=Math.round(w/.81), pitch=w/count;
      for(let j=0;j<count;j++){
        const center=a+(j+.5)*pitch;
        if(j)stone(a+j*pitch,.507,.031,.302,.033,m.fence);
        for(const side of [-1,1]){
          // Narrow shadow reveal, panelled on both the street and garden face.
          stone(center,.194,pitch-.066,.178,.027,m.fence,.0585*side);
          const path=curl.map(([u,y])=>[center+side*u*pitch/2,y] as Pt);
          let previous:[number[],number[]]|undefined;
          for(let k=0;k<path.length;k++){
            const [u,y]=path[k]!;
            const l=path[Math.max(k-1,0)]!, r=path[Math.min(k+1,path.length-1)]!;
            const du=r[0]-l[0], dy=r[1]-l[1], scale=(k===path.length-1?.009:.014)/Math.hypot(du,dy);
            const p=point(u-dy*scale,y+du*scale), q=point(u+dy*scale,y-du*scale);
            if(previous)scrolls.push(...previous[0],...previous[1],...p,...p,...previous[1],...q);
            previous=[p,q];
          }
        }
      }
    }
  }
  // North fence split around rear pergola gate (x -2.50..-1.10) connecting to coastal rose walk.
  run(f.x0,f.z0,-2.50-f.x0,true,2);
  run(-1.10,f.z0,f.x1-(-1.10),true,2);
  // South front fence split around main entrance gate (x -0.05..1.15).
  run(f.x0,f.z1,-.05-f.x0,true,2);
  run(1.15,f.z1,f.x1-1.15,true,2);
  // West fence continuous.
  run(f.x0,f.z0,f.z1-f.z0,false,4);
  // East fence split around side pool gate (z 1.65..3.10) connecting courtyard directly to pool terrace.
  run(f.x1,f.z0,1.65-f.z0,false,3);
  run(f.x1,3.10,f.z1-3.10,false,2);
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(scrolls,3));
  geo.computeVertexNormals();
  const metal=new T.Mesh(geo,iron);metal.receiveShadow=true;
  metal.name="ivory_scrollwork";fence.add(metal);
  return fence;
}
