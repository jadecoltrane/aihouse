import * as THREE from "three";
import type { FloorView } from "./houseConfig";
import { FLOOR_Y } from "./house/villaConfig";
import type { VillaActor } from "./house/villaWalkRoute";
import { attachVillaResidents, residentSpots, type ResidentAssets, type ResidentModelLoaderConfiguration } from "./villaResidents";
import type { ChiiKitchenPilot } from "./chiiKitchenPilot";

type Spot = typeof residentSpots[number];
type Active = ReturnType<typeof attachVillaResidents>;
export type ResidentLodOptions = {
  far?: ResidentAssets;
  // Optional new near models are intentionally gated by BOTH a reviewed
  // asset map and a builder-provided, explicitly approved material loader.
  reviewedClose?: ResidentAssets;
  configureReviewedClose?: ResidentModelLoaderConfiguration;
};
const COLS = 8, ROWS = 3, FRAME_PX_W = 192, FRAME_PX_H = 200;
const FRAME_W = 1.728, FRAME_H = 1.8, FOOT_U = .5, FOOT_V = .16;
const HALF_TEXEL = .5;
const ELEV = [12, 30, 48] as const;
const MASK_DIVISOR = 2;
const ALPHA_CUTOFF = .39;
const DEG = 180 / Math.PI;
const TIE_MARGIN = 2.0; // yaw degrees of hysteresis around midpoint
const ELEV_MARGIN = 1.25;
const AUTHORED_TO_WORLD = Math.PI; // same pi rotation as the full resident GLB
const Y_STEP = 360 / COLS;
const spread = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export function farResidentFrame(dx: number, dy: number, dz: number, previousCol = -1, previousRow = -1) {
  const y = ((Math.atan2(dx, dz) - AUTHORED_TO_WORLD) * DEG + 360) % 360;
  const e = Math.atan2(dy, Math.hypot(dx, dz)) * DEG;
  let col = Math.round(y / Y_STEP) % COLS;
  let row = ELEV.reduce((best, ele, idx) => Math.abs(e - ele) < Math.abs(e - ELEV[best]!) ? idx : best, 0);
  if (previousCol >= 0 && spread(y, previousCol * Y_STEP) <= Y_STEP / 2 + TIE_MARGIN) col = previousCol;
  if (previousRow >= 0 && Math.abs(e - ELEV[previousRow]!) <= Math.abs(e - ELEV[row]!) + ELEV_MARGIN * 2) row = previousRow;
  return { col, row };
}

function inView(spot: Spot, view: FloorView, focus?: VillaActor | null) {
  if (view === "focus") return spot.id === focus;
  // Prewarmed sprites stay hidden outside the house.
  return view === "daily" || view === "open" || view === `f${spot.floor}` || (spot.floor === 1 && view === "living");
}

function makeContactTexture() {
  const sz = 48, rgba = new Uint8Array(sz * sz * 4);
  for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
    const i = 4 * (y * sz + x), d = Math.hypot((x - 23.5) / 23.5, (y - 23.5) / 23.5);
    rgba.set([54, 40, 35, Math.round(106 * Math.max(0, 1 - d) ** 1.5)], i);
  }
  const tex = new THREE.DataTexture(rgba, sz, sz);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

async function getAtlas(source: string, signal: AbortSignal) {
  const url = new URL(source, location.href);
  if (url.origin !== location.origin) throw new Error("Resident atlas must be same-origin");
  const r = await fetch(url, { signal, mode: "same-origin" });
  if (!r.ok) throw new Error("Resident atlas HTTP " + r.status);
  const tmp = URL.createObjectURL(await r.blob());
  const image = new Image();
  try {
    image.src = tmp;
    await image.decode();
    if (signal.aborted) throw new DOMException("Resident atlas load aborted", "AbortError");
    if (image.naturalWidth !== COLS * FRAME_PX_W || image.naturalHeight !== ROWS * FRAME_PX_H) {
      throw new Error("Resident atlas dimensions do not match 8x3 ABI");
    }
    return image;
  } finally {
    URL.revokeObjectURL(tmp);
  }
}

