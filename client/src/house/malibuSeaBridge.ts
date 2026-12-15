import * as T from "three";
import type { PaintBatch } from "./malibu";

type P = [number, number, number];
const { sin, cos, PI } = Math;
const stone = 0xf4eadb, stoneShade = 0xe3d6c4, trim = 0xfffaf0;
const roadAsphalt = 0xe6dcd0, curbStone = 0xf7efe4, roofRose = 0xe2a8b8;
const creamTimber = 0xfaf2e4;

/** Two real parking bays in the NW coastal parking lot (west of the boardwalk). */
export const PARKING_BAYS = [
  { x: -12.15, y: 0.044, z: -7.20 }, // Bay 0: open west bay
  { x: -10.80, y: 0.044, z: -6.20 }, // Bay 1: sheltered carport bay
] as const;

/**
 * Low coastal sea bridge lying flat on the water, all the way across:
 *  - t = 0 starts cleanly on DRY NW island land at (-10.80, 0.05, -11.20),
 *    well WEST of the wooden boardwalk (which begins at x = -8.70).
 *  - t = 1 anchors into the mainland mountain foot at (-16.30, 0.35, -78.20):
 *    addLanding's front shoreline sits at z ≈ -78 around x ≈ -16, so the
 *    deck now truly reaches the far shore instead of dying mid-sea on an
 *    islet (Jade 2026-12-14: 桥要跟对面的山连接起来，不能在海中间就没了).
 * Length ~67 but arch rise stays only 0.38 and the deck peak stays
 * y ≈ 0.57: length alone never stood the bridge up — the old 1.56-high
 * arch did. Keep rise ≤ 0.4 and peak ≤ 0.7 so it hugs the water.
 */
export function bridgePoint(t: number, offset = 0, lift = 0): P {
  const dz = 67.0;
  const dx = -2.2 * PI * cos(PI * t) - 5.5;
  const k = offset / Math.hypot(dx, dz);
  return [
    -10.80 - 2.2 * sin(PI * t) - 5.5 * t + k * dz,
    0.05 + 0.30 * t + 0.38 * sin(PI * t) ** 1.45 + lift,
    -11.20 - dz * t + k * dx,
  ];
}

/** Smooth driveway connecting the NW parking apron (-10.80, -7.80) to bridgehead (-10.80, -11.20). */
function approachPoint(s: number, offset = 0, lift = 0): P {
  const p0x = -10.80, p0z = -7.80;
  const p1x = -10.80, p1z = -11.20;
  const t0x = 0.0, t0z = -3.40;
  const t1z = -3.40, t1x = t1z * (2.2 * PI + 5.5) / 67;
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const x = h00 * p0x + h10 * t0x + h01 * p1x + h11 * t1x;
  const z = h00 * p0z + h10 * t0z + h01 * p1z + h11 * t1z;
  const dh00 = 6 * s2 - 6 * s;
  const dh10 = 3 * s2 - 4 * s + 1;
  const dh01 = -6 * s2 + 6 * s;
  const dh11 = 3 * s2 - 2 * s;
  const dx = dh00 * p0x + dh10 * t0x + dh01 * p1x + dh11 * t1x;
  const dz = -(dh00 * p0z + dh10 * t0z + dh01 * p1z + dh11 * t1z);
  const k = offset / Math.hypot(dx, dz);
  return [x + k * dz, 0.044 + 0.006 * s + lift, z + k * dx];
}

/** Mountain-foot approach: a short ramp climbing from the bridgehead
 *  into the mainland hillside (ends z ≈ -81.4, y ≈ 0.69, where the slope
 *  itself has risen to meet it) — the road ends inside the mountain
 *  foot, never mid-sea. */
function mainlandRoadPoint(r: number, offset = 0, lift = 0): P {
  const [p0x, p0y, p0z] = bridgePoint(1, 0, 0);
  const dx = -0.6, dz = -3.2;
  // Match the wide bridge's last cross-section exactly, then turn the
  // ramp gently towards its existing endpoint in the mountain.
  const bend = (2.2 * PI - 5.5) * (-dz / 67) - dx;
  const x = p0x + dx * r + bend * r * (1-r)**2;
  const tangent = dx + bend * (1-r) * (1-3*r);
  const len = Math.hypot(tangent, dz) || 1;
  return [
    x - offset * (dz / len),
    p0y + 0.34 * r + lift,
    p0z + dz * r + offset * (tangent / len),
  ];
}

