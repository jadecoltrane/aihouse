import * as T from "three";

const WATERFALL = "garden_waterfall";
const STATIC_TIME = .41;
const POOL_Y = .20;
const STOPS = 8;
const TAU = Math.PI * 2;

// Match the villa renderer's logarithmic depth. Linear window depth made
// the transparent sheets fail their depth test against the stone and lawn.
const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec2 waterKind;
  attribute vec2 waterDirection;
  uniform float waterTime;
  varying vec2 vWater;
  varying vec2 vKind;
  void main(){
    vec3 p=position;
    vWater=uv;
    vKind=waterKind;
    if(waterKind.x<.5){
      // Keep both attachment points planted while the falling film shivers.
      float sway=sin(6.2831853*(uv.y*2.3-waterTime*.875+waterKind.y));
      float span=sin(3.14159265*uv.y);
      p.xz+=waterDirection*.012*span*sway;
    }
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
    #include <logdepthbuf_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float waterTime;
  uniform vec3 paleAqua;
  uniform vec3 softFoam;
  uniform float waterNight,waterRest;
  varying vec2 vWater;
  varying vec2 vKind;
  const float tau=6.2831853;
  void main(){
    vec3 color;
    float opacity;
    if(vKind.x<.5){
      float u=vWater.x, v=vWater.y;
      float border=smoothstep(0.0,.15,u)*(1.0-smoothstep(.85,1.0,u));
      float streak=.5+.5*sin(tau*(u*3.8+sin(v*5.0+vKind.y)*.2));
      float flow=.5+.5*sin(tau*(v*5.0-waterTime*1.25+vKind.y+u*.16));
      float second=.5+.5*sin(tau*(v*2.15-waterTime*.75+u*.34));
      float droplets=smoothstep(.78,.99,flow*second);
      float bracket=smoothstep(.0,.08,v)*(1.0-smoothstep(.93,1.0,v));
      color=mix(paleAqua,softFoam,.39+.50*streak);
      opacity=border*bracket*(.34+.15*streak+.12*flow+.15*droplets);
    }else{
      vec2 fromImpact=vWater*2.0-1.0;
      float radius=length(fromImpact);
      float theta=atan(fromImpact.y,fromImpact.x);
      float edge=1.0-smoothstep(.75,1.0,radius);
      float ring=fract(radius*2.8-waterTime*.875+vKind.y*.2);
      float crest=(1.0-smoothstep(.045,.14,abs(ring-.44)))*
                  smoothstep(.14,.38,radius)*edge;
      float fizz=(.5+.5*sin(theta*10.0+radius*18.0))*
                 (.72+.28*sin(tau*(waterTime*1.375+vKind.y)));
      float foam=(1.0-smoothstep(.08,.39,radius))*(.44+.42*fizz);
      color=mix(paleAqua,softFoam,.76+.19*foam);
      opacity=.38*crest+.64*foam;
    }
    // Falling water is not a lamp. At night retain subdued moonlit
    // highlights; after bedtime remove most of the luminous white foam.
    color*=mix(vec3(1.),vec3(.32,.42,.53),waterNight);
    color*=mix(1.,.46,waterRest);
    opacity*=mix(1.,.73,waterNight)*mix(1.,.58,waterRest);
    if(opacity<.008)discard;
    #include <logdepthbuf_fragment>
    gl_FragColor=vec4(color,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Narrow sheets fall from the scalloped upper/lower lips (.24/.34 radii)
 * into the lower bowl and the .20H pool surface.
 * Ripple/foam patches end before the inner stone rim; all share one draw.
 */
export function makeGardenWaterfall(cx:number,cz:number,radius:number,scale=1){
  const p:number[]=[], uv:number[]=[], role:number[]=[], direction:number[]=[], indices:number[]=[];
  const point=(x:number,y:number,z:number,u:number,v:number,kind:number,seed:number,dx:number,dz:number)=>{
    const id=p.length/3;
    p.push(x,y,z);uv.push(u,v);role.push(kind,seed);direction.push(dx,dz);return id;
  };
  const addQuad=(a:number,b:number,c:number,d:number)=>indices.push(a,b,c,a,c,d);
  const ids:T.Vector2[]=[];
  for(let i=0;i<STOPS;i++){
    const ang=i*TAU/STOPS+.12+.08*Math.sin(i*2.35);
    const dx=Math.cos(ang), dz=Math.sin(ang);
    const upper=i%2===0;
    ids.push(new T.Vector2(dx,dz));
    const fall=(startR:number,startY:number,endR:number,endY:number,halfWidth:number,offset:number)=>{
      const cols=5,rows=13,base=p.length/3;
      for(let j=0;j<=rows;j++){
        const v=j/rows,r=startR+(endR-startR)*v;
        const y=startY-(startY-endY)*(v*.37+v*v*.63);
        for(let k=0;k<=cols;k++){
          const u=k/cols,q=ang+offset+(u-.5)*halfWidth*2.0*(1.0+.16*Math.sin(v*3.14159));
          point(Math.cos(q)*r,y,Math.sin(q)*r,u,v,0,i*.137+offset,-dz,dx);
        }
      }
      for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
        const m=base+j*(cols+1)+k;
        addQuad(m,m+1,m+cols+2,m+cols+1);
      }
    };
    // Start just outside the scalloped bowl lips. The smaller, thinner
    // cascades leave the carved stone visible rather than forming a curtain.
    fall(.35*scale,.688,.47*scale,POOL_Y+.006,.13+.014*Math.sin(i*4.0),0);
    fall(.248*scale,.921,.292*scale,.689,.11,.14);
  }
  for(const [i,unit] of ids.entries()){
    const spot=unit.clone().multiplyScalar(.47*scale);
    const width=Math.min(.13,radius-.47*scale-.03);
    const base=p.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]] as const){
      point(spot.x+(2*u-1)*width,POOL_Y+.008+i*.00026,spot.y+(2*v-1)*width,u,v,1,i*.137,0,0);
    }
    addQuad(base,base+1,base+2,base+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(p,3));
  // Keep the standard attributes used by the villa measurement script.
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setAttribute("waterKind",new T.Float32BufferAttribute(role,2));
  geo.setAttribute("waterDirection",new T.Float32BufferAttribute(direction,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  if(geo.boundingSphere)geo.boundingSphere.radius+=.013; // shader motion is at most .012H
  const mat=new T.ShaderMaterial({
    name:"garden_waterfall_surface",vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{
      waterTime:{value:STATIC_TIME},
      waterNight:{value:0},waterRest:{value:0},
      paleAqua:{value:new T.Color(0x90bcc1)},
      softFoam:{value:new T.Color(0xf5f9f5)},
    },
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.position.set(cx,0,cz);
  mesh.name=WATERFALL;
  mesh.castShadow=mesh.receiveShadow=false;
  mesh.renderOrder=4;
  return mesh;
}

/** Bind once after buildVilla; tick in render, never in the shadow loop. */
export function bindGardenWaterfall(root:T.Object3D){
  const node=root.getObjectByName(WATERFALL);
  if(!(node instanceof T.Mesh) || !(node.material instanceof T.ShaderMaterial))return (_dtSeconds:number,_reducedMotion:boolean,_camera?:T.Camera,_night=0,_awake=1)=>{};
  const clock=node.material.uniforms.waterTime;
  const night=node.material.uniforms.waterNight,rest=node.material.uniforms.waterRest;
  if(!clock)return (_dtSeconds:number,_reducedMotion:boolean,_camera?:T.Camera,_night=0,_awake=1)=>{};
  node.updateWorldMatrix(true,false);
  const sphere=node.geometry.boundingSphere?.clone().applyMatrix4(node.matrixWorld);
  const frustum=new T.Frustum(), worldToClip=new T.Matrix4();
  let elapsed=STATIC_TIME;
  return (dtSeconds:number,reducedMotion:boolean,camera?:T.Camera,dark=0,awake=1)=>{
    if(night)night.value=dark;
    if(rest)rest.value=dark*(1-awake);
    if(reducedMotion){
      if(elapsed!==STATIC_TIME)clock.value=elapsed=STATIC_TIME;
      return;
    }
    // In cutaway we can skip the clock completely if the courtyard is
    // hidden or outside the phone's framing. Frustum uses the last rendered
    // camera matrix to avoid forcing an extra world transform update.
    for(let p:T.Object3D|null=node;p;p=p.parent)if(!p.visible)return;
    if(camera&&sphere){
      frustum.setFromProjectionMatrix(worldToClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      if(!frustum.intersectsSphere(sphere))return;
    }
    if(Number.isFinite(dtSeconds)&&dtSeconds>0){
      elapsed=(elapsed+Math.min(dtSeconds,.1))%64;
      clock.value=elapsed;
    }
  };
}
