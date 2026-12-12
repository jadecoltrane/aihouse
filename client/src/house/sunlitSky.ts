import * as T from "three";
import { PHASE_LOOK, type DayPhase } from "../houseConfig";

const CLEAR_DAY: typeof PHASE_LOOK.day = {
  ...PHASE_LOOK.day,
  bg: "#b4ddf4", fogNear: 72, fogFar: 100,
  hemiSky: 0xf4faff, hemiGround: 0xfff2da, hemiIntensity: 1.34,
  sunColor: 0xfff6e7, sunIntensity: 2.01,
  fillColor: 0xfff9ed, fillIntensity: .44,
  interiorLightIntensity: .23, exposure: 1.025,
};

export function phaseLook(phase: DayPhase) {
  return phase === "day" ? CLEAR_DAY : PHASE_LOOK[phase];
}

// Existing ceiling points only: tighter amber pools keep faces and props
// readable in the cutaways without raising exposure or lighting the façade.
const ROOM_LIGHTS = [
  [0xffe6c9, 2.32, .90], // kitchen
  [0xffdeba, 2.66, 1.04], // front salon / dining
  [0xffdfb4, 2.40, .94], // tearoom
  [0xffebd2, 2.59, 1.06], // study
  [0xffe4c7, 2.54, .96], // bedrooms / piano
  [0xffdfb7, 2.38, .94], // attic reading
] as const;

export function villaRoomLight(phase: DayPhase, index: number) {
  const look = phaseLook(phase);
  const zone = ROOM_LIGHTS[index];
  if (!zone) return {
    color: phase === "night" ? 0xffd28e : 0xffdfb8,
    intensity: look.interiorLightIntensity, range: look.interiorLightRange, decay: look.interiorLightDecay,
  };
  const [color, radius, weight] = zone;
  return {
    color,
    intensity: (phase === "day" ? .38 : phase === "dusk" ? 1.49 : 4.6) * weight,
    range: radius+(phase === "day" ? 0 : .20),
    decay: phase === "day" ? 1.75 : 1.85,
  };
}

/** Equirectangular sky: one tiny generated image, no scene lights, meshes,
 * particles, animation or extra postprocessing. Longitude wraps seamlessly. */
export function createSunlitSky() {
  const canvas = document.createElement("canvas");
  const w = canvas.width = 1024, h = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#167bce");
  sky.addColorStop(.30, "#399ee6");
  sky.addColorStop(.49, "#54b1f1");
  sky.addColorStop(.57, "#addcf6");
  sky.addColorStop(.72, "#b9dce9");
  sky.addColorStop(1, "#90c1d5");
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,w,h);

  // Each bank has a flat hazy base and differently sized soft lobes.
  // The miniature camera looks down; paint the illustrated horizon lower
  // than physical eye level so the cloud banks survive its default orbit.
  const banks = [
    [.08,.504,35,5], [.295,.489,49,7], [.48,.513,29,5],
    [.69,.495,43,7], [.875,.508,31,5],
  ] as const;
  const lobes = [
    [-.73,.10,.36,.70],[-.47,-.02,.46,.84],[-.17,-.27,.55,1.05],
    [.13,-.44,.51,1.10],[.36,-.16,.40,.91],[.59,-.04,.38,.68],[.79,.18,.27,.55],
  ] as const;
  const soft = (x:number,y:number,rx:number,ry:number,light:boolean) => {
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0, light?"rgba(255,255,255,.98)":"rgba(204,227,247,.68)");
    g.addColorStop(.61, light?"rgba(255,254,248,.86)":"rgba(212,232,249,.55)");
    g.addColorStop(1, "rgba(228,243,255,0)");
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  };
  for(const [u,v,rx,ry] of banks)for(const dx of [-w,0,w]){
    const x=u*w+dx,y=v*h;
    soft(x,y+ry*.29,rx*.84,ry*.62,false);
    for (const [px,py,sx,sy] of lobes) soft(x+px*rx,y+py*ry,rx*sx,ry*sy,true);
  }
  const map = new T.CanvasTexture(canvas);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** Baked coastal evening sky, no particles or post-processing. */
export function createCoastalEveningSky() {
  const canvas = document.createElement("canvas");
  const w=canvas.width=768,h=canvas.height=384;
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const g=ctx.createLinearGradient(0,0,0,h);
  for(const [at,color] of [[0,"#111c47"],[.38,"#23356d"],[.49,"#4d467d"],[.57,"#966184"],
    [.63,"#ad758a"],[.72,"#5e4a75"],[1,"#29284e"]] as const)g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const fract=(x:number)=>x-Math.floor(x);
  const rand=(i:number)=>fract(Math.sin(i*27.973+.52)*43758.5453);
  for(let i=0;i<105;i++){
    const x=rand(i)*w,y=(.09+rand(i+300)*.478)*h;
    const r=i%13===0?1.16:i%4===0?.76:.48;
    ctx.fillStyle=i%9===0?"rgba(255,222,211,.76)":"rgba(228,238,255,.64)";
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    if(i%15===0){ctx.fillRect(x-.28,y-1.8,.56,3.6);ctx.fillRect(x-1.8,y-.28,3.6,.56);}
  }
  const moon=(.066*w),my=.498*h;
  const halo=ctx.createRadialGradient(moon,my,1,moon,my,20);
  halo.addColorStop(0,"rgba(255,230,211,.45)");
  halo.addColorStop(1,"rgba(255,218,221,0)");
  ctx.fillStyle=halo;ctx.fillRect(moon-20,my-20,40,40);
  ctx.fillStyle="#fff1d9";ctx.beginPath();ctx.arc(moon,my,4.6,0,Math.PI*2);ctx.fill();
  const tex=new T.CanvasTexture(canvas);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
