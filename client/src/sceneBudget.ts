/** The scene already batches static decoration. Keep a separate per-frame cap for mobile. */
export const MOBILE_SCENE_PIXEL_BUDGET=1_050_000;
export const DESKTOP_SCENE_PIXEL_BUDGET=2_400_000;
// During motion, shade fewer fragments. After settling, restore the sharp still image.
export const MOBILE_INTERACTIVE_PIXEL_BUDGET=415_000;
export const MOBILE_INTERACTIVE_DPR=1.0;
export const MOBILE_IDLE_INTERVAL_MS=1000/30;

export function scenePixelRatio(cssWidth:number,cssHeight:number,deviceRatio:number,mobile:boolean,interactive=false){
  if(cssWidth<=0||cssHeight<=0)return 1;
  const mobileDrag=mobile&&interactive;
  const maxPixels=mobileDrag?MOBILE_INTERACTIVE_PIXEL_BUDGET:mobile?MOBILE_SCENE_PIXEL_BUDGET:DESKTOP_SCENE_PIXEL_BUDGET;
  const maxRatio=mobileDrag?MOBILE_INTERACTIVE_DPR:mobile?1.5:1.75;
  return Math.min(deviceRatio||1,maxRatio,Math.sqrt(maxPixels/(cssWidth*cssHeight)));
}

export function shouldPaintScene(nowMs:number,lastPaintMs:number,mobile:boolean,moving:boolean,force:boolean){
  return !mobile||moving||force||nowMs-lastPaintMs>=MOBILE_IDLE_INTERVAL_MS-1.25;
}

// A static shadow map is reusable during touch orbit. Refresh once the view
// settles; desktop retains its existing immediately-visible shadow updates.
export function shouldRefreshVillaShadow(queued:boolean,mobile:boolean,moving:boolean){
  return queued&&(!mobile||!moving);
}