function alphaMask(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const w = image.naturalWidth / MASK_DIVISOR, h = image.naturalHeight / MASK_DIVISOR;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Cannot verify resident atlas hit regions");
  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  for (let p = 0; p < alpha.length; p++) alpha[p] = data[p * 4 + 3]!;
  return { w, h, alpha };
}

function sprite(scene: THREE.Scene, spot: Spot, image: HTMLImageElement, shadow: THREE.DataTexture) {
  const mask = alphaMask(image);
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false; // no filtering into the adjacent frame
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const root = new THREE.Group();
  root.name = "villa-resident-far-" + spot.id;
  root.position.set(spot.x, FLOOR_Y[`f${spot.floor}`] + .003, spot.z);
  root.visible = false;
  const geo = new THREE.PlaneGeometry(FRAME_W, FRAME_H);
  geo.translate((.5 - FOOT_U) * FRAME_W, (.5 - FOOT_V) * FRAME_H, 0);
  const figure = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: texture, alphaTest: ALPHA_CUTOFF, depthWrite: true, toneMapped: false,
  }));
  const base = new THREE.Mesh(new THREE.PlaneGeometry(.63, .45), new THREE.MeshBasicMaterial({
    map: shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false,
  }));
  base.rotation.x = -Math.PI / 2;
  root.add(figure, base);
  scene.add(root);
  let col = -1, row = -1;
  return {
    root, spot,
    // The far figure is an unlit billboard, so it must borrow the room's
    // light by tint: full colour by day, warm and dimmer under the night
    // lamps (never brighter than the piano or bathtub), cooler and
    // darker still once the house sleeps. Contact shadow deepens too.
    setNight(night: number, awake: number) {
      const warm = [0.98, 0.86, 0.72], asleep = [0.62, 0.58, 0.58];
      const k = night * (1 - awake);
      figure.material.color.setRGB(
        1 + (warm[0]! - 1) * night + (asleep[0]! - warm[0]!) * k,
        1 + (warm[1]! - 1) * night + (asleep[1]! - warm[1]!) * k,
        1 + (warm[2]! - 1) * night + (asleep[2]! - warm[2]!) * k,
      );
      base.material.opacity = 0.9 + 0.45 * night;
    },
    orient(camera: THREE.Camera, cameraPos: THREE.Vector3) {
      camera.getWorldQuaternion(figure.quaternion); // already baked at matching elevation
      const x = cameraPos.x - root.position.x, y = cameraPos.y - root.position.y, z = cameraPos.z - root.position.z;
      const frame = farResidentFrame(x, y, z, col, row);
      if (col !== frame.col || row !== frame.row) {
        col = frame.col;
        row = frame.row;
        texture.repeat.set((FRAME_PX_W - 2 * HALF_TEXEL) / image.naturalWidth, (FRAME_PX_H - 2 * HALF_TEXEL) / image.naturalHeight);
        texture.offset.set((col * FRAME_PX_W + HALF_TEXEL) / image.naturalWidth,
          ((ROWS - 1 - row) * FRAME_PX_H + HALF_TEXEL) / image.naturalHeight);
      }
      root.updateMatrixWorld(true); // pointer picking can precede next render
    },
    pick(ray: THREE.Raycaster, maxDistance: number) {
      if (!root.visible || col < 0) return undefined;
      const hit = ray.intersectObject(figure, false)[0];
      if (!hit?.uv || hit.distance >= maxDistance) return undefined;
      const x = Math.floor((col * FRAME_PX_W + HALF_TEXEL + hit.uv.x * (FRAME_PX_W - 2 * HALF_TEXEL)) / MASK_DIVISOR);
      const y = Math.floor((row * FRAME_PX_H + HALF_TEXEL + (1 - hit.uv.y) * (FRAME_PX_H - 2 * HALF_TEXEL)) / MASK_DIVISOR);
      return x >= 0 && x < mask.w && y >= 0 && y < mask.h && mask.alpha[y * mask.w + x]! / 255 >= ALPHA_CUTOFF ? hit.distance : undefined;
    },
    dispose() {
      scene.remove(root);
      geo.dispose();
      figure.material.dispose();
      texture.dispose();
      base.geometry.dispose();
      base.material.dispose();
    },
  };
}