/**
 * Continuous road curve between a specific parking bay (u = 0) and the far mainland highway (u = 1):
 *  - u in [0.00, 0.09]: smooth maneuver between Bay 0 or Bay 1 and the lot exit (-10.80, -8.50)
 *  - u in [0.09, 0.14]: driveway apron to bridgehead (-10.80, -11.20)
 *  - u in [0.14, 0.78]: low sea bridge flat on the water, all the way to the far shore
 *  - u in [0.78, 1.00]: short climb up the mountain-foot approach ramp
 */
export function coastalBayRoadPoint(bay: 0 | 1, u: number, offset = 0, lift = 0): P {
  const clamped = Math.max(0, Math.min(1, u));
  if (clamped < 0.09) {
    const s = clamped / 0.09;
    const s2 = s * s, s3 = s2 * s;
    const b = PARKING_BAYS[bay];
    const [ex, ey, ez] = approachPoint(0.24, offset, 0);
    // Cubic Hermite: exits bay heading cleanly north (-z) and aligns seamlessly with approachPoint(0.24)
    const t0x = 0, t0z = -2.1;
    const t1x = bay === 0 ? 1.3 : 0.0, t1z = -2.2;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = s3 - 2 * s2 + s;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = s3 - s2;
    const x = h00 * b.x + h10 * t0x + h01 * ex + h11 * t1x;
    const z = h00 * b.z + h10 * t0z + h01 * ez + h11 * t1z;
    return [x, b.y + (ey - b.y) * s + lift, z];
  }
  if (clamped < 0.14) {
    const s = 0.24 + ((clamped - 0.09) / 0.05) * 0.76;
    return approachPoint(s, offset, lift);
  }
  if (clamped <= 0.78) {
    return bridgePoint((clamped - 0.14) / 0.64, offset, lift);
  }
  return mainlandRoadPoint((clamped - 0.78) / 0.22, offset, lift);
}

/** Legacy alias preserved for compatibility. */
export function coastalRoadPoint(u: number, offset = 0, lift = 0): P {
  return coastalBayRoadPoint(1, u, offset, lift);
}

