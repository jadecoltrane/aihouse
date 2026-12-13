import * as THREE from "three";
import type { DayPhase } from "./houseConfig";

// GLBs arrive after the static room bounce pass. Add diffuse fill only to
// their own mapped surfaces, not the room, glass or the renderer exposure.
export function actorLight(){
  const gain={value:0};
  function bind(model:THREE.Object3D){
    const bound=new Set<THREE.MeshStandardMaterial>();
    model.traverse(node=>{
      if(!(node instanceof THREE.Mesh))return;
      for(const material of Array.isArray(node.material)?node.material:[node.material]){
        if(!(material instanceof THREE.MeshStandardMaterial)||bound.has(material))continue;
        bound.add(material);
        const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
        material.customProgramCacheKey=()=>key+"-actor-softbox-v1";
        material.onBeforeCompile=(shader,renderer)=>{
          previous.call(material,shader,renderer);
          shader.uniforms.actorBounce=gain;
          shader.fragmentShader="uniform float actorBounce;\n"+shader.fragmentShader.replace(
            "#include <opaque_fragment>",`
              float softbox=.68+.32*max(0.,dot(normal,vec3(-.24,.37,.897)));
              vec3 warmTint=mix(vec3(1.,.886,.775),vec3(1.,.77,.57),step(.5,actorBounce));
              outgoingLight+=actorBounce*softbox*(diffuseColor.rgb+vec3(.028,.022,.018))*warmTint;
              #include <opaque_fragment>`);
        };
      }
    });
  }
  return {bind,set(phase:DayPhase){gain.value=phase==="night" ? .75 : phase==="dusk" ? .21 : phase==="morning" ? .07 : 0;}};
}
