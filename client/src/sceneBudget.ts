/** The scene already batches static decoration. One per-frame cap for
 * every device: since 2026-12-21 desktop runs the same budget logic as
 * mobile (scene.tsx always passes mobile=true); the desktop constants
 * below only serve offline checks of the helper's legacy branch. */
export const MOBILE_SCENE_PIXEL_BUDGET=1_050_000;
export const DESKTOP_SCENE_PIXEL_BUDGET=2_400_000;
// During motion, shade fewer fragments. After settling, restore the sharp still image.
export const MOBILE_INTERACTIVE_PIXEL_BUDGET=415_000;
export const MOBILE_INTERACTIVE_DPR=1.0;
export const MOBILE_IDLE_INTERVAL_MS=1000/15;
export const MOBILE_ACTIVE_WEATHER_INTERVAL_MS=1000/30;
// Stable mobile backing store: avoids iOS canvas/compositor reallocations
// when a finger begins or ends orbit. Keep the old adaptive helper available
// to offline budget checks and other consumers.
export const MOBILE_STABLE_PIXEL_BUDGET=720_000;
export function stableScenePixelRatio(w:number,h:number,dpr:number,mobile:boolean){
  const ratio=scenePixelRatio(w,h,dpr,mobile,false);
  return mobile&&w>0&&h>0?Math.min(ratio,Math.sqrt(MOBILE_STABLE_PIXEL_BUDGET/(w*h))):ratio;
}

export function scenePixelRatio(cssWidth:number,cssHeight:number,deviceRatio:number,mobile:boolean,interactive=false){
  if(cssWidth<=0||cssHeight<=0)return 1;
  const mobileDrag=mobile&&interactive;
  const maxPixels=mobileDrag?MOBILE_INTERACTIVE_PIXEL_BUDGET:mobile?MOBILE_SCENE_PIXEL_BUDGET:DESKTOP_SCENE_PIXEL_BUDGET;
  const maxRatio=mobileDrag?MOBILE_INTERACTIVE_DPR:mobile?1.5:1.75;
  return Math.min(deviceRatio||1,maxRatio,Math.sqrt(maxPixels/(cssWidth*cssHeight)));
}

type WeatherFrame = {cloud:number;rain:number;snow:number;wind:number;mist:number};
export function hasActiveWeatherFrame(current:WeatherFrame,target:WeatherFrame,reduced:boolean){
  // A weather change still needs a paint in reduced motion; ongoing particles do not.
  return current.cloud!==target.cloud||current.rain!==target.rain||
    current.snow!==target.snow||current.wind!==target.wind||current.mist!==target.mist||
    (!reduced&&(current.rain>.005||current.snow>.005));
}

export function shouldPaintScene(nowMs:number,lastPaintMs:number,mobile:boolean,moving:boolean,force:boolean,dynamic=false){
  const interval=dynamic?MOBILE_ACTIVE_WEATHER_INTERVAL_MS:MOBILE_IDLE_INTERVAL_MS;
  return !mobile||moving||force||nowMs-lastPaintMs>=interval-1.25;
}

// A static shadow map is reusable during touch orbit. Refresh once the view
// settles; desktop retains its existing immediately-visible shadow updates.
export function shouldRefreshVillaShadow(queued:boolean,mobile:boolean,moving:boolean){
  return queued&&(!mobile||!moving);
}

// The panel intercepts gestures. Leave the uncovered strip of sea animated.
export function panelFrameInterval(height = 0) {
  return height <= 0 ? 0 : 1000 / (height >= 70 ? 8 : 14) - 1;
}
