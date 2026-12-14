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
    color: phase === "night" ? 0xfff3e6 : 0xffdfb8,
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
  sky.addColorStop(0, "#78C2FF");
  sky.addColorStop(.30, "#93D0FF");
  sky.addColorStop(.44, "#BFE4FF");
  sky.addColorStop(.50, "#EAF6FF");
  sky.addColorStop(.56, "#DFF2FB");
  sky.addColorStop(.75, "#cfe6ef");
  sky.addColorStop(1, "#a8cade");
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,w,h);

  // 中午挂一轮太阳（主人 2026-12-14 定）：正常动漫小太阳。
  // 尺寸按屏幕反推：手机竖屏水平视场仅约 21°，画布 1024px 对应
  // 360°，故圆盘直径 24px（半径 12）投到屏幕上约占宽 40%——前两版
  // 就是这么被打回的。本版圆盘半径 4px（直径约 2.8°≈屏幕宽 1/10），
  // 约为上一版的三分之一；光晕半径只到圆盘的约 2.5 倍、贴着圆盘
  // 一圈就收干净，不再大片晕染。位置不变：仰角约 +11°，竖屏完整
  // 可见；横向平铺三份保证经度环绕不断。
  {
    const sunX = w * 0.40, sunY = h * 0.44;
    for (const dx of [-w, 0, w]) {
      const glowR = 10;
      const glow = ctx.createRadialGradient(sunX + dx, sunY, 1.5, sunX + dx, sunY, glowR);
      glow.addColorStop(0, "rgba(255,246,205,.8)");
      glow.addColorStop(.45, "rgba(255,238,190,.30)");
      glow.addColorStop(1, "rgba(255,232,180,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sunX + dx - glowR, sunY - glowR, glowR * 2, glowR * 2);
      // Crisp anime disc: pale rim, warm gold core, clean edge.
      ctx.beginPath();
      ctx.arc(sunX + dx, sunY, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#fff3c4";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sunX + dx, sunY, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe38a";
      ctx.fill();
    }
  }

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
  for(const [u,v,rx,ry] of [[.22,.315,52,6.5],[.68,.285,64,7.5]] as const)for(const dx of [-w,0,w]){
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
  sky.addColorStop(0, "#6396d4");
  sky.addColorStop(.26, "#8fc0ec");
  sky.addColorStop(.43, "#c4dcf5");
  sky.addColorStop(.51, "#f4d0da");
  sky.addColorStop(.57, "#ffd9be");
  sky.addColorStop(.64, "#ffe6c8");
  sky.addColorStop(.76, "#e8d2d6");
  sky.addColorStop(1, "#b4cadc");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft rising eastern morning sun glow
  const sunX = w * 0.78, sunY = h * 0.565;
  const glow = ctx.createRadialGradient(sunX, sunY, w * 0.008, sunX, sunY, w * 0.25);
  glow.addColorStop(0, "rgba(255, 250, 230, .92)");
  glow.addColorStop(.16, "rgba(255, 224, 184, .65)");
  glow.addColorStop(.48, "rgba(255, 198, 190, .28)");
  glow.addColorStop(1, "rgba(255, 196, 196, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, h * 0.25, w, h * 0.60);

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

// 月亮位置（等距圆柱画布比例）：原 moonV=.5+6.72/180 把月牙压到
// 地平线以下（仰角约 -6.7°），晚上被屋顶挡死看不见（主人 2026-12-14
// 指出）。抬到仰角约 +14.4°：越过屋脊、落在深蓝星空里，黄昏/夜空共用。
const moonU=.5-52.5/360,moonV=.5-14.4/180;
function paintCrescent(ctx:CanvasRenderingContext2D,w:number,h:number,dusk=false){
  const radius=w*.00265,offset=radius*.585;
  const outer=Math.acos(-offset/(2*radius)),inner=Math.acos(offset/(2*radius));
  ctx.save();ctx.translate(moonU*w,moonV*h);
  // Subtle silky lunar glow painted right into the sky canvas (zero extra meshes).
  const aura=ctx.createRadialGradient(0,0,radius*.4,0,0,radius*(dusk?4.5:7.5));
  aura.addColorStop(0,dusk?"rgba(255,232,196,.24)":"rgba(255,241,206,.30)");
  aura.addColorStop(.45,dusk?"rgba(255,204,178,.08)":"rgba(210,224,255,.10)");
  aura.addColorStop(1,"rgba(210,224,255,0)");
  ctx.fillStyle=aura;ctx.beginPath();ctx.arc(0,0,radius*(dusk?4.5:7.5),0,Math.PI*2);ctx.fill();
  ctx.rotate(.34);
  ctx.beginPath();
  ctx.arc(0,0,radius,-outer,outer,false);
  ctx.arc(-offset,0,radius,inner,-inner,true);
  ctx.closePath();
  ctx.fillStyle=dusk?"#fff2c6":"#ffedc2";
  ctx.fill();
  ctx.restore();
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
  for(const [stop,tint] of [[0,"#242c52"],[.24,"#464878"],[.40,"#6a5686"],[.495,"#86608b"],[.522,"#a8718b"],
    [.545,PHASE_LOOK.dusk.bg],[.572,"#cf8f8b"],[.600,"#e6a68d"],[.636,"#f2ba96"],[.695,"#cc8a85"],[.83,"#6b5779"],[1,"#3d466a"]] as const){
    gradient.addColorStop(stop,tint);
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  // Warm western sunset sun-glow tucked softly near the horizon
  const sunGlow=ctx.createRadialGradient(w*.22,h*.615,w*.01,w*.22,h*.615,w*.22);
  sunGlow.addColorStop(0,"rgba(255,222,174,.44)");
  sunGlow.addColorStop(.45,"rgba(248,176,148,.20)");
  sunGlow.addColorStop(1,"rgba(235,156,148,0)");
  ctx.fillStyle=sunGlow;ctx.fillRect(0,h*.35,w,h*.52);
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
  paintCrescent(ctx,w,h,true);
  const sky=new T.CanvasTexture(canvas);
  sky.mapping=T.EquirectangularReflectionMapping;
  sky.colorSpace=T.SRGBColorSpace;
  sky.generateMipmaps=false;sky.minFilter=T.LinearFilter;
  return sky;
}

/** Baked coastal evening sky: deep healing indigo with twinkling stars and soft lunar glow. */
export function createCoastalEveningSky() {
  const canvas = document.createElement("canvas");
  const w=canvas.width=1600,h=canvas.height=800;
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const g=ctx.createLinearGradient(0,0,0,h);
  for(const [at,color] of [[0,"#0f1837"],[.30,"#1c2e59"],[.45,"#304578"],[.515,"#3e5285"],
    [.55,"#5e5986"],[.575,"#70628a"],[.621,"#7e698a"],[.65,"#6c6389"],[.74,"#495579"],[1,"#263352"]] as const)g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const fract=(x:number)=>x-Math.floor(x);
  const rand=(i:number)=>fract(Math.sin(i*27.973+.52)*43758.5453);
  const moonX=moonU*w,moonY=moonV*h;
  for(let i=0;i<600;i++){
    const horizonStar=i>=330;
    const x=rand(i)*w,y=(horizonStar?.496+rand(i+600)*.070:.065+rand(i+600)*.462)*h;
    if((x-moonX)**2+(y-moonY)**2<64)continue;
    const bright=i%19===0, r=bright?.95:i%4===0?.74:horizonStar?.66:.56;
    const opacity=(bright?.92:i%4===0?.76:horizonStar?.70:.60)*(y>h*.542?.86:1);
    ctx.fillStyle=i%11===0?`rgba(255,226,204,${opacity})`:`rgba(232,238,255,${opacity})`;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    // Delicate 4-point sparkle on a handful of brightest stars
    if(bright && i%57===0){
      ctx.strokeStyle=`rgba(255,244,224,${opacity*.45})`;
      ctx.lineWidth=.75;
      ctx.beginPath();
      ctx.moveTo(x-3.4,y);ctx.lineTo(x+3.4,y);
      ctx.moveTo(x,y-3.4);ctx.lineTo(x,y+3.4);
      ctx.stroke();
    }
  }
  paintCrescent(ctx,w,h);
  const tex=new T.CanvasTexture(canvas);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=false;
  tex.minFilter=T.LinearFilter;
  return tex;
}
