import * as T from "three";
import { PHASE_LOOK, type DayPhase } from "../houseConfig";

const CLEAR_DAY: typeof PHASE_LOOK.day = {
  ...PHASE_LOOK.day,
  // Fog colour: pale milk pink-blue, so the far shore and lighthouse
  // slopes melt into cream haze while the villa (well inside fogNear)
  // keeps its crisp pink-and-white contrast.
  bg: "#e9f3f7", fogNear: 76, fogFar: 140,
  // 中午亮度稍微调高（主人 2026-12-14 定）：曝光 1.00→1.06、主光与
  // 环境光各抬约 5%，只动 day 时段，清晨/傍晚/夜晚不动。
  hemiSky: 0xfff6ee, hemiGround: 0xffead6, hemiIntensity: 1.30,
  sunColor: 0xfff5e2, sunIntensity: 2.02, shadowIntensity: .64,
  fillColor: 0xfff6ee, fillIntensity: 1.212,
  interiorLightIntensity: .22, exposure: 1.06,
};

export function phaseLook(phase: DayPhase) {
  return phase === "day" ? CLEAR_DAY : PHASE_LOOK[phase];
}

// Keep the individual daylight and dusk accents. At night all six rooms share one diffuser.
const ROOM_LIGHTS = [
  [0xffe0ae, 2.32, .90], // kitchen
  [0xffdaaa, 2.66, 1.04], // front salon / dining
  [0xffd6a6, 2.40, .94], // tearoom
  [0xffe5ba, 2.59, 1.06], // study
  [0xffdfb2, 2.54, .96], // bedrooms / piano
  [0xffdaa3, 2.38, .94], // attic reading
] as const;

export function villaRoomLight(phase: DayPhase, index: number) {
  const look = phaseLook(phase);
  const zone = ROOM_LIGHTS[index];
  if (phase === "night" || !zone) return {
    // 夜里室内主光珍珠奶油白 #FFF3E6（主人 2026-12-14 定）：微微带暖、
    // 既不惨白也不回暗黄；强度已在 PHASE_LOOK.night 回收约 33%。
    // 暖金只留壁炉、灯罩、串灯等局部灯具（lampWarm 仍走 NIGHT_SILK）。
    color: phase === "night" ? 0xffe4b8 : 0xffdfb8,
    intensity: look.interiorLightIntensity, range: look.interiorLightRange, decay: look.interiorLightDecay,
  };
  const [color, radius, weight] = zone;
  return {
    color,
    intensity: (phase === "day" ? .38 : phase === "morning" ? .58 : 1.57) * weight,
    range: radius+(phase === "day" ? 0 : phase === "morning" ? .08 : .20),
    decay: phase === "day" || phase === "morning" ? 1.75 : 1.85,
  };
}

/** Equirectangular sky: one tiny generated image, no scene lights, meshes,
 * particles, animation or extra postprocessing. Longitude wraps seamlessly. */
export function createSunlitSky() {
  const canvas = document.createElement("canvas");
  const w = canvas.width = 1024, h = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Noon gradient (Jade 2026-12-14): clear sky blue at the zenith,
  // soft pale blue mid-sky, melting into clean blue-white at the
  // horizon line (v = .5) — no pink sunset tint at noon. Below the
  // horizon the sea covers almost everything; keep a quiet blue-grey
  // falloff there.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#99CCF5");
  sky.addColorStop(.30, "#B0DAFA");
  sky.addColorStop(.44, "#D1EAFB");
  sky.addColorStop(.50, "#F6F4F2");
  sky.addColorStop(.56, "#E9F2F8");
  sky.addColorStop(.75, "#cfe6ef");
  sky.addColorStop(1, "#a8cade");
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,w,h);

  // Clean gradient only, no painted wisps (Jade 2026-12-21): the sky
  // carries no texture at any phase; puffy cumulus live in dayDream.ts
  // as real geometry.
  const map = new T.CanvasTexture(canvas);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** Pastel rose-apricot sunrise sky over the eastern bay, clearly distinct from crisp high-noon azure. */
