import * as T from "three";

type Point = [number,number,number];
const cos=Math.cos,sin=Math.sin,tau=Math.PI*2;
const sat=(x:number)=>Math.min(Math.max(x,0),1);
const ease=(x:number)=>sat(x)**2*(3-2*sat(x));
const lerp=(a:number,b:number,k:number)=>a+(b-a)*k;
const gate=.55, gateZ=7.15;
function roadX(z:number) {
  return gate-5.2*ease((z-8.13)/12.9)-.33*Math.max(0,z-22);
}
function roadHalf(z:number){return .80+.22*ease((z-7.3)/4.8);}
function terrainY(x:number,z:number){
  const r=Math.hypot(x,z);
  return .016+ease((r-13)/19)*(.22+.155*sin(x*.39+z*.15)*cos(z*.28));
}
function fieldColor(x:number,z:number){
  const c=new T.Color(0xc8d5ad), distant=new T.Color(0xe5dfd2), patch=new T.Color(0xb9c9a2);
  const broad=.5+.5*sin(x*.24+cos(z*.29));
  c.lerp(patch,broad*.49);
  return c.lerp(distant,ease((Math.hypot(x,z)-9)/34)*.82);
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
  const radii=[0,7,10,13,17,22,29,37,52,69,94];
  const steps=48;
  const field=(radius:number,a:number):Point=>{
    const x=radius*cos(a),z=radius*sin(a);return [x,terrainY(x,z),z];
  };
  function earthTri(a:Point,b:Point,c:Point) {
    tri(a,b,c,...[a,b,c].map(p=>fieldColor(p[0],p[2])) as [T.Color,T.Color,T.Color]);
  }
  for(let j=0;j<radii.length-1;j++)for(let i=0;i<steps;i++){
    const a=i/steps*tau,b=(i+1)/steps*tau;
    const p=field(radii[j]!,a),q=field(radii[j]!,b),r=field(radii[j+1]!,b),s=field(radii[j+1]!,a);
    if(j>0)earthTri(p,q,r);
    // The centre fan reduces to one triangle when its two inner points coincide.
    earthTri(p,r,s);
  }

  // Warm limestone ashlar, from exactly the original gate centre and 1.60H clear width.
  const stone=[0xe9d8be,0xe4d3bb,0xeddec6,0xe6d8c2,0xe1cfb7,0xe8d9c1];
  const roadPoint=(z:number,side:number,lift=.000)=>{
    const x=roadX(z)+roadHalf(z)*side;
    return [x,terrainY(x,z)+.034+lift,z] as Point;
  };
  const n=31,start=gateZ,finish=27.5;
  for(let row=0;row<n;row++){
    const z0=lerp(start,finish,row/n),z1=lerp(start,finish,(row+1)/n);
    // A single running-bond joint is enough to read stone on a phone; no texture aliasing.
    const split=row%2?[ -1,-.55,.075,.57,1 ]:[ -1,-.73,-.16,.44,1 ];
    for(let col=0;col<split.length-1;col++){
      const l=split[col]!,r=split[col+1]!;
      const c=color(stone[(row*7+col*3+row%3)%stone.length]!).clone();
      c.lerp(fieldColor(roadX(z0),z0),ease((z0-20)/7.3)*.95);
      quad(roadPoint(z0,l),roadPoint(z1,l),roadPoint(z1,r),roadPoint(z0,r),c);
    }
    if(z0<12.28){
      for(const s of [-1,1]){
        const m=Math.min(s,s*1.092),p=Math.max(s,s*1.092);
        quad(roadPoint(z0,m,.012),roadPoint(z1,m,.012),roadPoint(z1,p,.012),roadPoint(z0,p,.012),row%2?0xe0ceb5:0xe5d6bf);
      }
    }
  }

  // Two small period fittings flank the lane, not its clear walking span.
  for(const [x,z] of [[-.690,8.390],[1.790,8.665]] as const){
    const y=terrainY(x,z),bronze=0x9b8666,oldGold=0xb29a71,opal=0xf5dfa6;
    tapered(x,y+.035,z,.087,.108,.070,0xd6c5a9,10);
    tapered(x,y+.13,z,.037,.062,.132,bronze);
    tapered(x,y+.57,z,.021,.027,.846,bronze,8);
    tapered(x,y+1.009,z,.067,.027,.054,oldGold,8);
    tapered(x,y+1.099,z,.064,.046,.136,opal,6);
    tapered(x,y+1.211,z,.015,.088,.086,bronze,6);
    tapered(x,y+1.263,z,.016,.014,.027,oldGold,8);
  }

  const cottage=(x:number,z:number,w:number,d:number,h:number,turn:number,plaster:number,tile:number,shutter:number,id:number)=>{
    const ca=cos(turn),sa=sin(turn),base=terrainY(x,z)-.022;
    const p=(a:number,b:number,c:number):Point=>[x+a*ca+c*sa,base+b,z-a*sa+c*ca];
    const block=(a:number,b:number,c:number,ww:number,hh:number,dd:number,k:number)=>{
      slab(...p(a,b,c),ww,hh,dd,k,turn);
    };
    const u=w/2,j=d/2,peak=h+.56;
    block(0,h/2,0,w,h,d,plaster);
    const gables=[-j,j];
    for(const z0 of gables){
      if(z0>0)tri(p(-u,h,z0),p(u,h,z0),p(0,peak,z0),plaster);
      else tri(p(u,h,z0),p(-u,h,z0),p(0,peak,z0),plaster);
    }
    const e=u+.15,f=j+.118,r0=h-.07,r1=peak+.046;
    quad(p(-e,r0,-f),p(-e,r0,f),p(0,r1,f),p(0,r1,-f),tile);
    quad(p(0,r1,-f),p(0,r1,f),p(e,r0,f),p(e,r0,-f),color(tile).clone().lerp(new T.Color(0xe3c5b4),.20));
    for(const s of [-1,1]) {
      const k=s*f;
      const fascia=(a:Point,b:Point,c:Point,d:Point)=>{
        if(s>0)quad(d,c,b,a,0xdad0bc);else quad(a,b,c,d,0xdad0bc);
      };
      fascia(p(-e,r0-.053,k),p(-e,r0,k),p(0,r1,k),p(0,r1-.049,k));
      fascia(p(0,r1-.049,k),p(0,r1,k),p(e,r0,k),p(e,r0-.053,k));
    }
    for(const s of [-1,1]){
      const a=s*w*.29;
      block(a,h*.58,j+.015,.293,.343,.032,0xdacdb7);
      block(a,h*.58,j+.035,.212,.255,.016,0x9da9a1);
      block(a-.072,h*.58,j+.049,.016,.249,.013,0xe9ddc9);
      block(a+.177*s,h*.58,j+.023,.082,.303,.033,shutter);
      block(a,h*.58-.18,j+.04,.29,.048,.06,0xd8cbb4);
    }
    block(0,.322,j+.019,.238,.644,.035,shutter);
    block(0,.649,j+.020,.272,.042,.045,0xe2d4bf);
    if(id%2===0)block(-w*.235,peak-.074,-d*.22,.206,.47,.223,0xcdb4a1);
    // Keep the silhouette readable from the rear as well, with a single small dark inset.
    block(.063,h*.67,-j-.013,.196,.259,.026,0xa7ab9b);
  };
  cottage(-9.7,-10.8,2.25,1.45,1.37,.22,0xe5d6be,0xc2a491,0xb6a48f,2);
  cottage(-13.25,-12.94,1.94,1.26,1.23,.50,0xe9dac8,0xbfa9a0,0xb9aa9c,1);
  cottage(8.92,-10.45,2.26,1.48,1.29,-.21,0xead8c6,0xc8a492,0xadb2a0,2);
  cottage(12.14,-13.37,1.90,1.34,1.19,-.42,0xe1d8c3,0xbfa99b,0xb7aa9a,3);
  cottage(10.93,-16.9,1.65,1.34,1.18,-.69,0xeadcca,0xc5ad9f,0xbab39f,1);

  const greens=[0x9eaf84,0xaab88b,0x94a77e,0xb3bf94,0xa7b58b,0x899e7b];
  const frond=(x:number,y:number,z:number,sx:number,sy:number,sz:number,a:number,shade:number)=>{
    geometry(new T.IcosahedronGeometry(1,0).scale(sx,sy,sz).rotateZ(.1*sin(a)).rotateY(a).translate(x,y,z),shade);
  };
  function tree(x:number,z:number,h:number,seed:number,slim=false){
    const y=terrainY(x,z)-.02,trunk=0xa09274,d=.10+.14*sin(seed);
    limb([x,y,z],[x+d,y+h*.70,z-.11],h*.032,h*.012,trunk);
    if(slim){
      for(let i=0;i<3;i++){
        const w=h*(.183-i*.035);
        frond(x+d*.43+.059*sin(i+seed),y+h*(.58+i*.151),z-.02,w,h*(.37-i*.051),w*.88,.57+i,greens[(seed+i*2)%6]!);
      }
    }else{
      for(let i=0;i<5;i++){
        const a=i*2.4+seed*.21, s=h*(.22+.047*cos(i+seed));
        const by=y+h*(.60+i*.058),px=x+d*cos(i)+s*cos(a),pz=z+s*sin(a);
        limb([x+d*.55,y+h*.43,z],[px,by,pz],h*.012,h*.005,trunk,5);
        frond(px,by+h*.096,pz,h*(.184+.036*cos(2*i+seed)),h*(.238+.046*sin(i+seed)),h*.155,a,greens[(seed+i)%6]!);
      }
    }
  }
  const spots=[
    [-7.8,-7.7,2.1,1,0],[-11.45,-9.19,2.55,2,1],[-6.4,-11.86,2.92,5,0],
    [-4.9,-14.85,2.57,8,1],[-1.14,-15.7,3.14,12,0],[2.65,-16.52,2.52,6,1],
    [5.48,-13.96,2.65,11,0],[7.58,-8.23,2.14,15,1],[11.48,-8.71,2.50,7,0],
    [13.83,-10.35,2.42,3,1],[14.22,-15.75,2.90,9,0],
    [-16.1,-13.72,3.11,10,0],[-16.85,-8.85,2.93,16,0],
    [-9.48,-4.74,1.90,18,1],[-11.9,-.93,1.63,16,0],
    [10.35,-4.65,1.97,14,1],[12.7,2.05,1.88,21,1],[17.45,3.19,2.46,13,0],
  ] as const;
  for(const [x,z,h,seed,slim] of spots)tree(x,z,h,seed,!!slim);

  // Low broken meadow margins sketch an irregular forest edge (especially open toward SW).
  for(let j=0;j<29;j++){
    const x=j<15 ? -7.80-j*.117 : 6.42+(j-15)*.19;
    const z=j<15 ? -6.2+j*.85 : -5.4+(j-15)*1.06;
    const y=terrainY(x,z),slide=.24*sin(j*1.33);
    for(let i=0;i<2;i++){
      const a=(j+i)*2.4,h=.16+.10*sin(j*.71+i);
      const p:Point=[x+slide+cos(a)*.17,y+h,z+sin(a)*.19];
      limb([x+slide,y-.02,z],p,.023,.002,greens[(j+i)%6]!,3);
      frond(p[0],p[1]+.025,p[2],.119,.091,.075,a,greens[(j+i+1)%6]!);
    }
  }

  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.93,vertexColors:true});
  // Keep the authored gradient rather than re-baking a uniform material tint.
  mat.userData.noShadow=true;
  const mesh=new T.Mesh(geo,mat);
  mesh.name="neighborhood_static_batch";mesh.userData.skipVillaPicking=true;mesh.castShadow=false;mesh.receiveShadow=true;
  G.add(mesh);
  return G;
}
