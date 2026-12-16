import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { malibuShore } from "./malibu";
import { blendColor, type PhaseWeights } from "./continuousEnvironment";

/**
 * Daytime dreamy-air layer (Jade 2026-12-14): puffy anime clouds drifting
 * slowly right, sparse gold dust motes (falling sakura petals removed
 * 2026-12-16 at Jade's request), twinkling sea-and-pool sparkles and two soft
 * glow sprites standing in for bloom. Everything lives in one group the
 * scene keeps clouds all day; local motes/glints are daylight-only. No new lights,
 * a handful of draw calls. The villa itself is untouched.
 */

const tau = Math.PI * 2;
// Deterministic scatter so every load paints the same sky.
const rng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

function softDotTexture(inner: string, outer: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, inner);
  g.addColorStop(0.55, outer);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function colored(geo: T.BufferGeometry, hex: number) {
  const c = new T.Color(hex);
  const n = geo.getAttribute("position").count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new T.BufferAttribute(arr, 3));
  return geo;
}

/** One puffy cumulus: flattened spheres, snow-white tops, the underside
 *  a clean pale blue-white (no pink tint at noon, Jade 2026-12-14). */
function cloud(rand: () => number, scale: number) {
  const puffs: T.BufferGeometry[] = [];
  const lobes = 4 + Math.floor(rand() * 2);
  for (let i = 0; i < lobes; i++) {
    const f = lobes === 1 ? 0.5 : i / (lobes - 1);
    const r = (0.55 + Math.sin(f * Math.PI) * 0.75 + rand() * 0.18) * scale;
    const x = (f - 0.5) * scale * 2.75;
    const y = Math.sin(f * Math.PI) * scale * 0.42 + rand() * scale * 0.16;
    const top = new T.SphereGeometry(r, 10, 8).scale(1.12, 0.73, 0.9).translate(x, y, 0);
    puffs.push(colored(top, 0xffffff));
    // Soft tinted belly tucked under each main lobe.
    const belly = new T.SphereGeometry(r * 0.82, 9, 7).scale(1.16, 0.48, 0.92)
      .translate(x + scale * 0.1, y - r * 0.34, 0);
    puffs.push(colored(belly, i % 2 ? 0xe8f2fb : 0xdfeefb));
  }
  const merged = mergeGeometries(puffs, false);
  puffs.forEach((p) => p.dispose());
  return merged;
}