export function createCoastalMorningSky() {
  const canvas = document.createElement("canvas");
  const w = canvas.width = 1024, h = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#839FDA");
  sky.addColorStop(.26, "#A8BFEA");
  sky.addColorStop(.43, "#DFDDF4");
  sky.addColorStop(.51, "#F8D2E2");
  sky.addColorStop(.57, "#FFDFC9");
  sky.addColorStop(.64, "#FFEBD1");
  sky.addColorStop(.76, "#e8d2d6");
  sky.addColorStop(1, "#b4cadc");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Clean gradient only, no painted mist clouds (Jade 2026-12-21).
  const map = new T.CanvasTexture(canvas);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/**
 * Coastal dusk sky (Jade 2026-12-21): back to the earlier blue-plus-
 * purple strip -- one clean smooth gradient, blue-purple zenith and
 * mid-sky easing through the horizon with no light band there (the
 * thin mauve-peach horizon line was removed at her request the same
 * night). No cloud ribbons, no texture of any kind.
 */
export function createCoastalDuskSky(){
  const canvas=document.createElement("canvas");
  const w=canvas.width=1024,h=canvas.height=512,ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const gradient=ctx.createLinearGradient(0,0,0,h);
  for(const [stop,tint] of [[0,"#3f4470"],[.24,"#5b5f94"],[.40,"#7f7cae"],[.475,"#8d88b2"],[.50,"#8f8ab4"],
    [.525,"#8883ac"],[.56,"#7c76a2"],[.62,"#6f6b98"],[.75,"#5f6390"],[1,"#454a74"]] as const){
    gradient.addColorStop(stop,tint);
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  const sky=new T.CanvasTexture(canvas);
  sky.mapping=T.EquirectangularReflectionMapping;
  sky.colorSpace=T.SRGBColorSpace;
  sky.generateMipmaps=false;sky.minFilter=T.LinearFilter;
  return sky;
}

/** Baked coastal evening sky: deep indigo with small, round, crisp stars.
 * Jade 2026-12-20 (second pass): at 2048 wide the equirect map is magnified
 * ~3.5x on a phone, so shrinking star radii below one texel only dimmed
 * them -- the bilinear footprint stayed the same soft square and the change
 * was invisible. The map is now 4096x2048, halving the footprint, with
 * fewer, brighter, hard-edged points and no sparkle crosses, so stars read
 * as tiny round pinpoints against a deeper blue. */
export function createCoastalEveningSky() {
  const canvas=document.createElement("canvas");
  const w=canvas.width=4096,h=canvas.height=2048;
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const g=ctx.createLinearGradient(0,0,0,h);
  // Blue-plus-purple strip (Jade 2026-12-21): back to the earlier
  // blue/purple gradient -- one clean smooth strip, no texture, no
  // wavy bands, and no light band at the horizon either (the thin
  // mauve-pink line was removed at her request the same night):
  // blue-purple zenith and mid-sky easing straight through the
  // horizon, never a pink wash and never a black abyss. Stars stay
  // small and clear on top; the crescent moon is drawn in the sky
  // shader with no halo. Foreground villa/palms/lawn are untouched.
  for(const [at,color] of [[0,"#3d4478"],[.28,"#565e96"],[.44,"#7a7fb0"],[.50,"#8286b2"],
    [.56,"#646a96"],[.65,"#4a5078"],[.80,"#3c4166"],[1,"#343a5e"]] as const)g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const fract=(x:number)=>x-Math.floor(x);
  const rand=(i:number)=>fract(Math.sin(i*27.973+.52)*43758.5453);
  for(let i=0;i<1150;i++){
    const horizonStar=i>=920;
    const x=rand(i)*w,y=(horizonStar?.46+rand(i+1150)*.040:.025+rand(i+1150)*.465)*h;
    const bright=i%23===0, r=bright?1.05:i%4===0?.72:horizonStar?.42:.50;
    const opacity=(bright?.95:i%4===0?.82:horizonStar?.55:.66)*(y>h*.542?.86:1);
    ctx.fillStyle=i%11===0?`rgba(255,226,204,${opacity})`:`rgba(235,240,255,${opacity})`;
    // Periodic in longitude: a star clipped by
    // the canvas edge must reappear on the opposite edge, or the
    // equirect seam cuts it in half and the cut reads as a vertical
    // tick in the night sky (Jade 2026-12-21).
    for(const dx of x<4||x>w-4?[-w,0,w]:[0]){
      ctx.beginPath();ctx.arc(x+dx,y,r,0,Math.PI*2);ctx.fill();
    }
  }
  const tex=new T.CanvasTexture(canvas);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=false;
  tex.minFilter=T.LinearFilter;
  return tex;
}