/** Charming French Coastal Mini Parking Lot + Wooden Carport Pergola on dry NW land (-11.45, -7.35). */
function addCoastalParkingLot(land: PaintBatch, night: PaintBatch) {
  const cx = -11.45, cz = -7.35, y = 0.036;

  // Paved cream-stone parking courtyard apron (3.85m wide × 4.25m deep)
  land.box(cx, y - 0.014, cz, 3.85, 0.045, 4.25, roadAsphalt);
  // Crisp low stone perimeter curbs (leaving the north driveway exit cleanly open)
  land.box(cx - 1.94, y + 0.035, cz, 0.12, 0.09, 4.35, curbStone);
  // A single pedestrian opening in the east curb, facing the garden loop.
  land.box(cx + 1.94, y + 0.035, -9.0875, 0.12, 0.09, .275, curbStone);
  land.box(cx + 1.94, y + 0.035, -6.1625, 0.12, 0.09, 1.975, curbStone);
  land.box(cx, y + 0.035, cz + 2.12, 3.95, 0.09, 0.12, curbStone);

  // Subtle white painted parking-bay stripes & stone wheel stops for Bay 0 & Bay 1
  for (const bx of [-12.78, -11.52, -10.12]) {
    land.box(bx, y + 0.012, cz + 0.35, 0.06, 0.008, 2.35, trim);
  }
  // Bay 0 wheel stop & Bay 1 wheel stop
  land.box(-12.15, y + 0.042, -6.42, 0.80, 0.065, 0.10, stoneShade);
  land.box(-10.80, y + 0.042, -5.56, 0.80, 0.065, 0.10, stoneShade);

  // Charming cream timber French Carport Pergola sheltering Bay 1 (-10.80, -6.20)
  const px = -10.80, pz = -6.20, py = y;
  const cw = 1.54, cd = 1.66, ch = 1.08;
  for (const sx of [-cw / 2 + 0.08, cw / 2 - 0.08]) {
    for (const sz of [-cd / 2 + 0.08, cd / 2 - 0.08]) {
      land.tube([px + sx, py, pz + sz], [px + sx, py + ch, pz + sz], 0.046, 0.040, creamTimber, 6);
      land.box(px + sx, py + 0.06, pz + sz, 0.13, 0.12, 0.13, stone);
    }
  }
  land.box(px, py + ch + 0.04, pz, cw + 0.14, 0.08, cd + 0.14, creamTimber);
  land.box(px, py + ch + 0.12, pz, cw + 0.04, 0.10, cd + 0.04, roofRose);
  land.box(px, py + ch * 0.52, pz + cd / 2 - 0.04, cw - 0.12, ch * 0.92, 0.07, 0xeadfce);
  night.ball(px, py + ch - 0.04, pz - 0.18, 0.055, 0.038, 0.055, 0xffe4aa, 0);

  // Low coastal stone bollard lamps flanking the lot entrance (daytime-visible stone posts)
  for (const [bx, bz] of [[-12.95, -9.28], [-9.43, -9.28]] as const) {
    land.box(bx, y + 0.16, bz, 0.22, 0.32, 0.22, stone);
    land.box(bx, y + 0.35, bz, 0.26, 0.06, 0.26, trim);
    land.ball(bx, y + 0.44, bz, 0.075, 0.085, 0.075, 0xfff5dc, 0);
    night.ball(bx, y + 0.44, bz, 0.082, 0.088, 0.082, 0xffe4aa, 0);
  }
  // Soft hydrangea planter beside the west curb
  land.box(-13.15, y + 0.14, -7.35, 0.28, 0.26, 1.35, stone);
  for (let i = -2; i <= 2; i++) {
    land.ball(-13.15, y + 0.34, -7.35 + i * 0.25, 0.15, 0.13, 0.15, i % 2 === 0 ? 0x7aa874 : 0xe9b8c8, 0);
  }
}

