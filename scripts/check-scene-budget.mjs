import assert from "node:assert/strict";
import {scenePixelRatio,shouldPaintScene,MOBILE_SCENE_PIXEL_BUDGET} from "../client/src/sceneBudget.ts";
for(const [w,h,d] of [[390,844,3],[430,932,3],[932,430,3],[810,1080,2.0],[1310,1400,2.0]]){
 const ratio=scenePixelRatio(w,h,d,true);
 assert(ratio<=1.5&&ratio<=d);
 assert(w*h*ratio*ratio<=MOBILE_SCENE_PIXEL_BUDGET+1e-5);
}
let idle=0,last=-Infinity;
for(let i=0;i<120;i++){const now=i*1000/60;if(shouldPaintScene(now,last,true,false,false)){idle++;last=now;}}
assert(idle>=59&&idle<=61);
assert(shouldPaintScene(16,0,true,true,false));
assert(shouldPaintScene(16,0,true,false,true));
assert(!shouldPaintScene(16,0,true,false,false));
assert(shouldPaintScene(16,0,false,false,false));
console.log("Scene budget OK: ~30 idle FPS on phone, active movement/forced renders preserved, pixel cap enforced.");
