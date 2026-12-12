import * as T from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { addRiverfront, clipRiverBank, curveRiverPoint, RIVER, RIVER_BENDS } from "./riverfront";

type Point = [number,number,number];
const cos=Math.cos,sin=Math.sin,tau=Math.PI*2;
const sat=(x:number)=>Math.min(Math.max(x,0),1);
const ease=(x:number)=>sat(x)**2*(3-2*sat(x));
const lerp=(a:number,b:number,k:number)=>a+(b-a)*k;
const gate=.55, gateZ=7.15;
function roadX(z:number) {
  return gate-.18*ease((z-8.10)/2.51);
}
function roadHalf(z:number){return .80+.052*ease((z-7.3)/3.3);}
const crests=[
  [22.4,-12.5,10.6,9.5,1.76],[28.2,-4.5,12.0,11.6,2.77],
  [30.8,4.4,10.1,10.43,2.24],[35.7,13.1,13.3,11.75,3.12],
  [36.2,-10.4,11.47,12.61,2.68],[40.4,23.4,13.5,12.2,2.06],
  [12.4,-25.6,10.0,8.75,1.69],[5.4,-37.6,11.12,11.4,2.56],
] as const;
function meadowHill(x:number,z:number){
  // Compact patches blend at their bases, keeping the existing houses,
  // courtyard and stream approach level.
  let result=0;
  for(const [cx,cz,rx,rz,h] of crests){
    const d=((x-cx)/rx)**2+((z-cz)/rz)**2;
    if(d<1)result+=h*(1-d)**2;
  }
  const street=ease((x-22.6)/3.2)+ease((Math.abs(z-11.46)-.98)/1.4);
  const ridgeOnBend=((x+21.3)/7.3)**2+((z+41.0)/9.3)**2;
  const bendHill=ridgeOnBend<1?2.72*(1-ridgeOnBend)**2*ease((RIVER.west-x-.48)/2):0;
  return result*sat(street)*ease((x-RIVER.east-.8)/2)+bendHill;
}
function terrainY(x:number,z:number){
  const r=Math.hypot(x,z);
  return .016+ease((r-20)/28)*(.16+.08*sin(x*.39+z*.15)*cos(z*.28))+meadowHill(x,z);
}
function fieldColor(x:number,z:number){
  const c=new T.Color(0xc9d4aa), distant=new T.Color(0xe9ddca), patch=new T.Color(0xd7d5ad);
  const broad=.5+.5*sin(x*.24+cos(z*.29));
  c.lerp(patch,broad*.54);
  const nearTown=ease((z-7.3)/7.7)*.56+ease((x-5.3)/6.8)*.24;
  const wash=c.lerp(distant,sat(ease((Math.hypot(x,z)-10)/30)*.84+nearTown));
  const banks=ease((-x-6.98)/2.7)*.51*Math.max(0,1-ease((Math.hypot(x,z)-24)/43));
  const hill=meadowHill(x,z),fresh=wash.lerp(new T.Color(0xb2bd97),banks);
  return fresh.lerp(new T.Color(0x9dad7c).lerp(new T.Color(0xb8c296),.30+.27*sin(x*.21+z*.25)),
    sat(.91*hill+.46*ease((x-12)/12)*ease((52-x)/17)));
}