export function addSeaBridge(land: PaintBatch, night: PaintBatch) {
  // Widen the road, its curbs and railings together; the low arch is unchanged.
  const outer = 0.84, edge = outer - 0.06;

  // 1. NW Coastal Mini Parking Lot + Sheltered Carport + Approach Driveway (cleanly WEST of boardwalk)
  addCoastalParkingLot(land, night);

  const appSegs = 6;
  const apt = (i: number, x = 0, y = 0) => approachPoint(i / appSegs, x, y);
  for (let i = 0; i < appSegs; i++) {
    const n = i + 1;
    land.quad(apt(i, -outer), apt(i, outer), apt(n, outer), apt(n, -outer), roadAsphalt);
    for (const side of [-1, 1]) {
      const a = side === 1 ? i : n, b = side === 1 ? n : i;
      land.quad(apt(a, side * outer, 0.04), apt(a, side * outer, -0.05), apt(b, side * outer, -0.05), apt(b, side * outer, 0.04), trim);
      land.quad(apt(a, side * (outer + 0.08), 0.04), apt(a, side * outer, 0.04), apt(b, side * outer, 0.04), apt(b, side * (outer + 0.08), 0.04), stone);
    }
  }

  // 2. Main arched sea bridge spanning dry NW shore to the Mainland Coastal Highway
  const segments = 46;
  const pt = (i: number, x = 0, y = 0) => bridgePoint(i / segments, x, y);

  const [ax, ay, az] = pt(0);
  // Bridgehead abutment: a deep stone block sunk well into the shore
  // (bottom -0.50, below the sloping beach) so the deck visibly grows
  // out of the land instead of resting on a shallow pad. Its top kisses
  // the deck start (ay + 0.004): enough to anchor the first point into
  // the shore, far too little to read as a step across the deck.
  land.box(ax, ay - 0.271, az, 2 * outer + .40, 0.55, 1.15, stoneShade, 0.18);
  for (const side of [-1, 1]) {
    const [px, py, pz] = pt(0, side * (outer + .10), 0);
    land.box(px, py + 0.28, pz, 0.25, 0.56, 0.25, stone, 0.34);
    land.box(px, py + 0.59, pz, 0.29, 0.06, 0.29, trim, 0.34);
    land.ball(px, py + 0.69, pz, 0.085, 0.095, 0.085, 0xfff4da, 0);
    night.geo(new T.OctahedronGeometry(0.105).translate(px, py + 0.69, pz), 0xffe2a8);
  }

  for (let i = 0; i < segments; i++) {
    const n = i + 1;
    land.quad(pt(i, -outer), pt(i, outer), pt(n, outer), pt(n, -outer), roadAsphalt);
    land.quad(pt(i, outer, -0.30), pt(i, -outer, -0.30), pt(n, -outer, -0.30), pt(n, outer, -0.30), stoneShade);
    for (const side of [-1, 1]) {
      const a = side === 1 ? i : n, b = side === 1 ? n : i;
      land.quad(pt(a, side * outer), pt(a, side * outer, -0.30), pt(b, side * outer, -0.30), pt(b, side * outer), trim);
      const rail = (j: number) => pt(j, side * edge, 0.40);
      land.tube(rail(i), rail(n), 0.034, 0.034, trim, 4, true);
      land.tube(pt(i, side * edge), rail(i), 0.024, 0.022, stone, 3, true);
      if (i % 6 === 3 && i < segments - 2) {
        const lamp = pt(i, side * edge, 0.50);
        land.tube(rail(i), lamp, 0.042, 0.048, trim, 4, true);
        land.ball(lamp[0], lamp[1] + 0.03, lamp[2], 0.058, 0.064, 0.058, 0xfff5dc, 0);
        night.geo(new T.OctahedronGeometry(0.082).translate(lamp[0], lamp[1] + 0.03, lamp[2]), 0xffe4aa);
      }
    }
    // Piers every 4 segments: thick tapered shafts rooted at -0.62
    // (waterline is -0.141, so the shaft stands visibly in the sea and
    // keeps going below it), a wide footing collar straddling the
    // waterline, and a flared head that bites into the deepened deck
    // skirt (underside at deck -0.30) — no pier ever dangles.
    if (i >= 2 && i <= segments - 4 && i % 4 === 2) {
      const [x, y, z] = pt(i);
      land.tube([x, -0.62, z], [x, -0.30, z], 0.38, 0.34, stoneShade, 7, true);
      land.tube([x, -0.30, z], [x, 0.02, z], 0.44, 0.38, stone, 7, true);
      // Low deck (peak y ~0.58): one short flared head into the skirt.
      land.tube([x, 0.02, z], [x, y - 0.26, z], 0.35, 0.50, stone, 7, true);
    }
  }

  for (const side of [-1, 1]) {
    land.tube(pt(segments, side * edge), pt(segments, side * edge, 0.40), 0.024, 0.022, stone, 3, true);
  }

  // 3. Mainland mountain-foot landing: the far bridgehead is anchored
  // into the hillside itself (addLanding's shoreline at z ≈ -78), not
  // onto a mid-sea islet. A deep stone abutment grows out of the slope
  // and kisses the deck end (top fy + 0.01), then a short stone
  // causeway ramp climbs from the bridgehead into the mountain foot
  // along mainlandRoadPoint, its stone skirts sunk into the slope so
  // nothing floats and there is no step at the seam.
  const [fx, fy, fz] = pt(segments);
  land.box(fx - 0.15, fy - 0.55, fz + 0.25, 2 * outer + .85, 1.12, 3.20, stoneShade, 0.10);
  const rampSegs = 4;
  const rpt = (i: number, x = 0, y = 0) => mainlandRoadPoint(i / rampSegs, x, y);
  for (let i = 0; i < rampSegs; i++) {
    const n = i + 1;
    land.quad(rpt(i, -outer), rpt(i, outer), rpt(n, outer), rpt(n, -outer), roadAsphalt);
    for (const side of [-1, 1]) {
      const a = side === 1 ? i : n, b = side === 1 ? n : i;
      land.quad(rpt(a, side * outer, 0.03), rpt(a, side * outer, -0.62), rpt(b, side * outer, -0.62), rpt(b, side * outer, 0.03), stoneShade);
      land.quad(rpt(a, side * (outer + 0.08), 0.03), rpt(a, side * outer, 0.03), rpt(b, side * outer, 0.03), rpt(b, side * (outer + 0.08), 0.03), stone);
    }
  }
  // Hillside shrubs flanking the ramp, half-sunk into the slope.
  for (const side of [-1, 1]) {
    land.ball(fx + side * 1.95, fy + 0.18, fz - 1.9, 1.0, 0.9, 1.0, side > 0 ? 0x7ca27a : 0x6f9874, 0);
    land.ball(fx + side * 2.6, fy + 0.42, fz - 3.4, 1.15, 1.05, 1.10, 0x84aa80, 0);
  }

  // Subtle distant starry coastal pin-lights ("星星点点") scattered naturally along the far mainland hills & shore at night
  const starryShoreLights: readonly [number, number, number, number, number][] = [
    [-62, 0.92, -80.4, 0.10, 0xffdca0],
    [-55, 1.38, -83.2, 0.085, 0xf6c496],
    [-51, 0.85, -79.8, 0.095, 0xffe6b8],
    [-46, 1.18, -82.6, 0.08, 0xffd598],
    [-42, 1.62, -85.0, 0.085, 0xffe2ad],
    [-38, 0.86, -79.6, 0.09, 0xffdca0],
    [-33, 1.32, -83.4, 0.08, 0xf7c592],
    [-29, 0.94, -81.0, 0.09, 0xffe4b4],
    [-24, 1.24, -82.8, 0.085, 0xffdca0],
    [-18, 0.86, -79.8, 0.09, 0xffe6b8],
    [-12, 1.44, -84.1, 0.08, 0xf5be8c],
    [-7, 1.05, -81.8, 0.09, 0xffdca0],
    [-1, 1.52, -84.6, 0.085, 0xffe4b2],
    [5, 0.92, -80.4, 0.09, 0xffd69a],
    [11, 1.28, -83.2, 0.08, 0xffe2ae],
    [17, 1.02, -81.5, 0.085, 0xf7c390],
  ];
  for (const [lx, ly, lz, lr, col] of starryShoreLights) {
    night.ball(lx, ly, lz, lr, lr * 0.72, lr, col, 0);
  }
}

