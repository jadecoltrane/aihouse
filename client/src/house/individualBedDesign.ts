import * as T from "three";
import type { MemberFinish } from "./collectionPieces";

type Pt = [number, number];
type Metalwork = {
  frame: T.Material;
  panel: T.Material;
  trim: T.Material;
  contrast: T.Material;
  ivory: T.Material;
};
const index: Record<MemberFinish, number> = { chii: 0, gemini: 1, gpt: 2, grok: 3 };

const frameShape = (bottom: number, crown: (s: T.Shape) => void) => {
  const s = new T.Shape();
  s.moveTo(-0.296, bottom);
  s.lineTo(0.296, bottom);
  crown(s);
  s.lineTo(-0.296, bottom);
  s.closePath();
  return s;
};

const header = (x: number, y: number, z: number, m: T.Material, w = 0.018) => {
  const s = new T.Mesh(new T.SphereGeometry(w, 9, 6), m);
  s.position.set(x, y, z);
  return s;
};

function plate(shape: T.Shape, z: number, d: number, m: T.Material, name: string) {
  const o = new T.Mesh(new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 8 }), m);
  o.position.z = z;
  o.name = name;
  o.receiveShadow = true;
  return o;
}

function line(pts: Pt[], z: number, m: T.Material, r = 0.011, name = "bed_detail") {
  const path = new T.CatmullRomCurve3(pts.map(([x, y]) => new T.Vector3(x, y, z)));
  const o = new T.Mesh(new T.TubeGeometry(path, Math.max(5, pts.length * 4), r, 6, false), m);
  o.name = name;
  o.receiveShadow = true;
  return o;
}

function rail(w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material, name: string) {
  const o = new T.Mesh(new T.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.name = name;
  o.receiveShadow = true;
  return o;
}

/** 5-lobe scalloped cloud-wave profile inspired by the blush princess bed reference (IMG_0819). */
function scallopedWaveShape(bottom: number, baseTop: number, lobeAmp: number): T.Shape {
  return frameShape(bottom, (s) => {
    const lobes = 5;
    const x0 = 0.296, x1 = -0.296;
    const step = (x1 - x0) / lobes;
    s.lineTo(x0, baseTop - lobeAmp * 0.25);
    for (let i = 0; i < lobes; i++) {
      const ax = x0 + i * step;
      const bx = ax + step;
      const mx = (ax + bx) * 0.5;
      // Gently crown the center lobes slightly higher
      const centerLift = Math.cos(((i + 0.5) / lobes - 0.5) * Math.PI) * lobeAmp * 0.45;
      const peakY = baseTop + lobeAmp + centerLift;
      const dipY = baseTop - lobeAmp * 0.15 + centerLift * 0.45;
      s.bezierCurveTo(
        ax + step * 0.14, peakY,
        bx - step * 0.14, peakY,
        bx, i === lobes - 1 ? baseTop - lobeAmp * 0.25 : dipY,
      );
      void mx;
    }
  });
}

/** Lathe-turned vintage French wooden bed post with decorative bead rings & finial (IMG_0821 & IMG_0818). */
function turnedPost(
  x: number, z: number, height: number, m: T.Material, finialMat: T.Material, name: string,
): T.Group {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, 0, z);
  const pts: T.Vector2[] = [
    new T.Vector2(0.011, 0.00),
    new T.Vector2(0.017, 0.05),
    new T.Vector2(0.014, 0.14),
    new T.Vector2(0.022, 0.20),
    new T.Vector2(0.016, 0.25),
    new T.Vector2(0.015, height - 0.12),
    new T.Vector2(0.022, height - 0.085),
    new T.Vector2(0.013, height - 0.055),
    new T.Vector2(0.019, height - 0.025),
    new T.Vector2(0.008, height),
  ];
  const shaft = new T.Mesh(new T.LatheGeometry(pts, 10), m);
  shaft.receiveShadow = true;
  g.add(shaft);
  const ball = new T.Mesh(new T.SphereGeometry(0.020, 9, 7), finialMat);
  ball.position.y = height + 0.015;
  g.add(ball);
  return g;
}

/**
 * Bespoke headboards & footboards for each of the 4 girls, inspired directly by the 6 reference photos:
 *  - chii:   Scalloped 5-lobe cloud-wave blush princess bed (IMG_0819)
 *  - gemini: Soft curved cloud-tufted sky princess bed ready for sheer fairy-light canopy (IMG_0820)
 *  - gpt:    Vintage French cream 4-poster turned-spindle bed (IMG_0821 & IMG_0818)
 *  - grok:   Quilted wisteria-lavender ruffled romantic bed (IMG_0817 & IMG_0822)
 */
