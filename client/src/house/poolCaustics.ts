import * as T from "three";
import type { DayPhase } from "../houseConfig";
import { blendColor, singlePhase, weighted, type PhaseWeights } from "./continuousEnvironment";
import { FOUNTAIN_WATER_PHASE } from "./villaConfig";

/** 泳池水色 = 喷泉水色（主人 2026-12-20）：同一份
 *  FOUNTAIN_WATER_PHASE 色板按昼夜权重混合，shader 只在其上叠
 *  焦散波光，不再自带一套夜色（旧夜色近黑墨绿，与喷泉两色）。 */
const POOL_WATER_COLORS=[
  new T.Color(FOUNTAIN_WATER_PHASE.morning),
  new T.Color(FOUNTAIN_WATER_PHASE.day),
  new T.Color(FOUNTAIN_WATER_PHASE.dusk),
  new T.Color(FOUNTAIN_WATER_PHASE.night),
] as const;

type PoolBounds={x:number;z:number;rx:number;rz:number;water:number};
const REST=2.7, PERIOD=32;
const TAU=Math.PI*2;

/** Small, tileable ridge mask: a one-off CPU bake, not noise or a simulation
 * per frame. The two graphics samples only run on the raised pool surface. */
export function makePoolCausticMask(){
  const side=112,cells=6;
  const seed=(x:number,z:number,k:number)=>{
    const a=((x%cells)+cells)%cells,b=((z%cells)+cells)%cells;
    const t=Math.sin(a*127.1+b*311.7+k*128.3)*43758.5453;
    return t-Math.floor(t);
  };
  const points=Array.from({length:cells*cells},(_,i)=>{
    const x=i%cells,z=Math.floor(i/cells);
    return [.15+.70*seed(x,z,1),.15+.70*seed(x,z,2)] as const;
  });
  const data=new Uint8Array(side*side);
  for(let py=0;py<side;py++)for(let px=0;px<side;px++){
    const u=(px+.5)/side*TAU,v=(py+.5)/side*TAU;
    // Keep a seamless, gently bowed network rather than polygon lines.
    const x=(px+.5)/side*cells+.17*Math.sin(2*v+u)+.08*Math.sin(3*u-v);
    const z=(py+.5)/side*cells+.15*Math.cos(2*u-v)+.08*Math.sin(3*v+u);
    const x0=Math.floor(x),z0=Math.floor(z);
    let first=1e4,second=1e4;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const a=x0+i,b=z0+j;
      const p=points[(((b%cells)+cells)%cells)*cells+((a%cells)+cells)%cells]!;
      const d=(a+p[0]-x)**2+(b+p[1]-z)**2;
      if(d<first){second=first;first=d;}else if(d<second)second=d;
    }
    const width=Math.sqrt(second)-Math.sqrt(first);
    const q=T.MathUtils.clamp(1-width/.145,0,1);
    data[py*side+px]=Math.round((q*q*(3-2*q)*.78+q*.22)*255);
  }
  const tex=new T.DataTexture(data,side,side,T.RedFormat,T.UnsignedByteType);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