/**
 * Sweeping Mainland Continental Coastline & Multi-Layered Coastal Hills (x = -96 .. +52).
 * Clean natural headland silhouette with zero blocky buildings.
 */
export function addLanding(earth: PaintBatch) {
  const profile = (x: number, d: number): P => {
    const end = Math.max(0, 1 - ((x + 22) / 76) ** 2);
    const z = -92.0 + 16.5 * end * d + 2.8 * sin(x * 0.14);
    const h = 1.65
      + 2.45 * Math.exp(-(((x + 56) / 14) ** 2))
      + 1.95 * Math.exp(-(((x + 30) / 12) ** 2))
      + 2.20 * Math.exp(-(((x + 6) / 13) ** 2))
      + 2.65 * Math.exp(-(((x - 24) / 16) ** 2));
    return [x, -0.25 + h * Math.pow(end, 0.65) * (1 - d * d) ** 1.6, z];
  };
  const tint = ([, y]: P) =>
    new T.Color(0x90b9cf).lerp(new T.Color(0xaed0c6), Math.min(1, Math.max(0, y * 0.32)));
  const cols = 38;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < 6; j++) {
      const x = -96 + (148 * i) / cols, u = x + 148 / cols;
      const v = 1 - j * (2 / 6), w = 1 - (j + 1) * (2 / 6);
      const a = profile(x, v), b = profile(u, v), c = profile(u, w), d = profile(x, w);
      if (i === 0) earth.tri(a, b, c, tint(a), tint(b), tint(c));
      else if (i === cols - 1) earth.tri(a, c, d, tint(a), tint(c), tint(d));
      else earth.quad(a, b, c, d, tint(a), tint(b), tint(c), tint(d));
    }
  }
}
