import * as T from "three";
import { HEARTH_FLAME_NAME } from "./livingHearth";

export const TEA_STEAM_NAME = "ambient_tea_steam";
const CURTAIN_MOTION_ATTR = "curtainMotion";
// Combined bound: 7.2 cm lateral, 4.5 cm inward, 1.2 cm lift.
const CURTAIN_MAX_BILLOW = .086;

/**
 * Attach deformation data before the real villa batches geometry. The wall-facing normal
 * is in the controlled wall group's XZ basis; window rotation and position are baked
 * during materials batching. This is not the surface normal (which varies at edges).
 */
export function markBreathingCurtain(
  geometry:T.BufferGeometry,facing:"n"|"s"|"w"|"e"|readonly [number,number],top:number,tie:number,bottom:number,phase:number,
){
  const p=geometry.getAttribute("position");
  const data=new Float32Array(p.count*4);
  const [xx,zz]=typeof facing==="string"
    ? [facing==="e"?1:facing==="w"?-1:0, facing==="s"?1:facing==="n"?-1:0] as const
    : facing; // Outward unit vector (XZ) for non-axis-aligned bays.
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    // Top rail and tie stay still, with the greatest billow along the hanging hem.
    const above=y>=tie;
    const f=above?(top-y)/(top-tie):(tie-y)/(tie-bottom);
    const u=Math.min(1,Math.max(0,f));
    const strength=above ? .33*Math.sin(Math.PI*u) : u*u;
    data[i*4]=strength;
    data[i*4+1]=phase;
    data[i*4+2]=xx;
    data[i*4+3]=zz;
  }
  geometry.setAttribute(CURTAIN_MOTION_ATTR,new T.BufferAttribute(data,4));
}

