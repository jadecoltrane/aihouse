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
// 地平线无光带（2026-12-21 主人要求去掉细淡粉线）：每个停点都留在
// 蓝紫族（蓝通道不低于红通道），不许再出现粉色峰。
assert(stops.every(([_,hex])=>parseInt(hex.slice(5,7),16)>=parseInt(hex.slice(1,3),16)),
  "every dusk stop stays blue-purple, no pink horizon band");
for(const w of [true,false]){
 const {color,near,far}=coastalHorizon("dusk",look.fogNear,look.fogFar,w,look.bg);
 assert.equal(color,look.bg);
 // 蓝加紫一条渐变（2026-12-21）：雾色落在地平线下方的蓝紫灰停点上。
 assert(stops.some(([s,t])=>s===.56&&t===color),"dusk fog meets the blue-purple gradient below the horizon line");
 assert(near>=52&&far>near+30);
}
// 无天空纹理：不画云带（无径向渐变）、不在画布上画月亮（弯月在着色器里）。
assert.equal(clouds.length,0,"dusk sky is a clean gradient, no painted cloud ribbons");
assert.equal(moon.length,0,"crescent moon lives in the sky shader, not the dusk canvas");
sky.dispose();
console.log("Dusk blue-purple strip: clean gradient, no texture, no horizon light band, fog meets the blue-purple gradient.");