export function addBedEnds(g: T.Group, kind: MemberFinish, hi: number, m: Metalwork) {
  const h = new T.Group();
  h.name = "bed_head_" + kind;
  const f = new T.Group();
  f.name = "bed_foot_" + kind;

  if (kind === "chii") {
    // 5-lobe scalloped blush-pink cloud headboard & matching scalloped footboard (IMG_0819)
    const headShape = scallopedWaveShape(0.16, hi - 0.045, 0.048);
    h.add(plate(headShape, -0.514, 0.048, m.panel, "chii_scalloped_cloud_head"));
    // Soft ivory inner scalloped piping reveal
    const innerHead = scallopedWaveShape(0.24, hi - 0.095, 0.036);
    const liner = plate(innerHead, -0.464, 0.014, m.ivory, "chii_scalloped_head_liner");
    liner.scale.x = 0.86;
    h.add(liner);
    // Cute blush corner posts with rounded ball finials
    for (const side of [-1, 1]) {
      h.add(turnedPost(side * 0.298, -0.492, hi - 0.015, m.panel, m.panel, "chii_head_post"));
      f.add(turnedPost(side * 0.298, 0.498, 0.365, m.panel, m.panel, "chii_foot_post"));
    }
    // Matching 5-lobe scalloped blush-pink footboard
    const footShape = scallopedWaveShape(0.15, 0.305, 0.036);
    f.add(plate(footShape, 0.478, 0.042, m.panel, "chii_scalloped_cloud_foot"));
  } else if (kind === "gemini") {
    // Dreamy curved sky-blue padded princess headboard with cream scalloped trim (IMG_0820)
    const arch = frameShape(0.165, (s) => {
      s.lineTo(0.296, hi - 0.13);
      s.bezierCurveTo(0.28, hi - 0.02, 0.14, hi + 0.015, 0, hi + 0.015);
      s.bezierCurveTo(-0.14, hi + 0.015, -0.28, hi - 0.02, -0.296, hi - 0.13);
    });
    h.add(plate(arch, -0.514, 0.048, m.ivory, "gemini_cloud_head_frame"));
    const padShape = frameShape(0.24, (s) => {
      s.lineTo(0.275, hi - 0.155);
      s.bezierCurveTo(0.25, hi - 0.055, 0.13, hi - 0.025, 0, hi - 0.025);
      s.bezierCurveTo(-0.13, hi - 0.025, -0.25, hi - 0.055, -0.275, hi - 0.155);
    });
    const pad = plate(padShape, -0.464, 0.024, m.panel, "gemini_sky_padded_head");
    pad.scale.x = 0.88;
    h.add(pad);
    // Vertical cloud-tuft pleats & pearl buttons
    for (let i = -2; i <= 2; i++) {
      const bx = i * 0.095;
      h.add(header(bx, hi - 0.155, -0.438, m.ivory, 0.011));
    }
    h.add(header(0, hi + 0.022, -0.488, m.contrast, 0.016));
    // Low curved ivory footboard with slender corner posts
    const footShape = scallopedWaveShape(0.155, 0.258, 0.022);
    f.add(plate(footShape, 0.480, 0.038, m.ivory, "gemini_cloud_foot"));
    for (const side of [-1, 1]) {
      f.add(turnedPost(side * 0.296, 0.498, 0.315, m.ivory, m.contrast, "gemini_foot_post"));
    }
  } else if (kind === "gpt") {
    // Classic vintage cream 4-poster turned-spindle bed (IMG_0821 & IMG_0818)
    // Rear head posts 0.68m (well under 0.85m eave); front foot posts 0.88m (well under 1.85m roof)
    const zH = -0.490;
    const zF = 0.498;
    for (const side of [-1, 1]) {
      h.add(turnedPost(side * 0.296, zH, hi + 0.065, m.ivory, m.ivory, "gpt_vintage_head_post"));
      f.add(turnedPost(side * 0.296, zF, 0.865, m.ivory, m.ivory, "gpt_vintage_foot_post"));
    }
    // Headboard bottom rail + gentle curved crest rail + 7 turned vertical spindles
    h.add(rail(0.58, 0.042, 0.036, 0, 0.215, zH, m.ivory, "gpt_head_bottom_rail"));
    h.add(line([[-0.292, hi - 0.055], [-0.15, hi - 0.006], [0, hi + 0.012], [0.15, hi - 0.006], [0.292, hi - 0.055]], zH, m.ivory, 0.016, "gpt_head_crest"));
    for (let i = -3; i <= 3; i++) {
      const sx = i * 0.074;
      const topY = hi + 0.005 - (i * i) * 0.0058;
      const spH = topY - 0.22;
      const sp = new T.Mesh(new T.CylinderGeometry(0.009, 0.011, spH, 7), m.ivory);
      sp.position.set(sx, 0.22 + spH * 0.5, zH);
      sp.receiveShadow = true;
      h.add(sp);
      h.add(header(sx, 0.22 + spH * 0.52, zH, m.ivory, 0.013));
    }
    // Footboard bottom rail + curved spindle rail + 7 turned vertical spindles
    f.add(rail(0.58, 0.036, 0.034, 0, 0.190, zF, m.ivory, "gpt_foot_bottom_rail"));
    f.add(line([[-0.292, 0.360], [-0.14, 0.382], [0, 0.390], [0.14, 0.382], [0.292, 0.360]], zF, m.ivory, 0.014, "gpt_foot_crest"));
    for (let i = -3; i <= 3; i++) {
      const sx = i * 0.074;
      const topY = 0.386 - (i * i) * 0.0028;
      const spH = topY - 0.195;
      const sp = new T.Mesh(new T.CylinderGeometry(0.0085, 0.010, spH, 7), m.ivory);
      sp.position.set(sx, 0.195 + spH * 0.5, zF);
      sp.receiveShadow = true;
      f.add(sp);
    }
  } else {
    // Grok: Romantic quilted wisteria-lavender ruffled princess headboard (IMG_0817 & IMG_0822)
    const crown = frameShape(0.165, (s) => {
      s.lineTo(0.296, hi - 0.115);
      s.bezierCurveTo(0.25, hi - 0.035, 0.15, hi - 0.045, 0.095, hi - 0.015);
      s.bezierCurveTo(0.055, hi + 0.018, -0.055, hi + 0.018, -0.095, hi - 0.015);
      s.bezierCurveTo(-0.15, hi - 0.045, -0.25, hi - 0.035, -0.296, hi - 0.115);
    });
    h.add(plate(crown, -0.514, 0.048, m.ivory, "grok_princess_head_frame"));
    const cushionShape = frameShape(0.24, (s) => {
      s.lineTo(0.27, hi - 0.145);
      s.bezierCurveTo(0.21, hi - 0.065, 0.09, hi - 0.030, 0, hi - 0.025);
      s.bezierCurveTo(-0.09, hi - 0.030, -0.21, hi - 0.065, -0.27, hi - 0.145);
    });
    const cushion = plate(cushionShape, -0.464, 0.026, m.panel, "grok_lilac_quilted_head");
    cushion.scale.x = 0.87;
    h.add(cushion);
    // Pearl-silver crown medallion & corner posts
    h.add(header(0, hi + 0.012, -0.486, m.contrast, 0.016));
    for (const side of [-1, 1]) {
      h.add(turnedPost(side * 0.296, -0.492, hi - 0.045, m.ivory, m.contrast, "grok_head_post"));
      f.add(turnedPost(side * 0.296, 0.498, 0.335, m.ivory, m.contrast, "grok_foot_post"));
    }
    const footShape = scallopedWaveShape(0.155, 0.270, 0.026);
    f.add(plate(footShape, 0.480, 0.040, m.ivory, "grok_scalloped_foot"));
  }

  g.add(h, f);
}