/** A single small, camera-facing batch of two steam wisps, grounded on a real cup. */
export function makeTeaSteam(x:number,y:number,z:number){
  const p:number[]=[], uv:number[]=[], indices:number[]=[];
  let vertex=0;
  for(let w=0;w<2;w++){
    for(const [xx,yy] of [[-1,0],[1,0],[1,1],[-1,1]]){
      p.push(xx!,yy!,w);uv.push(xx!*.5+.5,yy!);
    }
    indices.push(vertex,vertex+1,vertex+2,vertex,vertex+2,vertex+3);
    vertex+=4;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:true,
    uniforms:{uTeaTime:{value:0}},
    vertexShader:`
      varying vec2 vTeaUV;
      varying float vTeaWisp;
      void main(){
        vTeaUV=uv;
        vTeaWisp=position.z;
        vec4 origin=modelViewMatrix*vec4(0.,0.,0.,1.);
        vec3 vertical=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));
        // Keep the soft ribbon camera-readable but always raise it in room Y.
        vec3 horizontal=cross(vertical,vec3(0.,0.,1.));
        horizontal=length(horizontal)>.01?normalize(horizontal):vec3(1.,0.,0.);
        float span=mix(.178,.137,vTeaWisp);
        origin.xyz+=vertical*position.y*span + horizontal*position.x*.066;
        gl_Position=projectionMatrix*origin;
      }
    `,
    fragmentShader:`
      uniform float uTeaTime;
      varying vec2 vTeaUV;
      varying float vTeaWisp;
      void main(){
        float h=vTeaUV.y;
        float j=vTeaWisp;
        float wave=6.28318*(h*.76-uTeaTime*.23)+j*2.2;
        float sway=(.035+.16*h)*sin(wave)+j*.11;
        float thickness=.049+h*.09;
        float ribbon=(vTeaUV.x-.5-sway)/thickness;
        float soft=exp(-2.35*ribbon*ribbon)*smoothstep(.0,.14,h)*(1.-smoothstep(.43,.98,h));
        float puff=.57+.43*sin(wave*.63-h*2.35);
        float alpha=soft*(.105+.075*puff)*mix(1.,.72,j);
        gl_FragColor=vec4(.83,.765,.68,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.name=TEA_STEAM_NAME;
  mesh.userData.nonPhysicalWalk=true;
  mesh.position.set(x,y,z);
  mesh.castShadow=false;
  mesh.receiveShadow=false;
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,.087,0),.118); // Bounds the actual shader geometry.
  // The surrounding exterior glass and the tea roof still depth-test as before.
  mesh.renderOrder=12;
  mesh.visible=false; // Static/offline or reduced-motion render remains unchanged.
  return mesh;
}

/** Bind after construction (curtain mesh batched names may differ, attributes are retained). */
export function bindIndoorLife(root:T.Object3D){
  const curtainClock={value:0}, curtainAmount={value:0},bathClock={value:0};
  const bathMaterials=new Set<T.Material>();
  const curtainMaterials=new Set<T.Material>();
  let steam:T.Mesh|undefined, flame:T.ShaderMaterial|undefined, curtainBatches=0;
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||Array.isArray(o.material))return;
    if(o.name===TEA_STEAM_NAME){steam=o;return;}
    if(o.name===HEARTH_FLAME_NAME&&o.material instanceof T.ShaderMaterial){flame=o.material;return;}
    if(o.material.userData.bathWater)bathMaterials.add(o.material);
    if(!o.geometry.getAttribute(CURTAIN_MOTION_ATTR))return;
    curtainMaterials.add(o.material);
    curtainBatches++;
    o.geometry.computeBoundingBox();
    o.geometry.computeBoundingSphere();
    o.geometry.boundingBox?.expandByScalar(CURTAIN_MAX_BILLOW);
    if(o.geometry.boundingSphere)o.geometry.boundingSphere.radius+=CURTAIN_MAX_BILLOW;
  });
  for(const m of bathMaterials){
    const prior=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+"-attic-bath-ripple-v1";
    m.onBeforeCompile=(shader,renderer)=>{
      prior.call(m,shader,renderer);shader.uniforms.bathClock=bathClock;
      shader.vertexShader="varying vec2 vBathPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvBathPoint=(modelMatrix*vec4(position,1.)).xz;");
      shader.fragmentShader="uniform float bathClock; varying vec2 vBathPoint;\n"+shader.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
        float ripple=sin(vBathPoint.x*32.+vBathPoint.y*19.+bathClock*.8)*sin(vBathPoint.y*35.-bathClock*.6);
        diffuseColor.rgb*=1.+.075*ripple;
      `);
    };
    m.needsUpdate=true;
  }
  for(const m of curtainMaterials){
    const previous=m.onBeforeCompile;
    const beforeKey=m.customProgramCacheKey();
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      shader.uniforms.uCurtainClock=curtainClock;
      shader.uniforms.uCurtainAmount=curtainAmount;
      shader.vertexShader=`
        attribute vec4 curtainMotion;
        uniform float uCurtainClock;
        uniform float uCurtainAmount;
      `+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec2 outward=curtainMotion.zw;
        vec2 along=vec2(outward.y,-outward.x);
        float angle=uCurtainClock*1.60 + curtainMotion.y - position.y*1.52;
        float swing=.82*sin(angle) + .18*sin(angle*1.82+.54);
        float puff=.5+.5*sin(angle+.84);
        float weight=curtainMotion.x * uCurtainAmount;
        // Lateral motion stays visible even looking straight at the window.
        // Normal displacement always points into the room, away from glass.
        transformed.xz += weight*(along*(.83*swing) - outward*(.52*puff));
        transformed.y += weight*.13*swing*swing;
      `);
    };
    m.customProgramCacheKey=()=>beforeKey+"|villa-curtain-billow-v2";
    m.needsUpdate=true;
  }
  const steamUniform=(steam?.material as T.ShaderMaterial|undefined)?.uniforms.uTeaTime;
  const flameTime=flame?.uniforms.uHearthTime;
  const hearth=root.getObjectByName(HEARTH_FLAME_NAME);
  let awake=1;
  return {
    setAwake(value:number){awake=value;if(hearth)hearth.visible=value>.05;},
    curtainBatches,
    teaSteam:!!steam,
    update(elapsedSeconds:number,reducedMotion:boolean,cameraInMotion=false){
      const t=Number.isFinite(elapsedSeconds)?elapsedSeconds:0;
      curtainClock.value=t;
      bathClock.value=reducedMotion||awake<.01?0:t;
      if(flameTime)flameTime.value=reducedMotion?.42:t;
      curtainAmount.value=reducedMotion?0:CURTAIN_MAX_BILLOW;
      if(steam&&steamUniform){
        steam.visible=awake>.05&&!reducedMotion&&!cameraInMotion;
        steamUniform.value=t;
      }
    },
  };
}