export function buildNeighborhood(): T.Group {
  const G = new T.Group();
  G.name = "exterior_neighborhood";
  G.userData = { fullH:1, baseY:0 };
  const positions:number[]=[],colors:number[]=[];
  const palette=new Map<number,T.Color>();
  const color=(c:number|T.Color)=>{
    if(typeof c!=="number")return c;
    let p=palette.get(c);
    if(!p){p=new T.Color(c);palette.set(c,p);}
    return p;
  };
  function v(pt:Point,c:number|T.Color){const k=color(c);positions.push(...pt);colors.push(k.r,k.g,k.b);}
  function tri(a:Point,b:Point,c:Point,ca:number|T.Color,cb=ca,cc=ca){v(a,ca);v(b,cb);v(c,cc);}
  function quad(a:Point,b:Point,c:Point,d:Point,k:number|T.Color){tri(a,b,c,k);tri(a,c,d,k);}
  function geometry(source:T.BufferGeometry,k:number){
    const attr=source.attributes.position!, index=source.index;
    const n=index?.count??attr.count;
    for(let i=0;i<n;i++){
      const j=index?.getX(i)??i;
      v([attr.getX(j),attr.getY(j),attr.getZ(j)],k);
    }
    source.dispose();
  }
  const slab=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,angle=0)=>{
    geometry(new T.BoxGeometry(w,h,d).rotateY(angle).translate(x,y,z),c);
  };
  const tapered=(x:number,y:number,z:number,a:number,b:number,h:number,c:number,sides=8)=>{
    geometry(new T.CylinderGeometry(a,b,h,sides).translate(x,y,z),c);
  };
  function limb(a:Point,b:Point,ra:number,rb:number,c:number,n=6){
    const p=new T.Vector3(...a),q=new T.Vector3(...b),diff=q.clone().sub(p);
    const d=diff.length();if(d<1e-5)return;
    const r=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),diff.divideScalar(d));
    const center=p.add(q).multiplyScalar(.5);
    geometry(new T.CylinderGeometry(rb,ra,d,n).applyQuaternion(r).translate(center.x,center.y,center.z),c);
  }

  // A soft continuous field covers the miniature's cut wooden edge; nothing inside the fence moves.
  const radii=[0,7,10,13,17,22,29,34,39,46,52,69,94];
  const steps=48;
  const field=(radius:number,a:number):Point=>{
    const x=radius*cos(a),z=radius*sin(a);return [x,terrainY(x,z),z];
  };
  function earthTri(a:Point,b:Point,c:Point) {
    const shade=(...p:[Point,Point,Point])=>tri(...p.map(curveRiverPoint) as [Point,Point,Point],
      ...p.map(q=>fieldColor(q[0],q[2])) as [T.Color,T.Color,T.Color]);
    const lo=Math.min(a[0],b[0],c[0]),hi=Math.max(a[0],b[0],c[0]);
    const banks:Point[][]=lo>=RIVER.east||hi<=RIVER.west?[[a,b,c]]:
      [clipRiverBank([a,b,c],RIVER.west,-1),clipRiverBank([a,b,c],RIVER.east,1)];
    for(const bank of banks){
      if(bank.length<3)continue;
      const zMin=Math.min(...bank.map(p=>p[2])),zMax=Math.max(...bank.map(p=>p[2]));
      // Split exactly along each straight interval so long land triangles
      // cannot cut into the visible water at the elbows.
      for(let i=1;i<RIVER_BENDS.length;i++){
        const near=RIVER_BENDS[i-1]![0],far=RIVER_BENDS[i]![0];
        if(far<=zMin||near>=zMax)continue;
        const band=clipRiverBank(clipRiverBank(bank,near,1,2),far,-1,2);
        for(let j=1;j<band.length-1;j++)shade(band[0]!,band[j]!,band[j+1]!);
        if((far<=-20||near>=20)&&band.length>2){
          // At each far bank, use the actual cut triangle edge, not the
          // analytical height function: on sloped low-poly banks they differ.
          for(let j=0;j<band.length;j++){
            const a=band[j]!,b=band[(j+1)%band.length]!;
            const edge=a[0];
            if(edge!==b[0]||(edge!==RIVER.west&&edge!==RIVER.east)||Math.abs(a[2]-b[2])<.00001)continue;
            const [p,q,r,s]=([a,[edge,-.25,a[2]],[edge,-.25,b[2]],b] as Point[]).map(curveRiverPoint) as [Point,Point,Point,Point];
            // Consistent outward bank normals. Vertex tint softens the vertical cut at water.
            const up=0xacb18b,down=0x8caeaa, facesWater=(b[2]>a[2])===(edge===RIVER.east);
            if(facesWater){tri(p,q,r,up,down,down);tri(p,r,s,up,down,up);}
            else{tri(p,r,q,up,down,down);tri(p,s,r,up,up,down);}
          }
        }
      }
    }
  }
  for(let j=0;j<radii.length-1;j++)for(let i=0;i<steps;i++){
    const a=i/steps*tau,b=(i+1)/steps*tau;
    const p=field(radii[j]!,a),q=field(radii[j]!,b),r=field(radii[j+1]!,b),s=field(radii[j+1]!,a);
    if(j>0)earthTri(p,q,r);
    // The centre fan reduces to one triangle when its two inner points coincide.
    earthTri(p,r,s);
  }

  // A short gate lane ends at a real, continuous T junction, with two sidewalks.
  // Different ashlar blocks are geometry colours, not a high-frequency street texture.
  const stone=[0xf0dfc3,0xead9bf,0xf2e2cb,0xe8d6be,0xecddc6];
  const paving=[0xe2d0bc,0xe4d5c2,0xe7d7c5,0xe3d1bb,0xebdac6];
  const sidewalk=[0xf0e0c7,0xefddc3,0xf0e2cd];
  const crossNear=10.57,crossFar=12.38;
  const point=(x:number,z:number,lift:number):Point=>[x,terrainY(x,z)+lift,z];
  const surface=(x0:number,x1:number,z0:number,z1:number,lift:number,k:number)=>{
    quad(point(x0,z0,lift),point(x0,z1,lift),point(x1,z1,lift),point(x1,z0,lift),k);
  };
  function ashlar(x0:number,x1:number,z0:number,z1:number,steps:number,rows:number,tones:number[],lift:number){
    for(let row=0;row<rows;row++){
      const a=lerp(z0,z1,row/rows),b=lerp(z0,z1,(row+1)/rows);
      const split=(i:number)=>lerp(x0,x1,sat((i+(row%2?.42:0))/steps));
      for(let i=0;i<steps;i++){
        surface(i===0?x0:split(i),split(i+1),a,b,lift,tones[((i*11+row*7)^(i>>1))%tones.length]!);
      }
    }
  }
  for(let row=0;row<7;row++){
    const a=lerp(gateZ,crossNear,row/7),b=lerp(gateZ,crossNear,(row+1)/7);
    const split=row%2?[-1,-.40,.20,1]:[-1,-.67,.03,.70,1];
    for(let col=0;col<split.length-1;col++){
      const l=split[col]!,r=split[col+1]!;
      quad(point(roadX(a)+roadHalf(a)*l,a,.034),point(roadX(b)+roadHalf(b)*l,b,.034),
        point(roadX(b)+roadHalf(b)*r,b,.034),point(roadX(a)+roadHalf(a)*r,a,.034),stone[(row+3*col)%stone.length]!);
    }
    if(b<crossNear){
      for(const s of [-1,1]){
        const l=Math.min(s,s*1.079),r=Math.max(s,s*1.079);
        quad(point(roadX(a)+roadHalf(a)*l,a,.047),point(roadX(b)+roadHalf(b)*l,b,.047),
          point(roadX(b)+roadHalf(b)*r,b,.047),point(roadX(a)+roadHalf(a)*r,a,.047),0xe3ceb2);
      }
    }
  }
  ashlar(-24,RIVER.west-.89,crossNear,crossFar,10,3,paving,.034);
  ashlar(RIVER.east+.89,23,crossNear,crossFar,35,3,paving,.034);
  ashlar(-24,RIVER.west-.89,9.97,crossNear,10,1,sidewalk,.058);
  ashlar(RIVER.east+.89,-7.0,9.97,crossNear,2,1,sidewalk,.058);
  ashlar(-7.0,roadX(crossNear)-roadHalf(crossNear),9.97,crossNear,9,1,sidewalk,.058);
  ashlar(roadX(crossNear)+roadHalf(crossNear),6.45,9.97,crossNear,8,1,sidewalk,.058);
  ashlar(9.40,23,9.97,crossNear,15,1,sidewalk,.058);
  ashlar(-24,RIVER.west-.89,crossFar,13.10,10,1,sidewalk,.058);
  ashlar(RIVER.east+.89,23,crossFar,13.10,32,1,sidewalk,.058);
  ashlar(7.03,8.80,-11.52,crossNear,4,29,paving,.034);
  ashlar(6.45,7.03,-11.52,-10.19,1,2,sidewalk,.058);
  ashlar(6.45,7.03,-9.03,crossNear,1,25,sidewalk,.058);
  ashlar(8.80,9.40,-11.52,crossNear,1,27,sidewalk,.058);
  ashlar(-8.75,7.03,-10.19,-9.03,20,2,paving,.034);
  ashlar(-8.75,6.45,-9.03,-8.50,20,1,sidewalk,.058);
  // Small occupied forecourt, left of the approach; the centre stays open.
  ashlar(-3.53,-1.36,8.89,9.97,5,2,sidewalk,.053);
  ashlar(-7.17,-5.22,8.73,9.97,5,2,sidewalk,.053);
  ashlar(2.62,10.42,13.10,14.19,18,2,sidewalk,.054);
  ashlar(9.40,10.285,-6.1,5.15,1,19,sidewalk,.054);

  function lamp(x:number,z:number,scale=1){
    const y=terrainY(x,z)+.036,bronze=0xa48b69,opal=0xf4d7a0;
    tapered(x,y+.045*scale,z,.057*scale,.078*scale,.081*scale,0xd5bea0,8);
    tapered(x,y+.44*scale,z,.018*scale,.032*scale,.815*scale,bronze,7);
    tapered(x,y+.882*scale,z,.047*scale,.024*scale,.071*scale,bronze,7);
    tapered(x,y+.963*scale,z,.052*scale,.037*scale,.100*scale,opal,6);
    tapered(x,y+1.041*scale,z,.015*scale,.070*scale,.061*scale,bronze,6);
  }
  for(const [x,z,sc] of [[-.71,8.41,1.07],[1.76,8.64,1.10],[2.66,12.68,1.0],[8.99,5.74,.95],[-4.68,10.24,.95]] as const)lamp(x,z,sc);

  const cream=0xf9edd4, oldGold=0xa68864, putty=0xd5beaa, shopGlass=0x8dafa6, fadedRose=0xd78e9a, sage=0xa5b391;
  type Shop="cafe"|"flowers"|"home";
  type Building={x:number;z:number;w:number;d:number;h:number;turn:number;plaster:number;tile:number;accent:number;kind:Shop};
  const flowers=(x:number,y:number,z:number,trim:number,n=4)=>{
    tapered(x,y+.071,z,.09,.062,.14,trim,8);
    for(let k=0;k<n;k++){
      const a=k*2.4;
      const b:Point=[x+cos(a)*.069,y+.228+sin(a)*.027,z+sin(a)*.069];
      limb([x,y+.135,z],b,.008,.005,0x94ab78,4);
      geometry(new T.OctahedronGeometry(.042).scale(1.15,.52,1.05).rotateY(a).translate(...b),k%2?0xe8a6ae:0xf7dcbc);
    }
  };
  const signs:Record<string,readonly (readonly [number,number,number,number])[]> = {
    C:[[1,1,0,1],[0,1,0,0],[0,0,1,0]],
    A:[[0,0,0,1],[0,1,1,1],[1,1,1,0],[0,.5,1,.5]],
    F:[[0,0,0,1],[0,1,1,1],[0,.55,.76,.55]],
    E:[[0,0,0,1],[0,1,1,1],[0,.5,.74,.5],[0,0,1,0]],
    L:[[0,1,0,0],[0,0,1,0]],
    U:[[0,1,0,0],[0,0,1,0],[1,0,1,1]],
    R:[[0,0,0,1],[0,1,1,1],[1,1,1,.50],[1,.5,0,.5],[.1,.50,1,0]],
    S:[[1,1,0,1],[0,1,0,.5],[0,.5,1,.5],[1,.5,1,0],[1,0,0,0]],
  };
  function building({x,z,w,d,h,turn,plaster,tile,accent,kind}:Building){
    const ca=cos(turn),sa=sin(turn),base=terrainY(x,z)-.024;
    const p=(a:number,b:number,c:number):Point=>[x+a*ca+c*sa,base+b,z-a*sa+c*ca];
    const block=(a:number,b:number,c:number,ww:number,hh:number,dd:number,k:number)=>{
      slab(...p(a,b,c),ww,hh,dd,k,turn);
    };
    const u=w/2,j=d/2,peak=h+.56;
    const awning=(ac:number,aw:number,top:number,depth:number)=>{
      for(let a=0;a<8;a++){
        const x0=ac+aw*(a/8-.5),x1=ac+aw*((a+1)/8-.5);
        const c=a%2?0xf7e5cd:accent;
        const a0=j+.037,a1=a0+depth,low=top-.158;
        quad(p(x0,low,a1),p(x1,low,a1),p(x1,top,a0),p(x0,top,a0),c);
        const center=(x0+x1)/2;
        quad(p(x0,low-.036,a1),p(x1,low-.036,a1),p(x1,low,a1),p(x0,low,a1),c);
        tri(p(x0,low-.036,a1),p(center,low-.089,a1),p(x1,low-.036,a1),c);
      }
    };
    const lettering=(s:string,yy:number)=>{
      const sz=s.length>4?.068:.083,gap=sz*.38;
      const x0=-(s.length*sz+(s.length-1)*gap)/2;
      for(const [i,l] of [...s].entries()){
        const a0=x0+i*(sz+gap);
        for(const [a,b,c,d0] of signs[l]??[]){
          limb(p(a0+sz*a,yy+(b-.5)*.104,j+.073),p(a0+sz*c,yy+(d0-.5)*.104,j+.073),.007,.007,cream,3);
        }
      }
    };
    block(0,h/2,0,w,h,d,plaster);
    for(const z0 of [-j,j]) {
      if(z0>0)tri(p(-u,h,z0),p(u,h,z0),p(0,peak,z0),plaster);
      else tri(p(u,h,z0),p(-u,h,z0),p(0,peak,z0),plaster);
    }
    const e=u+.11,f=j+.10,r0=h-.046,r1=peak+.045;
    quad(p(-e,r0,-f),p(-e,r0,f),p(0,r1,f),p(0,r1,-f),tile);
    quad(p(0,r1,-f),p(0,r1,f),p(e,r0,f),p(e,r0,-f),color(tile).clone().lerp(new T.Color(0xf0c8b7),.21));
    for(const s of [-1,1]) {
      const k=s*f;
      const fascia=(a:Point,b:Point,c:Point,d0:Point)=>{
        if(s>0)quad(d0,c,b,a,cream);else quad(a,b,c,d0,cream);
      };
      fascia(p(-e,r0-.045,k),p(-e,r0,k),p(0,r1,k),p(0,r1-.045,k));
      fascia(p(0,r1-.045,k),p(0,r1,k),p(e,r0,k),p(e,r0-.045,k));
    }
    block(0,h*.964,j+.015,w,.061,.038,cream);
    if(kind==="home"){
      for(const s of [-1,1]){
        const a=s*w*.286;
        block(a,h*.553,j+.019,.319,.408,.033,cream);
        block(a,h*.553,j+.039,.238,.316,.017,shopGlass);
        block(a,h*.553,j+.056,.022,.305,.013,cream);
        block(a+.203*s,h*.553,j+.023,.102,.345,.041,accent);
        block(a,h*.553-.209,j+.043,.328,.048,.069,putty);
      }
      block(0,.357,j+.024,.274,.714,.032,accent);
      block(0,.729,j+.026,.320,.039,.045,cream);
      block(0,.432,-j-.020,.251,.416,.038,cream);
      block(0,.432,-j-.047,.181,.330,.019,accent);
    }else{
      const cafe=kind==="cafe", front=j+.03;
      const tall=h*.87, doorX=w*.295, left=-w*.176;
      block(0,.413,front,w-.145,.824,.046,accent);
      block(left,.475,front+.027,w*.45,.512,.022,shopGlass);
      block(left,.475,front+.043,.027,.520,.017,cream);
      block(left,.205,front+.081,w*.47,.054,.139,cream);
      block(doorX,.417,front+.029,.316,.693,.027,cream);
      block(doorX,.483,front+.046,.213,.456,.012,shopGlass);
      block(doorX-.074,.369,front+.054,.027,.043,.023,oldGold);
      awning(0,w*.92,.974,.280);
      block(0,tall,front+.022,w*.66,.213,.045,cafe?0x92775f:0x87956e);
      lettering(cafe?"CAFE":"FLEURS",tall);
      if(cafe){
        const xx=-w*.26, zz=j+.685;
        const tab=p(xx,.273,zz);
        tapered(...tab,.152,.146,.024,cream,10);
        const foot=p(xx,.048,zz);
        tapered(...foot,.022,.094,.052,oldGold,6);
        const stalk=p(xx,.147,zz);
        tapered(...stalk,.015,.021,.225,oldGold,6);
        for(const [dx,dz] of [[-.24,-.010],[.25,-.008]] as const){
          block(xx+dx,.170,zz+dz,.128,.026,.141,accent);
          for(const tx of [-.046,.046]) for(const tz of [-.047,.047])block(xx+dx+tx,.072,zz+dz+tz,.011,.145,.011,oldGold);
          block(xx+dx,.265,zz+dz-.068,.124,.183,.012,cream);
        }
        const cup=p(xx+.045,.306,zz+.023);
        tapered(...cup,.031,.025,.037,putty,7);
        block(w*.403,.242,j+.50,.155,.306,.030,0x7f826d);
        for(let k=0;k<3;k++)block(w*.403,.297-k*.038,j+.520,.086,.010,.011,cream);
      }else{
        const a=p(-w*.27,.048,j+.462);
        flowers(...a,0xdab3a5);
        const b=p(w*.035,.049,j+.405);
        flowers(...b,0xe6d1b5,3);
      }
    }
    if(Math.floor(x*10)%2===0)block(-u*.50,peak-.105,-d*.25,.209,.437,.227,putty);
  }
  const town:Building[]=[
    {x:4.39,z:14.91,w:2.22,d:1.38,h:1.61,turn:Math.PI,plaster:0xf6e5ca,tile:0xc19586,accent:fadedRose,kind:"cafe"},
    {x:6.71,z:14.97,w:1.99,d:1.37,h:1.52,turn:Math.PI,plaster:0xefe0c5,tile:0xc7a389,accent:sage,kind:"flowers"},
    {x:8.80,z:15.12,w:1.91,d:1.39,h:1.39,turn:Math.PI,plaster:0xf3e3cb,tile:0xc39587,accent:0xc5a496,kind:"home"},
    {x:-17.68,z:14.88,w:1.94,d:1.38,h:1.28,turn:Math.PI,plaster:0xf2e0c5,tile:0xbe9c86,accent:0xaeb59a,kind:"home"},
    {x:-19.83,z:15.04,w:1.89,d:1.34,h:1.29,turn:Math.PI,plaster:0xf4e2c8,tile:0xc69c8c,accent:0xcaab9f,kind:"home"},
    {x:11.08,z:4.10,w:2.17,d:1.58,h:1.61,turn:-Math.PI/2,plaster:0xf3e3c6,tile:0xc59d8b,accent:0xd5969c,kind:"cafe"},
    {x:11.08,z:1.75,w:1.98,d:1.56,h:1.47,turn:-Math.PI/2,plaster:0xf1e2c7,tile:0xc39887,accent:sage,kind:"flowers"},
    {x:11.15,z:-.46,w:1.96,d:1.55,h:1.48,turn:-Math.PI/2,plaster:0xefe3d0,tile:0xc9a48d,accent:0xb4a68e,kind:"home"},
    {x:11.11,z:-2.63,w:1.91,d:1.50,h:1.39,turn:-Math.PI/2,plaster:0xf4e1c9,tile:0xbe9d8b,accent:0xccaea0,kind:"home"},
    {x:-6.38,z:-11.28,w:1.86,d:1.55,h:1.39,turn:.03,plaster:0xf2e2cb,tile:0xc5a38f,accent:sage,kind:"home"},
    {x:-4.33,z:-11.46,w:1.83,d:1.51,h:1.32,turn:-.035,plaster:0xf4dec9,tile:0xc39889,accent:0xcbac9e,kind:"home"},
  ];
  for(const home of town)building(home);

  // A low open flower kiosk occupies one edge of the street, not the centre's view.
  // Its soft striped canopy remains legible in the tight low handset angle.
  {
    const x=-6.18,z=9.28,y=terrainY(x,z)+.053,a=-.22;
    const p=(xx:number,yy:number,zz:number):Point=>[x+xx*cos(a)+zz*sin(a),y+yy,z-xx*sin(a)+zz*cos(a)];
    const part=(xx:number,yy:number,zz:number,w:number,h:number,d:number,k:number)=>slab(...p(xx,yy,zz),w,h,d,k,a);
    part(0,.019,0,1.038,.037,.504,cream);
    for(const q of [-.477,.477])for(const r0 of [-.206,.207])part(q,.474,r0,.031,.914,.033,0xd5bd9c);
    part(0,.273,.075,.945,.048,.244,0xd8bf9b);
    part(0,.455,-.100,.951,.049,.217,cream);
    part(0,.177,-.187,.966,.276,.029,0xcbbb91);
    for(let j=0;j<8;j++){
      const l=-.555+j*.13875,r=l+.13875,k=j%2?cream:fadedRose;
      quad(p(l,.884,.277),p(r,.884,.277),p(r,.968,-.287),p(l,.968,-.287),k);
      quad(p(l,.835,.275),p(r,.835,.275),p(r,.884,.277),p(l,.884,.277),k);
      tri(p(l,.835,.275),p((l+r)/2,.803,.275),p(r,.835,.275),k);
    }
    for(const [i,dx,dz] of [[0,-.297,.084],[1,-.061,.086],[2,.196,-.118],[3,.373,-.113]] as const){
      flowers(...p(dx,i<2?.297:.479,dz),i%2?0xe1af9d:0xefdab9,3);
    }
    part(.397,.232,.352,.168,.269,.032,0x88916e);
    for(let i=0;i<3;i++)part(.397,.283-i*.045,.371,.078,.010,.008,cream);
  }

  // Two low planting tubs, one bench, and two sparse street trees read as an occupied plaza, not a forest.
  const seatY=terrainY(-2.43,9.30)+.053;
  slab(-2.43,seatY+.240,9.31,.70,.055,.206,cream);
  slab(-2.43,seatY+.370,9.395,.69,.158,.030,0xd4b596);
  for(const i of [-.25,.25])for(const z of [9.24,9.38])slab(-2.43+i,seatY+.108,z,.034,.216,.034,oldGold);
  flowers(-3.25,terrainY(-3.25,9.34)+.053,9.34,0xe1c1ab);
  flowers(-1.56,terrainY(-1.56,9.36)+.053,9.36,0xe1c1ab);
  function sideTree(x:number,z:number,h:number,a:number){
    const y=terrainY(x,z);
    slab(x,y+.025,z,.545,.048,.50,putty);
    limb([x,y+.032,z],[x+.043,y+h*.72,z-.025],.041,.016,0xa58d70,8);
    for(let i=0;i<4;i++){
      const d=(i+a)*2.4, dx=cos(d)*h*.15,dz=sin(d)*h*.17;
      limb([x,y+h*.55,z],[x+dx,y+h*(.76+i*.043),z+dz],.026,.009,0xa58d70,5);
      geometry(new T.IcosahedronGeometry(1,1).scale(h*.17,h*.206,h*.15).rotateY(d)
        .translate(x+dx,y+h*(.83+i*.035),z+dz),i%2?0xb7c78c:0xa6bc80);
    }
  }
  sideTree(3.03,12.99,1.71,2);
  sideTree(-6.39,-8.34,1.87,4);
  // Broken rear garden fence keeps the approach into town open.
  for(let i=0;i<7;i++){
    const x=-7.11+i*.30,z=-8.03,y=terrainY(x,z);
    slab(x,y+.168,z,.044,.324,.045,0xd3b79a);
  }
  for(const yy of [.117,.246])slab(-6.22,terrainY(-6.22,-8.03)+yy,-8.03,1.80,.037,.035,0xdbbea6);

  addRiverfront({tri,quad,geometry,slab,tapered,limb},terrainY);

  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({color:0xffffff,vertexColors:true});
  // Keep the authored gradient rather than re-baking a uniform material tint.
  mat.userData.noShadow=true;
  // Only join truly equivalent vertices (including face normal and tint), so
  // seams remain crisp while the expanded stone/foliage batch costs less GPU memory.
  const indexed=mergeVertices(geo,.000025);
  geo.dispose();
  const mesh=new T.Mesh(indexed,mat);
  mesh.name="neighborhood_static_batch";mesh.userData.skipVillaPicking=true;mesh.castShadow=false;mesh.receiveShadow=true;
  G.add(mesh);
  return G;
}
