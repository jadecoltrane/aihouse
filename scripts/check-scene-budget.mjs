import assert from "node:assert/strict";
import {scenePixelRatio,shouldPaintScene,shouldRefreshVillaShadow,MOBILE_SCENE_PIXEL_BUDGET,MOBILE_INTERACTIVE_PIXEL_BUDGET,MOBILE_INTERACTIVE_DPR} from "../client/src/sceneBudget.ts";
for(const [w,h,d] of [[390,844,3],[430,932,3],[932,430,3],[810,1080,2.0],[1310,1400,2.0]]){
 const ratio=scenePixelRatio(w,h,d,true);
 const moving=scenePixelRatio(w,h,d,true,true);
 assert(ratio<=1.5&&ratio<=d);
 assert(w*h*ratio*ratio<=MOBILE_SCENE_PIXEL_BUDGET+1e-5);
 assert(moving<=MOBILE_INTERACTIVE_DPR&&moving<=ratio);
 assert(w*h*moving*moving<=MOBILE_INTERACTIVE_PIXEL_BUDGET+1e-5);
}
assert.equal(scenePixelRatio(1920,1080,2,false),scenePixelRatio(1920,1080,2,false,true));
const idlePixels=(390*844)*scenePixelRatio(390,844,3,true)**2;
const movePixels=(390*844)*scenePixelRatio(390,844,3,true,true)**2;
assert(movePixels===390*844);
assert(movePixels < idlePixels*.60);
let idle=0,last=-Infinity;
for(let i=0;i<120;i++){const now=i*1000/60;if(shouldPaintScene(now,last,true,false,false)){idle++;last=now;}}
assert(idle>=59&&idle<=61);
assert(shouldPaintScene(16,0,true,true,false));
assert(shouldPaintScene(16,0,true,false,true));
assert(!shouldPaintScene(16,0,true,false,false));
assert(shouldPaintScene(16,0,false,false,false));
assert(!shouldRefreshVillaShadow(true,true,true));
assert(shouldRefreshVillaShadow(true,true,false));
assert(shouldRefreshVillaShadow(true,false,true));
assert(!shouldRefreshVillaShadow(false,true,false));
console.log("Scene budget OK: mobile orbit pixels",Math.round(movePixels),"vs",Math.round(idlePixels),"settled; forced/full-frequency active paint, ~30 idle and desktop behavior preserved.");
