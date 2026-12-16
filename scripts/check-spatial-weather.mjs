import assert from "node:assert/strict";
import {createWeatherEffects,PRECIPITATION_SHELTER} from "../client/src/house/weatherEffects.ts";
import {VILLA_PROTECTED_INTERIOR, LAYOUT} from "../client/src/house/villaConfig.ts";

const protectedBy=(x,y,z)=>PRECIPITATION_SHELTER.some(({cx,cz,hx,hz,top})=>Math.abs(x-cx)<hx&&Math.abs(z-cz)<hz&&y<top);
for(const {min,max,zone} of VILLA_PROTECTED_INTERIOR)
  for(const x of [min[0],max[0]])for(const z of [min[2],max[2]])
    assert(protectedBy(x,max[1],z),zone+" interior must stay dry to its protected bounds");
assert(!protectedBy(LAYOUT.fence.x1,1,LAYOUT.fence.z1),"outside grounds still receive precipitation");
for(const mobile of [true,false]){
  const effects=createWeatherEffects(mobile);
  try{
    for(const batch of effects.group.children){
      const shader=batch.material.vertexShader;
      assert(shader.includes("float shelter=max(")&&shader.includes("vAlpha=(1.-shelter*(1.-drip))"));
      for(const region of PRECIPITATION_SHELTER)
        assert(shader.includes("step("+region.top.toFixed(4)+",p.y)"),"both roof masks feed both shaders");
      const positions=batch.geometry.attributes.position;
      for(let i=0;i<positions.count;i++)if(positions.getY(i)<0)
        assert(positions.getX(i)>LAYOUT.main.x1,"eave drip seeds may not be placed inside the outer wall");
    }
  }finally{effects.dispose();}
}
console.log("Weather: shared house/tea bounds keep rain and snow outside in both quality modes.");
