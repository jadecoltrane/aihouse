import * as T from "three";
import { box, type Materials } from "./materials";

/** One folded profile follows the front and right slab. Its corner is truly
 * mitred, rather than two overlapping boxes with coplanar caps. */
export function frontRightBelt(m: Materials) {
  // [height above slab group origin, projection from the wall].
  const profile = [
    [.089, 0], [.089, .042], [.103, .042], [.114, .066],
    [.146, .066], [.150, .073], [.167, .073], [.167, 0],
  ] as const;
  const geo = new T.BufferGeometry();
  const pts: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [y, d] of profile) {
    for (const [x,z] of [[-1.20,2.971+d],[3.671+d,2.971+d],[3.671+d,-3.03]]) {
      pts.push(x!,y,z!);uv.push(x!,z!);
    }
  }
  const ring = profile.length;
  for (let i=0;i<ring;i++) {
    const n=(i+1)%ring;
    for (let j=0;j<2;j++) {
      const a=i*3+j,b=a+1,c=n*3+j,d=c+1;
      indices.push(a,b,d,a,d,c);
    }
  }
  const caps=T.ShapeUtils.triangulateShape(profile.map(([y,d])=>new T.Vector2(d,y)),[]);
  for(const [a,b,c] of caps){
    indices.push(a!*3,b!*3,c!*3,c!*3+2,b!*3+2,a!*3+2);
  }
  // Non-indexed: maintain the clean little shadow breaks on the chamfers.
  geo.setAttribute("position",new T.Float32BufferAttribute(pts,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const flat=geo.toNonIndexed();
  geo.dispose();flat.computeVertexNormals();
  const out=new T.Mesh(flat,m.windowTrim);
  out.castShadow=false;out.receiveShadow=true;out.name="facade_front_east_belt";
  return out;
}

type Pt=[number,number,number];
type Batches=Map<T.Material,number[]>;
const tip=(p:Pt,a:number,r:number,h=0):Pt=>[p[0]+Math.cos(a)*r,p[1]+h,p[2]+Math.sin(a)*r];
function tri(b:Batches,mat:T.Material,a:Pt,c:Pt,d:Pt){
  let q=b.get(mat);if(!q){q=[];b.set(mat,q);}
  q.push(...a,...c,...d);
}
function petal(b:Batches,mat:T.Material,root:Pt,angle:number,reach:number,height:number,w:number){
  const end=tip(root,angle,reach,height), mid=tip(root,angle,reach*.52,height*.65);
  const l=tip(mid,angle+Math.PI/2,w),r=tip(mid,angle-Math.PI/2,w);
  const crest:Pt=[mid[0],mid[1]+w*.46,mid[2]];
  for(const [a,c] of [[root,l],[l,end],[end,r],[r,root]] as [Pt,Pt][]){
    tri(b,mat,a,c,crest);tri(b,mat,c,a,mid);
  }
}
function bloom(b:Batches,mat:T.Material,center:Pt,r:number,spin:number,n=4){
  for(let i=0;i<n;i++)petal(b,mat,center,spin+i*2*Math.PI/n,r,r*.34,r*(n===4?.34:.38));
}
function finish(b:Batches,group:T.Group,footprint?:readonly [number,number]){
  let sx=1,sz=1;
  if(footprint){
    let x=0,z=0;
    for(const p of b.values())for(let i=0;i<p.length;i+=3){x=Math.max(x,Math.abs(p[i]!));z=Math.max(z,Math.abs(p[i+2]!));}
    sx=Math.min(1,footprint[0]/x);sz=Math.min(1,footprint[1]/z);
  }
  for(const [mat,positions] of b) {
    const geometry=new T.BufferGeometry();
    if(footprint)for(let i=0;i<positions.length;i+=3){positions[i]=positions[i]!*sx;positions[i+2]=positions[i+2]!*sz;}
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    const uv: number[]=[];
    for(let i=0;i<positions.length;i+=3)uv.push(positions[i]!,positions[i+2]!);
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    const part=new T.Mesh(geometry,mat);
    part.castShadow=false;part.receiveShadow=true;group.add(part);
  }
}

/** Only the two little east arches receive a planter. Shallow flowers never
 * rise to the glass, even when seen close-up from outside. */
export function eastFacadeFlowerBox(m: Materials,id:string, centerZ:number, sillLocal:number){
  const out=new T.Group();
  out.name="facade_box_"+id;
  out.position.set(3.6,sillLocal,centerZ);
  const f=(dx:number,dy:number,dz:number,x:number,y:number,mat:T.Material)=>box(dx,dy,dz,mat,x,y,0,false);
  // Wall skin is x=.075 in the local frame; the corbels extend into it by .003.
  for (const z of [-.287,.287]) {
    const bracket=box(.108,.102,.063,m.stoneCap,.126,-.266,z,false);
    out.add(bracket);
  }
  out.add(f(.186,.106,.822,.222,-.169,m.windowTrim));
  out.add(f(.217,.032,.868,.222,-.108,m.windowTrim));
  out.add(f(.170,.016,.805,.222,-.092,m.walnut));
  const b:Batches=new Map();
  const leaf=m.leaf, tipGreen=m.mintLeaf;
  for(let i=0;i<8;i++){
    const z=(i-3.5)*.093;
    const root:Pt=[.284,-.09,z];
    petal(b,i%2?leaf:tipGreen,root,.75+i*2.2,.067,.049,.019);
    petal(b,i%2?tipGreen:leaf,root,-.6+i*1.8,.061,.040,.017);
    const flower:Pt=[.314,-.060+(i%3)*.005,z+.006*Math.cos(i)];
    petal(b,leaf,root,(i%2?.4:-.4),.034,.029,.009);
    bloom(b,i%3===0?m.awningPink:i%3===1?m.fence:m.shutterPink,flower,.028,i*.9,4);
    if(i%2===0){
      // A few trailing geraniums sit beyond, not above, the projecting sill.
      petal(b,tipGreen,root,.26,.071,-.057,.012);
      const cx=.345, cy=-.139-(i%3)*.016, cz=z+.017;
      const tint=i%3===0?m.awningPink:i%3===1?m.fence:m.shutterPink;
      const rad=.031;
      for(let j=0;j<5;j++){
        const a=j*(Math.PI*2/5)+i*.20, uy=Math.cos(a), uz=Math.sin(a);
        const origin:Pt=[cx,cy,cz];
        const l:Pt=[cx,cy+uy*rad*.55-uz*rad*.39,cz+uz*rad*.55+uy*rad*.39];
        const r:Pt=[cx,cy+uy*rad*.55+uz*rad*.39,cz+uz*rad*.55-uy*rad*.39];
        const end:Pt=[cx-.002,cy+uy*rad,cz+uz*rad];
        const tip:Pt=[cx+.011,cy+uy*rad*.52,cz+uz*rad*.52];
        tri(b,tint,origin,r,tip);tri(b,tint,r,end,tip);
        tri(b,tint,end,l,tip);tri(b,tint,l,origin,tip);
      }
    }
  }
  finish(b,out);return out;
}

const BEDS=[
  // Two beds at the entrance; leave the southeast corner and east lawn clear.
  // x, z, half-width, half-depth, silhouette height, seed
  [-.77,3.28,.308,.199,.365,17],
  [1.93,3.282,.414,.221,.422,39],
] as const;

export function facadeFoundationFlowers(m: Materials){
  const result=new T.Group();result.name="facade_foundation_flowers";
  // Meshes bake into the existing opaque courtyard bucket, no new light or shadow passes.
  const deep=new T.MeshStandardMaterial({color:0x5e7650,roughness:.91});
  const berry=new T.MeshStandardMaterial({color:0xc5a5d8,roughness:.88});
  const dusky=new T.MeshStandardMaterial({color:0xf1afbe,roughness:.88});
  const bark=new T.MeshStandardMaterial({color:0x608058,roughness:1});
  for(const [x,z,w,d,h,key] of BEDS){
    const g=new T.Group();g.position.set(x,0,z);g.name="facade_bed_"+key;
    const soil=new T.Mesh(new T.CylinderGeometry(1,.96,.034,13),bark);
    soil.scale.set(w,1,d);soil.position.y=.042;soil.castShadow=false;soil.receiveShadow=true;g.add(soil);
    const rim=new T.Mesh(new T.TorusGeometry(1,.072,4,16).rotateX(-Math.PI/2),m.stoneCap);
    rim.scale.set(w*.969,.191,d*.959);rim.position.y=.062;rim.castShadow=false;rim.receiveShadow=true;g.add(rim);
    const b:Batches=new Map();
    let seed=key;
    const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
    // Uneven green apron, hinted leaves rather than spherical topiary.
    for(let i=0;i<16;i++){
      const a=i*2.399+rand()*.33,u=.30+.42*rand(),v=.40+.34*rand();
      const root:Pt=[Math.cos(a)*w*u,.058+rand()*.028,Math.sin(a)*d*u];
      const radius=Math.min(w,d)*v;
      petal(b,i%3?deep:m.leaf,root,a,radius,h*(.30+.29*rand()),radius*.33);
      petal(b,i%2?m.leaf:m.mintLeaf,root,a+1.15,radius*.76,h*.38,radius*.27);
    }
    for(let i=0;i<5;i++){
      const a=i*2.41+rand()*.4,u=i===0?.14:.25+.37*rand();
      const p:Pt=[Math.cos(a)*w*u,.106+h*(.40+.40*rand()),Math.sin(a)*d*u];
      const mat=(i===0 || i===3)?m.fence:i===2?berry:dusky;
      const base:Pt=[p[0]*.76,.054,p[2]*.76];
      petal(b,deep,base,a+.32,.03,p[1]-base[1],.014);
      const r=.060+rand()*.014;
      if(i===0||i===1||i===3) {
        for(let j=0;j<4;j++){
          const center=tip(p,a+j*1.57,j===0?0:.049,.018-(j%2)*.019);
          bloom(b,mat,center,r*.74,rand()*6.28);
        }
      }else{
        bloom(b,mat,p,r,a,5);bloom(b,i===2?dusky:m.shutterPink,tip(p,a,.012,.012),r*.53,a+.4,5);
      }
    }
    finish(b,g,[w,d]);result.add(g);
  }
  return result;
}
