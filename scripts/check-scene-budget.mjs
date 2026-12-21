import assert from "node:assert/strict";
import {hasActiveWeatherFrame,stableScenePixelRatio,MOBILE_STABLE_PIXEL_BUDGET,scenePixelRatio,shouldPaintScene,shouldRefreshVillaShadow,MOBILE_SCENE_PIXEL_BUDGET,MOBILE_INTERACTIVE_PIXEL_BUDGET,MOBILE_INTERACTIVE_DPR} from "../client/src/sceneBudget.ts";
// Desktop sizes included: since 2026-12-21 desktop uses the same
// budget logic as mobile, so large viewports obey the same caps.
for(const [w,h,d] of [[390,844,3],[430,932,3],[932,430,3],[810,1080,2.0],[1310,1400,2.0],[1920,1080,2],[2560,1440,2],[1512,982,2]]){
 const ratio=scenePixelRatio(w,h,d,true);
 const moving=scenePixelRatio(w,h,d,true,true);
 const stable=stableScenePixelRatio(w,h,d,true);
 assert(stable<=ratio);
 assert(w*h*stable*stable<=MOBILE_STABLE_PIXEL_BUDGET+1e-5,"shipping canvas pixel cap");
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
function samplePaints(refreshHz,dynamic){
  let paints=0,last=-Infinity;
  for(let i=0;i<refreshHz*2;i++){
    const now=i*1000/refreshHz;
    if(shouldPaintScene(now,last,true,false,false,dynamic)){paints++;last=now;}
  }
  return paints;
}
for(const hz of [60,120]){
  assert.equal(samplePaints(hz,false),30,"clear settled mobile scene paints at 15 fps");
  assert.equal(samplePaints(hz,true),60,"mobile weather/time blends retain 30 fps");
}
const clear={cloud:0,rain:0,snow:0,wind:.12,mist:0};
const rain={...clear,rain:.5}, snow={...clear,snow:.5};
assert(!hasActiveWeatherFrame(clear,clear,false));
assert(hasActiveWeatherFrame(clear,rain,false)&&hasActiveWeatherFrame(rain,clear,false));
assert(hasActiveWeatherFrame(clear,{...clear,cloud:.4},false));
assert(hasActiveWeatherFrame(clear,{...clear,mist:.2},false));
assert(hasActiveWeatherFrame(clear,{...clear,wind:.4},false));
assert(hasActiveWeatherFrame(rain,rain,false)&&hasActiveWeatherFrame(snow,snow,false));
assert(hasActiveWeatherFrame(clear,rain,true)&&!hasActiveWeatherFrame(rain,rain,true));
assert(shouldPaintScene(16,0,true,true,false));
assert(shouldPaintScene(16,0,true,false,true));
assert(!shouldPaintScene(16,0,true,false,false));
assert(shouldPaintScene(16,0,false,false,false));
assert(!shouldRefreshVillaShadow(true,true,true));
assert(shouldRefreshVillaShadow(true,true,false));
assert(shouldRefreshVillaShadow(true,false,true));
assert(!shouldRefreshVillaShadow(false,true,false));
assert.equal(MOBILE_STABLE_PIXEL_BUDGET,720000,"paid-down buffer budget is a shared visual/performance constraint");
console.log("Scene budget OK: fixed buffer ≤720k on phone and desktop sizes alike (unified budget); adaptive helper: orbit pixels",Math.round(movePixels),"vs",Math.round(idlePixels),"settled; forced/full-frequency active paint, 15 clear idle, 30 dynamic idle.");