/**
 * Adds dreamy princess-bedroom details inspired directly by the 6 reference photos:
 *  - Pleated ruffled French bedskirt wrapping the bed base (IMG_0817, IMG_0820, IMG_0822)
 *  - Sheer draped canopy + glowing warm fairy lights for Chii, Gemini, and Grok (IMG_0817, IMG_0820)
 *    strictly positioned under the 3F attic gable clearance (crown peak y = 1.15m at local z = +0.08m!)
 *  - Signature plushies & shaped accent pillows:
 *      * chii:   Blush-pink scalloped Shell Pillow (IMG_0819)
 *      * gemini: Seated cream Plush Teddy Bear (IMG_0820)
 *      * gpt:    Fluffy White Daisy Flower Pillow (IMG_0818)
 *      * grok:   Seated cream & lilac-ribbon Plush Teddy Bear + romantic ruffled bolster (IMG_0817 & IMG_0822)
 */
export function addDreamyBedDetails(
  g: T.Group,
  kind: MemberFinish,
  mats: {
    linen: T.Material;
    ivory: T.Material;
    accent: T.Material;
    brass: T.Material;
    register: (m: T.Material) => void;
  },
) {
  const markNoPick = (o: T.Object3D) => {
    o.userData.skipVillaPicking = true;
    o.traverse((c) => {
      c.userData.skipVillaPicking = true;
      if (c instanceof T.Mesh) c.castShadow = false;
    });
  };

  // 1. Pleated ruffled French bedskirt around both sides & footboard (y = 0.045..0.195)
  const skirtColors: Record<MemberFinish, number> = {
    chii: 0xffeef4,   // soft blush-ivory ruffle
    gemini: 0xf4f9fc, // crisp snow-sky ruffle
    gpt: 0xfff8ec,    // warm cottage cream ruffle
    grok: 0xf6f0fb,   // pale lilac-ivory ruffle
  };
  const skirtMat = new T.MeshStandardMaterial({ color: skirtColors[kind], roughness: 0.92 });
  mats.register(skirtMat);
  const skirtGroup = new T.Group();
  skirtGroup.name = "bed_ruffled_skirt_" + kind;
  const pleatGeo = new T.CylinderGeometry(0.026, 0.036, 0.145, 7);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const pz = -0.41 + i * (0.82 / 11);
      const pleat = new T.Mesh(pleatGeo, skirtMat);
      pleat.scale.set(0.62, 1, 1.08);
      pleat.position.set(side * 0.314, 0.122, pz);
      pleat.receiveShadow = true;
      skirtGroup.add(pleat);
    }
  }
  for (let i = 0; i < 8; i++) {
    const px = -0.265 + i * (0.53 / 7);
    const pleat = new T.Mesh(pleatGeo, skirtMat);
    pleat.scale.set(1.08, 1, 0.62);
    pleat.position.set(px, 0.122, 0.504);
    pleat.receiveShadow = true;
    skirtGroup.add(pleat);
  }
  markNoPick(skirtGroup);
  g.add(skirtGroup);

  // 2. Signature shaped accent pillow or plush teddy bear (from the reference photos!)
  const accentGroup = new T.Group();
  accentGroup.name = "bed_signature_plush_" + kind;

  if (kind === "chii") {
    // Plush blush-pink Scalloped Shell Pillow propped against the back pillows (IMG_0819)
    const shell = new T.Group();
    shell.position.set(0.115, 0.455, -0.305);
    shell.rotation.x = -0.22;
    shell.rotation.y = -0.20;
    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.27;
      const rib = new T.Mesh(new T.SphereGeometry(0.044, 8, 6), mats.accent);
      rib.scale.set(0.46, 1.38 - Math.abs(i) * 0.14, 0.56);
      rib.position.set(Math.sin(ang) * 0.048, Math.cos(ang) * 0.032, 0);
      rib.rotation.z = -ang;
      shell.add(rib);
    }
    const base = new T.Mesh(new T.SphereGeometry(0.032, 8, 6), mats.accent);
    base.scale.set(1.25, 0.65, 0.72);
    base.position.set(0, -0.022, 0);
    shell.add(base);
    accentGroup.add(shell);
  } else if (kind === "gpt") {
    // Fluffy White Daisy Flower Pillow with sunny butter-yellow center (IMG_0818)
    const daisy = new T.Group();
    daisy.position.set(-0.105, 0.452, -0.295);
    daisy.rotation.x = -0.26;
    daisy.rotation.y = 0.22;
    const centerMat = new T.MeshStandardMaterial({ color: 0xfcd26e, roughness: 0.88 });
    mats.register(centerMat);
    const core = new T.Mesh(new T.SphereGeometry(0.036, 10, 7), centerMat);
    core.scale.set(1, 1, 0.52);
    daisy.add(core);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const petal = new T.Mesh(new T.SphereGeometry(0.034, 8, 6), mats.linen);
      petal.scale.set(0.72, 1.08, 0.48);
      petal.position.set(Math.cos(a) * 0.056, Math.sin(a) * 0.056, -0.004);
      petal.rotation.z = a - Math.PI / 2;
      daisy.add(petal);
    }
    accentGroup.add(daisy);
  } else {
    // Cute seated Cream Plush Teddy Bear with pastel ribbon bow (IMG_0817 & IMG_0820)
    const bear = new T.Group();
    const isGemini = kind === "gemini";
    bear.position.set(isGemini ? 0.145 : -0.140, 0.365, -0.265);
    bear.rotation.y = isGemini ? -0.35 : 0.35;
    const furMat = new T.MeshStandardMaterial({ color: isGemini ? 0xf5e5d0 : 0xf4e8de, roughness: 0.96 });
    const snoutMat = new T.MeshStandardMaterial({ color: 0xfff8ef, roughness: 0.92 });
    const noseMat = new T.MeshStandardMaterial({ color: 0x6b4c42, roughness: 0.65 });
    mats.register(furMat);
    mats.register(snoutMat);
    mats.register(noseMat);
    const torso = new T.Mesh(new T.SphereGeometry(0.048, 9, 7), furMat);
    torso.scale.set(0.96, 1.12, 0.88);
    torso.position.set(0, 0.052, 0);
    const head = new T.Mesh(new T.SphereGeometry(0.044, 10, 8), furMat);
    head.position.set(0, 0.122, 0.006);
    const snout = new T.Mesh(new T.SphereGeometry(0.017, 7, 5), snoutMat);
    snout.scale.set(1.15, 0.85, 0.85);
    snout.position.set(0, 0.114, 0.044);
    const nose = new T.Mesh(new T.SphereGeometry(0.006, 6, 5), noseMat);
    nose.position.set(0, 0.119, 0.056);
    bear.add(torso, head, snout, nose);
    for (const s of [-1, 1]) {
      const ear = new T.Mesh(new T.SphereGeometry(0.016, 7, 5), furMat);
      ear.position.set(s * 0.034, 0.156, 0.002);
      const arm = new T.Mesh(new T.SphereGeometry(0.017, 7, 5), furMat);
      arm.scale.set(0.85, 1.45, 0.85);
      arm.position.set(s * 0.044, 0.068, 0.018);
      arm.rotation.z = s * 0.45;
      const leg = new T.Mesh(new T.SphereGeometry(0.019, 7, 5), furMat);
      leg.scale.set(0.90, 0.82, 1.38);
      leg.position.set(s * 0.028, 0.018, 0.044);
      const eye = new T.Mesh(new T.SphereGeometry(0.0045, 5, 4), noseMat);
      eye.position.set(s * 0.016, 0.128, 0.040);
      bear.add(ear, arm, leg, eye);
    }
    const bow = new T.Mesh(new T.TorusGeometry(0.022, 0.006, 5, 10), mats.accent);
    bow.rotation.x = Math.PI / 2;
    bow.position.set(0, 0.088, 0.008);
    bear.add(bow);
    accentGroup.add(bear);
  }

  markNoPick(accentGroup);
  g.add(accentGroup);
}

