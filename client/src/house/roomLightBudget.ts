import * as T from "three";

// Three r187 unrolls all room lights on every Standard surface, even the sea.
// getDistanceAttenuation is exactly zero beyond a finite radius. Reject there
// before normalize/pow and the GGX evaluation; preserve Three's complete
// lighting and shadow path within range. An unlimited light has distance 0.
function guardedLighting(source:string) {
  const start=source.indexOf("getPointLightInfo( pointLight, geometryPosition, directLight );");
  const pragma=source.indexOf("#pragma unroll_loop_end",start);
  const end=source.lastIndexOf("}",pragma);
  // Fall back to native Three if its shader layout changes.
  if(start<0 || pragma<0 || end<=start || !source.slice(start,end).includes("RE_Direct(")) return null;
  // Retain a scope around each copy: the renderer expands this loop inline.
  return source.slice(0,start)+`{
    vec3 villaDelta = pointLight.position - geometryPosition;
    if (pointLight.distance <= 0.0 || dot(villaDelta, villaDelta) < pointLight.distance * pointLight.distance) {
      ${source.slice(start,end)}
    }
  }
  `+source.slice(end);
}

/** Call once after material and room effects are installed, before first render. */
export function bindRoomLightBudget(root:T.Object3D) {
  const block=guardedLighting(T.ShaderChunk.lights_fragment_begin);
  if(!block)return;
  const seen=new Set<T.MeshStandardMaterial>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    for(const mat of Array.isArray(o.material)?o.material:[o.material]){
      if(!(mat instanceof T.MeshStandardMaterial) || seen.has(mat))continue;
      seen.add(mat);
      const previous=mat.onBeforeCompile, key=mat.customProgramCacheKey();
      mat.customProgramCacheKey=()=>key+"|villa-point-radius-v1";
      mat.onBeforeCompile=(shader,renderer)=>{
        previous.call(mat,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace("#include <lights_fragment_begin>",block);
      };
    }
  });
}
