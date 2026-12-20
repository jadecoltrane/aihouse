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

  // The old row of horizon-hugging cloud banks read as one harsh white
  // band across mid-screen; it is gone. The puffy drifting cumulus now
  // live in dayDream.ts as real geometry — the canvas keeps only two
  // faint high wisps so the painted sky is never dead flat.
  const lobes = [
    [-.75,.10,.38,.74],[-.48,-.05,.48,.92],[-.17,-.32,.58,1.15],
    [.13,-.49,.55,1.20],[.37,-.20,.43,.96],[.60,-.05,.40,.72],[.80,.16,.29,.58],
  ] as const;
  const soft = (x:number,y:number,rx:number,ry:number) => {
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,-.12,0,0,0,1);
    g.addColorStop(0, "rgba(255,254,250,.55)");
    g.addColorStop(.60, "rgba(255,252,246,.38)");
    g.addColorStop(1, "rgba(232,245,255,0)");
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  };
  for(const [u,v,rx,ry] of [[.22,.425,41,5.5],[.68,.410,48,6.1]] as const)for(const dx of [-w,0,w]){
    const x=u*w+dx,y=v*h;
    for (const [px,py,sx,sy] of lobes) soft(x+px*rx,y+py*ry,rx*sx,ry*sy);
  }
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

  // Warm rose-gold rimmed morning mist clouds
  const clouds = [
    [.12, .512, 58, 7.5], [.34, .494, 72, 9.0], [.56, .518, 62, 7.2],
    [.76, .500, 80, 8.8], [.92, .514, 52, 6.8],
  ] as const;
  for (const [u, v, rx, ry] of clouds) {
    for (const dx of [-w, 0, w]) {
      ctx.save(); ctx.translate(u * w + dx, v * h); ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, -0.15, 0, 0, 0, 1);
      g.addColorStop(0, "rgba(255, 245, 232, .90)");
      g.addColorStop(.55, "rgba(255, 212, 206, .58)");
      g.addColorStop(1, "rgba(255, 204, 210, 0)");
      ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/**
 * Romantic coastal golden-hour dusk sky: soft lavender zenith transitioning
 * through dusty rose into warm peach-apricot horizon bands.
 */
export function createCoastalDuskSky(){
  const canvas=document.createElement("canvas");
  const w=canvas.width=1024,h=canvas.height=512,ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const gradient=ctx.createLinearGradient(0,0,0,h);
  for(const [stop,tint] of [[0,"#454674"],[.24,"#65649A"],[.40,"#987BB2"],[.495,"#C096BD"],[.522,"#DEA7BC"],
    [.545,"#edb2be"],[.572,"#E7ABB3"],[.600,"#F6C0AA"],[.636,"#FFCCAE"],[.695,"#D69DAA"],[.83,"#8275A2"],[1,"#505D85"]] as const){
    gradient.addColorStop(stop,tint);
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  // Broken peach-gold cloud ribbons near the horizon.
  for(const [u,v,rx,ry] of [[.08,.552,92,7.5],[.27,.528,126,8.5],[.51,.548,108,9],[.73,.512,78,6.5],[.91,.548,88,6.5]] as const){
    for(const offset of [-w,0,w]){
      ctx.save();ctx.translate(u*w+offset,v*h);ctx.scale(rx,ry);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,"rgba(255,204,172,.28)");
      g.addColorStop(.55,"rgba(242,166,154,.14)");
      g.addColorStop(1,"rgba(232,155,150,0)");
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
  }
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
  // Sea/sky hue split (Jade 2026-12-20): sky leans violet indigo
  // (#202654 zenith, #404D89 mid, #898DC5 silver-lavender horizon)
  // while the sea stays teal sapphire, so the horizon reads clearly
  // without a hard line or grey haze.
  for(const [at,color] of [[0,"#1b2148"],[.30,"#2c3768"],[.44,"#404D89"],[.492,"#6d74ad"],
    [.512,"#898DC5"],[.535,"#46548c"],[.58,"#2a3a66"],[.68,"#16294d"],[.84,"#0f2142"],[1,"#0d1d3a"]] as const)g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const fract=(x:number)=>x-Math.floor(x);
  const rand=(i:number)=>fract(Math.sin(i*27.973+.52)*43758.5453);
  // Faint pink-violet nebula wash and light translucent clouds with a
  // silver-violet top edge; kept very low alpha so the sky stays pure.
  for(let i=0;i<7;i++){
    const x=rand(i+4000)*w,y=(.10+rand(i+4100)*.26)*h,r=(.16+rand(i+4200)*.20)*w;
    const neb=ctx.createRadialGradient(x,y,0,x,y,r);
    neb.addColorStop(0,"rgba(196,152,205,0.055)");neb.addColorStop(1,"rgba(196,152,205,0)");
    ctx.fillStyle=neb;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<26;i++){
    const x=rand(i+5000)*w,y=(.30+rand(i+5100)*.17)*h;
    const rx=(.05+rand(i+5200)*.09)*w,ry=rx*(.10+rand(i+5300)*.08);
    ctx.fillStyle=`rgba(196,202,235,${.035+rand(i+5400)*.035})`;
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="rgba(226,230,252,0.10)";ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(x,y-ry*.35,rx*.92,ry*.8,0,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
  }
  for(let i=0;i<1150;i++){
    const horizonStar=i>=920;
    const x=rand(i)*w,y=(horizonStar?.46+rand(i+1150)*.040:.025+rand(i+1150)*.465)*h;
    const bright=i%23===0, r=bright?1.05:i%4===0?.72:horizonStar?.42:.50;
    const opacity=(bright?.95:i%4===0?.82:horizonStar?.55:.66)*(y>h*.542?.86:1);
    ctx.fillStyle=i%11===0?`rgba(255,226,204,${opacity})`:`rgba(235,240,255,${opacity})`;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  const tex=new T.CanvasTexture(canvas);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=false;
  tex.minFilter=T.LinearFilter;
  return tex;
}
