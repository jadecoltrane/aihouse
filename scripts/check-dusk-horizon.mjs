import assert from "node:assert/strict";
import { createCoastalDuskSky,phaseLook } from "../client/src/house/sunlitSky.ts";
import { coastalHorizon } from "../client/src/houseConfig.ts";
const stops=[],clouds=[],moon=[];
const makeGradient=(list)=>({addColorStop:(at,tint)=>list.push([at,tint])});
const ctx={
  createLinearGradient:()=>makeGradient(stops),
  createRadialGradient:()=>makeGradient(clouds),
  fillRect(){},save(){},restore(){},translate(){},scale(){},rotate(){},beginPath(){},closePath(){},fill(){},arc(x,y,r){moon.push([x,y,r]);},
};
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const look=phaseLook("dusk");
const sky=createCoastalDuskSky();assert(sky&&!sky.generateMipmaps);
assert.equal(stops[0][0],0);assert.equal(stops.at(-1)[0],1);
assert(stops.every(([_,hex])=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)].every(v=>v<222)));
for(const w of [true,false]){
 const {color,near,far}=coastalHorizon("dusk",look.fogNear,look.fogFar,w,look.bg);
 assert.equal(color,look.bg);
 for(const y of [.543,.569])assert(stops.some(([s,t])=>s===y&&t===color));
 assert(near>=52&&far>near+30);
}
assert(clouds.length>10&&clouds.every(([,t])=>t.startsWith("rgba(")&&!t.includes("255")));
assert.equal(moon.length,2);assert(moon.every(([x,y,r])=>r<3&&r>1),"tiny crescent is retained at twilight");
sky.dispose();
console.log("Dusk gradient and distance fog meet at the same mauve horizon, no white exposure strip.");