export function createDayDream() {
  const group = new T.Group();
  group.name = "day_dream_decor";
  const rand = rng(20261214);

  // --- Low clouds over the bay: same six meshes, distributed around the island. ---
  const cloudMat = new T.MeshBasicMaterial({
    vertexColors: true, fog: false, transparent: false, depthWrite: true,
  });
  const clouds: { mesh: T.Mesh; speed: number; angle:number; radius:number }[] = [];
  const cloudSpots: [number, number, number, number][] = [
    // x, y, z, scale
    [-30, 10.8, -48, 2.65], [26, 12.4, -48, 3.25], [58, 10, -3, 2.35],
    [30, 13, 50, 2.95], [-29, 11, 49, 2.0], [-57, 13, 0, 2.4],
  ];
  for (const [x, y, z, s] of cloudSpots) {
    const geo = cloud(rand, s);
    if (!geo) continue;
    const mesh = new T.Mesh(geo, cloudMat);
    mesh.position.set(x, y, z);
    mesh.renderOrder = -1;
    group.add(mesh);
    clouds.push({mesh,speed:.22+rand()*.25,angle:Math.atan2(z,x),radius:Math.hypot(x,z)});
  }

  // --- Gold dust motes around the courtyard (no falling sakura petals). ---
  const moteTex = softDotTexture("rgba(255,255,255,1)", "rgba(255,255,255,.38)");
  const MOTES = 12;
  const motePos = new Float32Array(MOTES * 3);
  const moteCol = new Float32Array(MOTES * 3);
  const moteSeed: { x: number; z: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < MOTES; i++) {
    const x = -13 + rand() * 28, z = -11 + rand() * 26, y = 0.4 + rand() * 7;
    motePos.set([x, y, z], i * 3);
    const c = new T.Color(0xffd98c);
    moteCol.set([c.r, c.g, c.b], i * 3);
    moteSeed.push({ x, z, speed: 0.16 + rand() * 0.2, phase: rand() * tau });
  }
  const moteGeo = new T.BufferGeometry();
  moteGeo.setAttribute("position", new T.BufferAttribute(motePos, 3));
  moteGeo.setAttribute("color", new T.BufferAttribute(moteCol, 3));
  const moteMat = new T.PointsMaterial({
    size: 0.42, map: moteTex ?? undefined, transparent: true, opacity: 0.85,
    vertexColors: true, depthWrite: false, sizeAttenuation: true, fog: false,
  });
  const motes = new T.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  // --- Twinkling diamond sparkles on the sea and the pool. ---
  const SPARKS = 48;
  const sparkPos = new Float32Array(SPARKS * 3);
  for (let i = 0; i < SPARKS; i++) {
    if (i < 42) {
      const a = rand() * tau, r = malibuShore(a) + 1.5 + rand() * 13;
      sparkPos.set([r * Math.cos(a), -0.126, r * Math.sin(a)], i * 3);
    } else {
      sparkPos.set([10.45 + (rand() - 0.5) * 4.6, 0.138, 4.1 + (rand() - 0.5) * 2.7], i * 3);
    }
  }
  const sparkGeo = new T.BufferGeometry();
  sparkGeo.setAttribute("position", new T.BufferAttribute(sparkPos, 3));
  const sparkMat = new T.PointsMaterial({
    size: 0.55, map: moteTex ?? undefined, transparent: true, opacity: 0.4,
    color: 0xf4feff, depthWrite: false, sizeAttenuation: true,
    blending: T.AdditiveBlending, fog: false,
  });
  const sparks = new T.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  group.add(sparks);

  // --- Soft glow sprites: the low-cost bloom stand-in, only on the
  // brightest daytime highlights (fountain crown, pool glint). ---
  const glowTex = softDotTexture("rgba(255,252,240,.9)", "rgba(255,244,214,.28)");
  if (glowTex) {
    const glowAt = (x: number, y: number, z: number, s: number, opacity: number) => {
      const mat = new T.SpriteMaterial({
        map: glowTex, transparent: true, opacity, depthWrite: false,
        blending: T.AdditiveBlending, fog: false,
      });
      const spr = new T.Sprite(mat);
      spr.position.set(x, y, z);
      spr.scale.set(s, s, 1);
      group.add(spr);
    };
    glowAt(-4.45, 1.7, 4.90, 3.4, 0.15); // fountain crown splash
    glowAt(10.45, 0.55, 4.1, 4.4, 0.11); // pool sun glint
  }

  const cloudColors=[0xffded5,0xfffaf4,0xf6c5d4,0x4d608b].map(c=>new T.Color(c));
  const stormCloud=new T.Color(),stormDay=new T.Color(0xc9cedf),stormNight=new T.Color(0x49577b),stormDusk=new T.Color(0xe0c5d9);
  let gain=1,windGain=1;
  const staticMaterials=new Map<T.Material,number>();
  group.traverse(o=>{
    if(o instanceof T.Mesh||o instanceof T.Sprite){
      const materials=Array.isArray(o.material)?o.material:[o.material];
      for(const mat of materials)if(mat!==cloudMat)staticMaterials.set(mat,mat.opacity);
    }
  });
  function setMix(w:PhaseWeights,cloud=0,wind=0){
    gain=w[1]*(1-cloud*.92);windGain=1+wind*1.35;
    blendColor(cloudMat.color,w,cloudColors);
    stormCloud.copy(stormDay).lerp(stormDusk,w[2]*.65).lerp(stormNight,w[3]);
    cloudMat.color.lerp(stormCloud,cloud*.82);
    // Opaque cloud puffs share one depth buffer: no transparent self-overlap.
    // Phase colour still gives them a soft silver-blue night appearance.
    motes.visible=sparks.visible=gain>.001;
    group.traverse(o=>{if(o instanceof T.Sprite)o.visible=gain>.001;});
    for(const [mat,base] of staticMaterials)mat.opacity=base*gain;
    sparkMat.opacity=.44*gain;moteMat.opacity=.80*gain;
  }
  group.visible = true;
  const tick = (dt: number, t: number, reduced: boolean) => {
    if (!group.visible) return;
    sparkMat.opacity = gain*(0.30 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2.6)));
    if (reduced) return;
    for (const c of clouds) {
      c.angle=(c.angle+c.speed*dt*windGain/c.radius)%tau;
      c.mesh.position.x=Math.cos(c.angle)*c.radius;
      c.mesh.position.z=Math.sin(c.angle)*c.radius;
    }
    if(gain<=.001)return;
    const pos = moteGeo.getAttribute("position");
    for (let i = 0; i < MOTES; i++) {
      const seed = moteSeed[i]!;
      let y = pos.getY(i) - seed.speed * dt;
      if (y < 0.25) {
        y = 6.6 + ((i * 37) % 13) * 0.11;
        pos.setX(i, seed.x);
        pos.setZ(i, seed.z);
      } else {
        pos.setX(i, seed.x + Math.sin(t * 0.7 + seed.phase) * 0.35);
      }
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    moteMat.opacity = gain*(0.72 + 0.16 * Math.sin(t * 2.3));
  };
  return { group, tick, setMix };
}
