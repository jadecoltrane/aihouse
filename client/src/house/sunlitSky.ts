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
  if (!zone) return {
    color: phase === "night" ? 0xffd28e : 0xffdfb8,
    intensity: look.interiorLightIntensity, range: look.interiorLightRange, decay: look.interiorLightDecay,
  };
  const [color, radius, weight] = zone;
  if (phase === "night") {
    // Broaden the existing pools, retaining less than the previous 6-cd cap.
    const ground=index<2;
    const honey=[0xffcd83,0xffd597,0xffd18a,0xffd79b,0xffd18c,0xffcd85] as const;
    return {color:honey[index]!,intensity:ground ? 5.65 : 5.09 * weight,
      range:ground ? 2.74 : radius+.20,decay:ground ? 1.55 : 1.73};
  }
  return {
    color,
    intensity: (phase === "day" ? .38 : 1.57) * weight,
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

const moonU=.5-52.5/360,moonV=.5+6.72/180;
function paintCrescent(ctx:CanvasRenderingContext2D,w:number,h:number,dusk=false){
  const radius=w*.00241,offset=radius*.597;
  const outer=Math.acos(-offset/(2*radius)),inner=Math.acos(offset/(2*radius));
  ctx.save();ctx.translate(moonU*w,moonV*h);ctx.rotate(.34);
  ctx.beginPath();
  ctx.arc(0,0,radius,-outer,outer,false);
  ctx.arc(-offset,0,radius,inner,-inner,true);
  ctx.closePath();
  ctx.fillStyle=dusk?"#fff0bf":"#ffe8bc";
  ctx.fill();
  ctx.restore();
}

/**
 * Dusk has its own sunset, not the night star map over pale daytime fog.
 * Its baked vertical gradient has no light source, glow pass or texture
 * animation; the lower horizon colours meet the mauve distance fog.
 */
export function createCoastalDuskSky(){
  const canvas=document.createElement("canvas");
  const w=canvas.width=1024,h=canvas.height=512,ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const gradient=ctx.createLinearGradient(0,0,0,h);
  for(const [stop,tint] of [[0,"#202949"],[.26,"#414670"],[.42,"#57537e"],[.503,"#575585"],[.521,"#7a6389"],
    [.543,PHASE_LOOK.dusk.bg],[.569,PHASE_LOOK.dusk.bg],[.590,"#b98888"],[.633,"#d49884"],[.698,"#b67f81"],[.84,"#615373"],[1,"#3b4668"]] as const){
    gradient.addColorStop(stop,tint);
  }
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  // Broken warm streaks near the horizon, not a horizontal white fog strip.
  for(const [u,v,rx,ry] of [[.08,.555,89,7],[.29,.531,118,7],[.52,.552,104,9],[.73,.514,74,6],[.92,.550,84,6]] as const){
    for(const offset of [-w,0,w]){
      ctx.save();ctx.translate(u*w+offset,v*h);ctx.scale(rx,ry);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,"rgba(220,146,135,.18)");
      g.addColorStop(.57,"rgba(218,147,140,.10)");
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

/** Baked coastal evening sky: one static texture, no light, halo mesh,
 * post-processing or particles. Position uses the renderer's world azimuth. */
export function createCoastalEveningSky() {
  const canvas = document.createElement("canvas");
  const w=canvas.width=1600,h=canvas.height=800;
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  const g=ctx.createLinearGradient(0,0,0,h);
  for(const [at,color] of [[0,"#101a39"],[.31,"#1e315b"],[.46,"#324779"],[.52,"#3e5285"],
    [.55,"#605a86"],[.575,"#73648b"],[.621,"#806989"],[.65,"#6f668a"],[.74,"#4b577a"],[1,"#273453"]] as const)g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const fract=(x:number)=>x-Math.floor(x);
  const rand=(i:number)=>fract(Math.sin(i*27.973+.52)*43758.5453);
  // The cut-down dollhouse view looks slightly down toward the painted skyline.
  // A fixed moon sits over the mobile panorama's left water gap and the full
  // desktop panorama's central sky rather than turning into a camera-locked sticker.
  const moonX=moonU*w,moonY=moonV*h;
  for(let i=0;i<515;i++){
    // The second, equally sparse band follows the visible low sky around the
    // whole orbit: after projection/terrain cropping it still leaves pinpoints.
    const horizonStar=i>=290;
    const x=rand(i)*w,y=(horizonStar?.498+rand(i+600)*.069:.072+rand(i+600)*.461)*h;
    if((x-moonX)**2+(y-moonY)**2<49)continue;
    const bright=i%21===0, r=bright?.87:i%4===0?.70:horizonStar?.64:.55;
    const opacity=(bright?.88:i%4===0?.72:horizonStar?.68:.59)*(y>h*.542?.86:1);
    ctx.fillStyle=i%11===0?`rgba(255,222,208,${opacity})`:`rgba(226,234,255,${opacity})`;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  // Keep the crescent sharp and small: no background halo or 3D orb.
  paintCrescent(ctx,w,h);
  const tex=new T.CanvasTexture(canvas);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=false;
  tex.minFilter=T.LinearFilter;
  return tex;
}