export function installPoolCaustics(mat:T.MeshBasicMaterial,pool:PoolBounds){
  const poolClock={value:REST};
  const poolNight={value:0},poolAwake={value:1};
  const poolWaterColor={value:new T.Color(FOUNTAIN_WATER_PHASE.day)};
  const mask=makePoolCausticMask();
  const prior=mat.onBeforeCompile,cache=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>cache+"-pool-caustics-v4";
  mat.onBeforeCompile=(shader,renderer)=>{
    prior.call(mat,shader,renderer);
    shader.uniforms.poolClock=poolClock;
    shader.uniforms.poolNight=poolNight;shader.uniforms.poolAwake=poolAwake;
    shader.uniforms.poolWaterColor=poolWaterColor;
    shader.uniforms.poolMask={value:mask};
    shader.vertexShader=shader.vertexShader
      .replace("#include <common>","#include <common>\nvarying vec3 vPoolPoint;")
      .replace("#include <begin_vertex>",`#include <begin_vertex>
        vec2 poolLocal=position.xz-vec2(${pool.x.toFixed(3)},${pool.z.toFixed(3)});
        float poolFace=(1.0-step(0.00065,abs(position.y-${pool.water.toFixed(3)})))
                       *(1.0-step(${(pool.rx+.002).toFixed(3)},abs(poolLocal.x)))
                       *(1.0-step(${(pool.rz+.002).toFixed(3)},abs(poolLocal.y)));
        vPoolPoint=vec3(poolLocal,poolFace);`);
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>",`#include <common>
        varying vec3 vPoolPoint;
        uniform sampler2D poolMask;
        uniform float poolClock, poolNight,poolAwake;
        uniform vec3 poolWaterColor;`)
      .replace("#include <opaque_fragment>",`
        if(vPoolPoint.z>.995){
          vec2 p=vPoolPoint.xy;
          float a=poolClock*0.1963495408;
          vec2 bent=vec2(sin(p.y*3.22+a*2.),cos(p.x*2.49-a*2.))*.026;
          vec2 uvA=p*vec2(.285,.315)+vec2(.42,.61)+bent+poolClock*vec2(.03125,-.03125);
          vec2 uvB=mat2(.88,-.48,.48,.88)*p*vec2(.38,.36)-bent*.68+poolClock*vec2(-.03125,.0);
          float lattice=texture2D(poolMask,uvA).r;
          float flicker=texture2D(poolMask,uvB).r;
          float edges=pow(abs(p.x)/${pool.rx.toFixed(3)},3.)+pow(abs(p.y)/${pool.rz.toFixed(3)},3.);
          float shore=smoothstep(.22,1.,edges);
          // Broken glints instead of a continuous bright cellular grid.
          float web=lattice*(.18+.82*flicker);
          float rest=poolNight*(1.-poolAwake);
          vec3 poolColor=poolWaterColor*mix(.90,1.10,shore);
          float edgeLight=smoothstep(.35,.96,edges);
          vec3 underwater=vec3(.012,.10,.125)*(.42+.58*edgeLight);
          poolColor+=underwater*poolNight*poolAwake;
          vec3 glint=mix(vec3(.40,.83,.94),vec3(.18,.43,.52),poolNight);
          outgoingLight=poolColor*mix(1.,.80,rest)+glint*web*mix(.36,.16,poolNight)*mix(1.,.3,rest);
        }
        #include <opaque_fragment>`);
  };
  mat.addEventListener("dispose",()=>mask.dispose());
  let elapsed=REST;
  const setMix=(w:PhaseWeights)=>{
    poolNight.value=weighted(w,[0,0,.48,1]);
    blendColor(poolWaterColor.value,w,POOL_WATER_COLORS);
  };
  return {
    setAwake(value:number){poolAwake.value=value;},
    setMix,setPhase:(phase:DayPhase)=>setMix(singlePhase(phase)),
    tick(dt:number,reduce:boolean){
      if(reduce){poolClock.value=elapsed=REST;return;}
      if(Number.isFinite(dt)&&dt>0)poolClock.value=elapsed=(elapsed+Math.min(dt,.1))%PERIOD;
    },
  };
}

export function bindPoolCaustics(root:T.Object3D){
  const node=root.getObjectByName("malibu_sea_and_pool_batch");
  const data=node?.userData.poolCaustics as {
    tick:(dt:number,reduce:boolean)=>void; pool:PoolBounds;
  } | undefined;
  if(!node||!data)return (_dt:number,_reduced:boolean,_camera?:T.Camera)=>{};
  const {pool,tick}=data;
  const sphere=new T.Sphere(new T.Vector3(pool.x,pool.water,pool.z),Math.hypot(pool.rx,pool.rz));
  const frustum=new T.Frustum(),worldToClip=new T.Matrix4();
  node.updateWorldMatrix(true,false);sphere.applyMatrix4(node.matrixWorld);
  return (dt:number,reduced:boolean,camera?:T.Camera)=>{
    if(reduced){tick(0,true);return;}
    for(let p:T.Object3D|null=node;p;p=p.parent)if(!p.visible)return;
    if(camera){
      frustum.setFromProjectionMatrix(worldToClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      if(!frustum.intersectsSphere(sphere))return;
    }
    tick(dt,false);
  };
}
