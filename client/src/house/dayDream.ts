import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { blendColor, type PhaseWeights } from "./continuousEnvironment";

/**
 * Daytime sky layer (Jade 2026-12-14): puffy anime clouds drifting
 * slowly around the island — and nothing else. Every soft floating
 * dot is gone: sakura petals, gold dust motes, sea/pool sparkle points
 * and the two glow sprites were all removed 2026-12-16 at Jade's
 * request ("天上飘的小絮絮都删了"). No new lights, a handful of draw
 * calls. The villa itself is untouched.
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
  // Transparent from the start so the night fade needs no program
  // switch; daytime opacity stays 1 with depth write on, exactly the
  // old opaque puffs. At night they go translucent lavender (below).
  const cloudMat = new T.MeshBasicMaterial({
    vertexColors: true, fog: false, transparent: true, depthWrite: true,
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

  // Night cloud is pale misty lavender-pink under the romantic dusk
  // sky (Jade 2026-12-21), translucent so stars show through.
  const cloudColors=[0xffded5,0xfffaf4,0xf6c5d4,0xa79cc4].map(c=>new T.Color(c));
  const stormCloud=new T.Color(),stormDay=new T.Color(0xc9cedf),stormNight=new T.Color(0x5d6390),stormDusk=new T.Color(0xe0c5d9);
  let windGain=1;
  function setMix(w:PhaseWeights,cloud=0,wind=0){
    windGain=1+wind*1.35;
    blendColor(cloudMat.color,w,cloudColors);
    stormCloud.copy(stormDay).lerp(stormDusk,w[2]*.65).lerp(stormNight,w[3]);
    cloudMat.color.lerp(stormCloud,cloud*.82);
    // Translucent at night (stars show through), solid by day; storm
    // cover closes back up. Depth write follows opacity so the merged
    // lobes don't cull each other into hard internal edges at night.
    const clear=1-.45*w[3]-.10*w[2];
    cloudMat.opacity=clear+(0.92-clear)*cloud;
    cloudMat.depthWrite=cloudMat.opacity>.85;
  }
  group.visible = true;
  const tick = (dt: number, _t: number, reduced: boolean) => {
    if (!group.visible) return;
    if (reduced) return;
    for (const c of clouds) {
      c.angle=(c.angle+c.speed*dt*windGain/c.radius)%tau;
      c.mesh.position.x=Math.cos(c.angle)*c.radius;
      c.mesh.position.z=Math.sin(c.angle)*c.radius;
    }
  };
  return { group, tick, setMix };
}