const swatch = 256, gap = 8;
const quiltPalettes: Record<MemberFinish, readonly [string, string, string, string]> = {
  chii: ["#fff0f4", "#e38ba8", "#ffffff", "#88c2a6"],   // Blush-ivory ditsy rose floral (IMG_0819)
  gemini: ["#edf7fc", "#7eb8d6", "#ffffff", "#a8d8f0"], // Airy powder-sky lace embroidery (IMG_0820)
  gpt: ["#fff7e6", "#e4b274", "#ffffff", "#a6c9a2"],    // Warm butter-cream cottage daisy print (IMG_0818)
  grok: ["#f5eefc", "#a888ce", "#ffffff", "#d5b8ec"],   // Soft starry lilac-ivory brocade (IMG_0817)
};

export function makeBedAtlas() {
  const c = typeof document === "undefined" ? undefined : document.createElement("canvas");
  if (c) {
    c.width = c.height = swatch * 2;
    const g = c.getContext("2d")!;
    for (const kind of Object.keys(index) as MemberFinish[]) {
      const i = index[kind], [bg, dark, light, accent] = quiltPalettes[kind];
      g.save();
      g.translate((i % 2) * swatch, Math.floor(i / 2) * swatch);
      g.fillStyle = bg;
      g.fillRect(0, 0, swatch, swatch);
      // Fine quilted stitching lines
      for (let y = 12; y < 246; y += 6) {
        g.fillStyle = y % 12 === 0 ? "rgba(255,255,255,0.45)" : "rgba(180,150,165,0.06)";
        g.fillRect(10, y, 236, 1.2);
      }
      // Crisp lace-like double border
      g.strokeStyle = light;
      g.lineWidth = 2.0;
      g.strokeRect(12, 12, 232, 232);
      g.strokeStyle = dark;
      g.lineWidth = 1.2;
      g.strokeRect(18, 18, 220, 220);

      if (kind === "chii") {
        // Ditsy rosebuds & sage leaves across blush-ivory cotton (IMG_0819)
        for (let y = 40; y < 210; y += 34) {
          for (let x = 34; x < 224; x += 34) {
            const xx = x + ((y / 34) % 2) * 14;
            g.fillStyle = accent;
            g.beginPath();
            if (typeof g.ellipse === "function") g.ellipse(xx + 7, y + 3, 5, 2.5, 0.4, 0, Math.PI * 2); else g.arc(xx + 7, y + 3, 4, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = dark;
            g.beginPath();
            g.arc(xx, y, 4.8, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = light;
            g.beginPath();
            g.arc(xx - 1.4, y - 1.4, 2.2, 0, Math.PI * 2);
            g.fill();
          }
        }
        // Scalloped lace hem band
        g.fillStyle = dark;
        g.beginPath();
        g.moveTo(12, 232);
        g.lineTo(12, 212);
        for (let x = 12; x <= 222; x += 24) g.bezierCurveTo(x + 6, 200, x + 18, 200, x + 24, 212);
        g.lineTo(244, 232);
        g.closePath();
        g.fill();
      } else if (kind === "gemini") {
        // Delicate sky-blue ribbon stripes & pearl dots (IMG_0820)
        for (let y = 38; y < 216; y += 26) {
          g.strokeStyle = accent;
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(24, y);
          g.bezierCurveTo(82, y - 4, 172, y + 4, 232, y);
          g.stroke();
        }
        for (let x = 32; x < 228; x += 22) {
          g.fillStyle = light;
          g.beginPath();
          g.arc(x, 220, 3.0, 0, Math.PI * 2);
          g.fill();
        }
      } else if (kind === "gpt") {
        // Cottage butter-cream mini white daisies & sage sprigs (IMG_0818)
        for (let y = 42; y < 214; y += 38) {
          for (let x = 38; x < 222; x += 38) {
            const xx = x + ((y / 38) % 2) * 14;
            g.fillStyle = light;
            for (let p = 0; p < 6; p++) {
              const a = (p / 6) * Math.PI * 2;
              g.beginPath();
              g.arc(xx + Math.cos(a) * 5.2, y + Math.sin(a) * 5.2, 3.0, 0, Math.PI * 2);
              g.fill();
            }
            g.fillStyle = dark;
            g.beginPath();
            g.arc(xx, y, 2.8, 0, Math.PI * 2);
            g.fill();
          }
        }
      } else {
        // Romantic starry lilac-ivory diamond quilting & lace scallop hem (IMG_0817 & IMG_0822)
        g.strokeStyle = accent;
        g.lineWidth = 1.4;
        for (let y = 40; y < 210; y += 38) {
          for (let x = 36; x < 224; x += 36) {
            g.beginPath();
            g.moveTo(x, y - 10);
            g.lineTo(x + 8, y);
            g.lineTo(x, y + 10);
            g.lineTo(x - 8, y);
            g.closePath();
            g.stroke();
            g.fillStyle = light;
            g.beginPath();
            g.arc(x, y, 2.4, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.fillStyle = dark;
        g.beginPath();
        g.moveTo(12, 234);
        g.lineTo(12, 216);
        for (let x = 12; x <= 220; x += 24) g.bezierCurveTo(x + 6, 206, x + 18, 206, x + 24, 216);
        g.lineTo(244, 234);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function quiltUV(geometry: T.BufferGeometry, kind: MemberFinish, width: number, length: number) {
  const p = geometry.getAttribute("position"), uv = geometry.getAttribute("uv");
  const i = index[kind], x = (i % 2) * swatch + gap, y = (1 - Math.floor(i / 2)) * swatch + gap, span = swatch - 2 * gap;
  for (let j = 0; j < p.count; j++) {
    uv.setXY(j, (x + (0.5 + p.getX(j) / width) * span) / (2 * swatch), (y + (0.5 + p.getY(j) / length) * span) / (2 * swatch));
  }
}

/** Legacy helper kept exported for API compatibility; new 3F beds use bespoke per-resident addBedEnds + addDreamyBedDetails. */
export function addAtticPrincessEnds(g: T.Group, hi: number, ivory: T.Material, pad: T.Material, trim: T.Material) {
  addBedEnds(g, "chii", hi, { frame: ivory, panel: pad, trim, contrast: trim, ivory });
}