export function attachVillaResidentLod(
  scene: THREE.Scene, urls: ResidentAssets, opts: ResidentLodOptions = {}, pilot?: ChiiKitchenPilot,
) {
  const complete = residentSpots.every(spot => Boolean(opts.far?.[spot.id]));
  let old: Active | undefined, close: Active | undefined;
  let closeId: VillaActor | undefined;
  // True once the close model was visible at a previous update, i.e. it
  // has actually been rendered (update runs before render each tick).
  // The far sprite stays up until then, so the swap never shows a gap
  // while the close GLB uploads.
  let closePainted = false;
  let loadFar: {spot: Spot; ctl: AbortController} | undefined;
  let closed = false, lodActive = false, defer = true;
  let nightAmount = 0, awakeAmount = 1;
  let shadow: THREE.DataTexture | undefined;
  const cameraPos = new THREE.Vector3();
  const sprites = new Map<VillaActor, ReturnType<typeof sprite>>();
  const fallback = new Map<VillaActor, Active>();
  const tried = new Set<VillaActor>();
  const failed = new Set<VillaActor>();
  function loadNext(view: FloorView, focus?: VillaActor | null) {
    if (loadFar) return;
    const spot = residentSpots.find(s => !tried.has(s.id) && inView(s, view, focus));
    if (!spot) return;
    tried.add(spot.id);
    const req = {spot, ctl: new AbortController()};
    loadFar = req;
    const timeout = setTimeout(() => req.ctl.abort(), 15000);
    void getAtlas(opts.far![spot.id]!, req.ctl.signal).then(image => {
      if (!closed && lodActive && loadFar === req) {
        const view = sprite(scene, spot, image, shadow ??= makeContactTexture());
        view.setNight(nightAmount, awakeAmount);
        sprites.set(spot.id, view);
      }
    }).catch(err => {
      if (closed || !lodActive || loadFar !== req) return;
      console.warn("Villa resident far atlas rejected; using legacy GLB", spot.id, err);
      failed.add(spot.id);
    }).finally(() => {
      clearTimeout(timeout);
      if (loadFar === req) loadFar = undefined;
    });
  }
  function resetClose() {
    close?.dispose();
    close = undefined;
    closeId = undefined;
    closePainted = false;
  }
  function disposeFar() {
    loadFar?.ctl.abort();
    loadFar = undefined;
    for (const view of sprites.values()) view.dispose();
    for (const resident of fallback.values()) resident.dispose();
    sprites.clear();
    fallback.clear();
    tried.clear();
    failed.clear();
    shadow?.dispose();
    shadow = undefined;
    defer = true;
  }
  function activateClose(id: VillaActor) {
    const approved = opts.configureReviewedClose && opts.reviewedClose?.[id];
    const source = approved || urls[id];
    if (source) close = attachVillaResidents(scene, {[id]: source}, undefined,
      approved ? opts.configureReviewedClose : undefined,
      // Reviewed close failed (network, parse, height gate): fall back
      // to the legacy GLB for this focus session instead of leaving
      // only the far sprite. The far sprite stays up throughout.
      approved && urls[id] ? failedId => {
        if (closed || closeId !== failedId) return;
        console.warn("Reviewed close model failed; falling back to legacy GLB", failedId);
        close?.dispose();
        closePainted = false;
        close = attachVillaResidents(scene, {[failedId]: urls[failedId]});
      } : undefined);
    closeId = id;
  }
  return {
    setNight(night: number, awake: number) {
      nightAmount = night; awakeAmount = awake;
      for (const resident of sprites.values()) resident.setNight(night, awake);
    },
    update(camera: THREE.Camera, mobile: boolean, view: FloorView, moving = false, focus?: VillaActor | null, dt = 0, reduceMotion = false) {
      if (closed) return;
      // Warm only the mobile atlases after the first quiet far frame.
      // Full models still load on demand and are released on retreat.
      if ((view === "show" || view === "coast") && !focus && !pilot) {
        resetClose();
        for (const resident of sprites.values()) resident.root.visible = false;
        for (const resident of fallback.values()) resident.update("coast", moving, focus, dt, reduceMotion);
        old?.update(view, moving, focus, dt, reduceMotion);
        if (!moving) {
          old?.dispose();
          old = undefined;
          if (complete && mobile) {
            lodActive = true;
            for (const [id, resident] of fallback) {
              resident.dispose();
              failed.add(id);
            }
            fallback.clear();
            if (defer) defer=false;
            else loadNext("daily");
          } else if (lodActive) {
            disposeFar();
            lodActive = false;
          }
        }
        return;
      }
      // The existing opt-in Mixamo QA pilot is not a stationary resident.
      if (!complete || !mobile || pilot) {
        if (lodActive) { disposeFar(); resetClose(); }
        lodActive = false;
        old ??= attachVillaResidents(scene, urls, pilot);
        old.update(view, moving, focus, dt, reduceMotion);
        return;
      }
      lodActive = true;
      if (old) { old.dispose(); old = undefined; }
      const wanted = view === "focus" && focus ? focus : undefined;
      if (wanted !== closeId) {
        resetClose();
        if (wanted) activateClose(wanted);
      }
      close?.update(view, moving, focus, dt, reduceMotion);
      camera.getWorldPosition(cameraPos);
      for (const resident of sprites.values()) {
        resident.root.visible = inView(resident.spot, view, focus) && (!wanted || !closePainted);
        if (resident.root.visible) resident.orient(camera, cameraPos);
      }
      closePainted = Boolean(wanted && close?.hasVisible(wanted));
      for (const resident of fallback.values()) {
        // The coast view excludes residents and ensures legacy fallbacks
        // cannot appear or compete while a detailed focus model is displayed.
        resident.update(wanted ? "coast" : view, moving, focus, dt, reduceMotion);
      }
      if (!moving && !wanted) {
        for (const id of failed) {
          const spot=residentSpots.find(s=>s.id===id);
          if (!spot || !inView(spot,view,focus)) continue;
          failed.delete(id);
          if (urls[id]) fallback.set(id,attachVillaResidents(scene,{[id]:urls[id]}));
        }
      }
      // Overlap atlas requests with the entry flight, including cold starts.
      if (view==="daily" || (!moving && !(wanted && close?.hasVisible(wanted)))) loadNext(view,focus);
    },
    pick(ray: THREE.Raycaster, maxDistance: number) {
      if (!lodActive) return old?.pick(ray, maxDistance);
      if (closeId && close?.hasVisible(closeId)) return close.pick(ray, maxDistance);
      let best: VillaActor | undefined;
      for (const view of sprites.values()) {
        const distance = view.pick(ray, maxDistance);
        if (distance !== undefined) { best = view.spot.id; maxDistance = distance; }
      }
      if (!closeId) for (const resident of fallback.values()) {
        const hit = resident.pickHit(ray, maxDistance);
        if (hit) { best = hit.id; maxDistance = hit.distance; }
      }
      return best;
    },
    pilotPhase() { return old?.pilotPhase(); },
    isPilotActive(view: FloorView, focus?: VillaActor | null) { return old?.isPilotActive(view, focus) ?? false; },
    dispose() {
      closed = true;
      disposeFar();
      resetClose();
      old?.dispose();
      old = undefined;
    },
  };
}
