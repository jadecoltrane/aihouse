import * as T from "three";

export type PlantForm = "fern" | "iris" | "lavender" | "rose" | "olive" | "hydrangea";
type Pt = [number, number, number];
type Colours = { leaf: T.Material; tip?: T.Material; bloom?: T.Material; heart?: T.Material };

// Shape each leaf around a raised midrib. All tissue is solid and non-coplanar;
// regather the triangles by material so dozens of leaves cost only a few meshes.
export function plant(form: PlantForm, x: number, y: number, z: number, width: number, height: number,
  seed: number, colour: Colours, depth = width) {
  const g = new T.Group();
  g.name = "botanical_" + form;
  g.position.set(x,y,z);
  g.scale.set(width,height,depth);
  const buckets = new Map<T.Material, number[]>();
  const leafMat = colour.leaf, tipMat = colour.tip ?? leafMat, bloomMat = colour.bloom ?? tipMat;
  const heartMat = colour.heart ?? tipMat;
  const rand = () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  const tri=(mat:T.Material,a:Pt,b:Pt,c:Pt)=>{
    const bucket=buckets.get(mat)??[];
    if(!buckets.has(mat))buckets.set(mat,bucket);
    bucket.push(...a,...b,...c);
  };
  const blade=(a:Pt,b:Pt,w:number,mat:T.Material,camber=.12)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const d=Math.hypot(dx,dz)||1;
    const ax=dx||dz?-dz/d:1, az=dx/d;
    const cx=a[0]+dx*.49, cy=a[1]+dy*.49, cz=a[2]+dz*.49;
    const l:Pt=[cx+ax*w,cy,cz+az*w], r:Pt=[cx-ax*w,cy,cz-az*w];
    const up:Pt=[cx,cy+w*camber,cz], down:Pt=[cx,cy-w*.14,cz];
    for(const [v,n] of [[a,l],[l,b],[b,r],[r,a]] as [Pt,Pt][]){
      tri(mat,v,n,up);tri(mat,n,v,down);
    }
  };
  const stem=(a:Pt,b:Pt,mat=leafMat,w=.018)=>{
    const ring=(p:Pt,s:number):Pt[]=>[[p[0]-s,p[1],p[2]-s],[p[0]+s,p[1],p[2]-s],[p[0]+s,p[1],p[2]+s],[p[0]-s,p[1],p[2]+s]];
    const lo=ring(a,w),hi=ring(b,w*.64);
    for(let k=0;k<4;k++){const j=(k+1)%4;tri(mat,lo[k]!,hi[k]!,hi[j]!);tri(mat,lo[k]!,hi[j]!,lo[j]!);}
  };
  const polar=(angle:number,r:number,h:number):Pt=>[Math.cos(angle)*r,h,Math.sin(angle)*r];
  const flower=(p:Pt,r:number,n=5)=>{
    const spin=rand()*6.28;
    for(let k=0;k<n;k++){
      const a=spin+k*6.2832/n;
      const q:Pt=[p[0]+Math.cos(a)*r,p[1]+r*(.25+rand()*.15),p[2]+Math.sin(a)*r];
      blade(p,q,r*(n>5?.30:.42),bloomMat,.42);
    }
    blade([p[0]-r*.18,p[1]+r*.018,p[2]],[p[0]+r*.18,p[1]+r*.025,p[2]],r*.16,heartMat,.55);
  };

  if(form==="fern"){
    for(let k=0;k<9;k++){
      const a=k*2.4+rand()*.45, reach=.26+rand()*.24, rise=.42+rand()*.53;
      let last:Pt=[0,0,0];
      for(let j=1;j<=6;j++){
        const u=j/6, p=polar(a,reach*u,rise*Math.sin(u*1.83));
        stem(last,p,tipMat,.010);last=p;
        if(j<6)for(const side of [-1,1]){
          const spread=(.178-.019*j)*(1+rand()*.18);
          const end:Pt=[p[0]+Math.cos(a+side*.96)*spread,p[1]+.055,p[2]+Math.sin(a+side*.96)*spread];
          blade(p,end,.037+(6-j)*.003,(k+j)%3?leafMat:tipMat,.44);
        }
        else blade(polar(a,reach*.85,rise*.98),p,.043,tipMat,.42);
      }
    }
  } else if(form==="iris"){
    for(let k=0;k<11;k++){
      const a=k*2.4+rand()*.45, hi=.55+rand()*.43, radius=.15+rand()*.38;
      const mid=polar(a,radius*.36,hi*.59);
      blade(polar(a,.035,0),mid,.085,k%3?leafMat:tipMat,.60);
      blade(mid,polar(a,radius,hi),.066,k%3?leafMat:tipMat,.55);
    }
    if(colour.bloom)for(let k=0;k<3;k++){
      const a=k*2.19+seed*.001, p=polar(a,.13+rand()*.15,.74+rand()*.18);
      stem(polar(a,.025,0),p,tipMat,.017);
      flower(p,.11,3);
    }
  } else if(form==="lavender" || form==="olive"){
    const count=form==="lavender"?13:8;
    for(let k=0;k<count;k++){
      const a=k*2.4+rand()*.36;
      const p=polar(a,.14+rand()*.32,.49+rand()*.42);
      const base:Pt=[p[0]*.11,0,p[2]*.11]; stem(base,p,leafMat,.012);
      for(let j=1;j<=4;j++){
        const u=j*.16+.11, q:Pt=[p[0]*u,p[1]*u,p[2]*u], ang=a+j*2.0;
        for(const t of [-1,1]){
          const b:Pt=[q[0]+t*Math.cos(ang)*.115,q[1]+.10,q[2]+t*Math.sin(ang)*.115];
          blade(q,b,form==="olive"?.047:.025,j%2?tipMat:leafMat,.5);
        }
      }
      if(form==="lavender")for(let j=0;j<4;j++){
        const u=.78+j*.075;
        flower([p[0]*u,p[1]*u,p[2]*u],.070-j*.009,4);
      }
    }
  } else {
    const many=form==="hydrangea";
    for(let k=0;k<8;k++){
      const a=k*2.399+rand()*.55;
      blade(polar(a,.035,.02),polar(a,.26+rand()*.12,.18+rand()*.14),.093,k%2?leafMat:tipMat,.54);
    }
    for(let k=0;k<(many?7:6);k++){
      const a=k*2.4+rand()*.45;
      const p=polar(a,.11+rand()*.29,.50+rand()*.42);
      stem([0,0,0],p,leafMat,.018);
      for(let j=0;j<3;j++){
        const u=.26+j*.17, q:Pt=[p[0]*u,p[1]*u,p[2]*u], ang=a+j*1.8;
        blade(q,[q[0]+.20*Math.cos(ang),q[1]+.13,q[2]+.20*Math.sin(ang)],.063,j%2?tipMat:leafMat,.46);
      }
      if(many){
        for(let j=0;j<5;j++){
          const a=j*2.4, r=.085*(j?1:0); flower([p[0]+Math.cos(a)*r,p[1]-.02*(j%2),p[2]+Math.sin(a)*r],.055,4);
        }
      }else{
        flower(p,.17,7);
        flower([p[0],p[1]+.025,p[2]],.10,6);
      }
    }
  }

  for(const [material,points] of buckets){
    const geo = new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
    const uv: number[] = [];
    for(let k=0;k<points.length;k+=3)uv.push(.5+points[k]!, .5+points[k+2]!);
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material);
    mesh.castShadow=false; mesh.receiveShadow=true;
    g.add(mesh);
  }
  return g;
}
