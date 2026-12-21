import type { Object3D } from "three";
import type { WeatherMix } from "../weather";

// Recovery: do not attach the experimental frost/wind shader to the shared
// coastal terrain or roof. A shader compilation failure on that material
// removes the whole island. Keep the rain history for the existing sky
// rainbow and the original weather particles; restore surface effects only
// after a real WebGL shader/render check.
export function bindIslandWeather(_root:Object3D){
  let wet=0;
  return (dt:number,_t:number,mix:WeatherMix,_dark:number,reduced:boolean)=>{
    wet=reduced?mix.rain:wet+(mix.rain-wet)*(1-Math.exp(-Math.max(0,Math.min(dt,.1))/(mix.rain>wet?4:55)));
    return wet*(1-Math.min(1,mix.rain*3));
  };
}
