import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Member="chii"|"gemini"|"gpt"|"grok";
const tones={
  chii:{hair:0xffdeb2,outfit:0xf6bacd,accent:0xfff2e2,skin:0xffddc4},
  gemini:{hair:0xf4dda0,outfit:0xa4d2bc,accent:0xedfaf0,skin:0xffd8b4},
  gpt:{hair:0xb7867c,outfit:0xb9aace,accent:0xefe6fa,skin:0xffd7cf},
  grok:{hair:0x352e45,outfit:0x655075,accent:0xd7a8bd,skin:0xf4ccca},
} as const;

/** A grounded, inexpensive presence marker for absent models, unique to each resident. */
export function openingActorFallback(id:Member,seated:boolean){
  const g=new T.Group();g.name="opening_proxy_"+id;
  const pal=tones[id],mat=(color:number)=>new T.MeshStandardMaterial({color,roughness:.88});
  const hair=mat(pal.hair),outfit=mat(pal.outfit),accent=mat(pal.accent),skin=mat(pal.skin),face=mat(0x514759);
  const sphere=(m:T.Material,x:number,y:number,z:number,rx:number,ry:number,rz:number)=>{
    const n=new T.Mesh(new T.SphereGeometry(1,8,5),m);n.position.set(x,y,z);n.scale.set(rx,ry,rz);g.add(n);return n;
  };
  const lift=seated?-.10:0;
  sphere(hair,0,.758+lift,-.010,.164,.177,.143);
  sphere(skin,0,.744+lift,.047,.137,.143,.115);
  sphere(hair,0,.844+lift,.054,.140,.055,.112);
  for(const a of [-1,1]){
    const side=sphere(hair,a*.136,.721+lift,-.017,.043,id==="chii"?.182:.078,.058);
    if(id==="chii")side.rotation.z=-a*.13;
    sphere(face,a*.047,.751+lift,.153,.012,.017,.006);
    sphere(skin,a*.138,.515+lift,.032,.036,.073,.042).rotation.z=a*.22;
    sphere(accent,a*.080,seated?.124:.101,seated?.133:.022,.053,seated?.068:.101,.053);
    sphere(outfit,a*.084,.043,seated?.165:.054,.058,.043,.074);
  }
  const skirt=new T.Mesh(new T.CylinderGeometry(.082,.156,.240,10),outfit);
  skirt.position.set(0,.399+lift,0);g.add(skirt);
  sphere(accent,0,.515+lift,.040,.072,.051,.060);
  // Every stock proxy uses five materials; bake its same-material pieces
  // so slow-load mobile rendering does not create a draw for every button.
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  for(const child of [...g.children]){
    if(!(child instanceof T.Mesh)||Array.isArray(child.material))continue;
    child.updateMatrix();
    const parts=batches.get(child.material)??[];
    parts.push(child.geometry.applyMatrix4(child.matrix));
    batches.set(child.material,parts);child.removeFromParent();
  }
  for(const [material,parts] of batches){
    const merged=mergeGeometries(parts);
    if(merged){
      g.add(new T.Mesh(merged,material));parts.forEach(geo=>geo.dispose());
    }else for(const geo of parts)g.add(new T.Mesh(geo,material));
  }
  return g;
}

export function bindOpeningActorReveal(root:T.Object3D,value:{value:number},proxy=false){
  const materials=new Set<T.Material>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const list:T.Material[]=Array.isArray(o.material)?o.material:[o.material];
    for(const material of list){
      if(materials.has(material))continue;materials.add(material);
      const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.customProgramCacheKey=()=>key+(proxy?"-villa-opening-proxy-v1":"-villa-opening-model-v1");
      material.onBeforeCompile=(shader,renderer)=>{
        previous.call(material,shader,renderer);
        shader.uniforms.openingActorReveal=value;
        shader.fragmentShader="uniform float openingActorReveal;\n"+shader.fragmentShader.replace(
          "#include <opaque_fragment>",`
           if (openingActorReveal > 0. && openingActorReveal < 1.) {
             float revealCell=fract(dot(floor(gl_FragCoord.xy),vec2(.754877666,.569840296)));
             if (${proxy?"revealCell < openingActorReveal":"revealCell >= openingActorReveal"}) discard;
           }
           #include <opaque_fragment>`);
      };
    }
  });
}
