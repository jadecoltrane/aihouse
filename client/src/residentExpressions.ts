import * as T from "three";

export type ExpressionId =
  | "neutral"
  | "blink"
  | "happy"
  | "focus"
  | "smile"
  | "shy"
  | "sleepy"
  | "excited";

export type ExpressionResidentId = "chii" | "gemini" | "gpt" | "grok";

const EXPRESSION_INDEX: Readonly<Record<ExpressionId, number>> = {
  neutral: 0,
  blink: 1,
  happy: 2,
  focus: 3,
  smile: 4,
  shy: 5,
  sleepy: 6,
  excited: 7,
};

interface FaceSpec {
  /** Whether this model currently renders a 3D facial expression overlay.
   *  Grok keeps a reserved slot (false) until her faced model replaces v13. */
  enabled: boolean;
  /** Local position on the Head bone (Head local -Z faces forward). */
  offset: readonly [number, number, number];
  /** Curved face patch radius & span in meters (H=1.0). */
  radius: number;
  widthRad: number;
  heightRad: number;
  /** Skin tone & palette tuned to each chibi model's painted basecolor. */
  skin: string;
  iris: string;
  irisDark: string;
  brow: string;
  blush: string;
  /** Optional external 4×2 PNG atlas URL (future artist drop-in). */
  atlasUrl?: string;
}

/** Measured from assets/models/*.glb Head-bone skinned rest poses. */
export const FACE_SPECS: Readonly<Record<ExpressionResidentId, FaceSpec>> = {
  chii: {
    enabled: true,
    offset: [-0.002, 0.019, -0.119],
    radius: 0.088,
    widthRad: 1.05,
    heightRad: 0.86,
    skin: "#fbe1cf",
    iris: "#c98548",
    irisDark: "#6a3d1e",
    brow: "#8b5a3c",
    blush: "#f48fa1",
  },
  gemini: {
    enabled: true,
    offset: [0.0, 0.050, -0.151],
    radius: 0.090,
    widthRad: 1.02,
    heightRad: 0.84,
    skin: "#fce4d6",
    iris: "#6d88d8",
    irisDark: "#374682",
    brow: "#5f5278",
    blush: "#f395ab",
  },
  gpt: {
    enabled: true,
    offset: [-0.001, 0.017, -0.071],
    radius: 0.085,
    widthRad: 1.02,
    heightRad: 0.80,
    skin: "#fae2d4",
    iris: "#856cc2",
    irisDark: "#45336f",
    brow: "#6a527e",
    blush: "#ef94aa",
  },
  // Reserved slot for Grok (v13 is the no-face line; flip enabled when faced GLB lands).
  grok: {
    enabled: false,
    offset: [0.010, 0.102, -0.081],
    radius: 0.088,
    widthRad: 1.02,
    heightRad: 0.84,
    skin: "#f8e2d6",
    iris: "#9b74a8",
    irisDark: "#4e335c",
    brow: "#55425c",
    blush: "#e78ea4",
  },
};

const COLS = 4;
const ROWS = 2;
const CELL = 128;

function drawSkinBackdrop(ctx: CanvasRenderingContext2D, ox: number, oy: number, skin: string) {
  const cx = ox + CELL * 0.5;
  const cy = oy + CELL * 0.52;
  ctx.save();
  if (typeof ctx.createRadialGradient === "function") {
    const grad = ctx.createRadialGradient(cx, cy, CELL * 0.24, cx, cy, CELL * 0.48);
    grad.addColorStop(0, skin);
    grad.addColorStop(0.76, skin);
    grad.addColorStop(1, "rgba(251,225,207,0)");
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = skin;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, CELL * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBlush(ctx: CanvasRenderingContext2D, ox: number, oy: number, color: string, alpha: number, hatches = false) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (const s of [-1, 1]) {
    const bx = ox + CELL * (0.5 + s * 0.24);
    const by = oy + CELL * 0.63;
    ctx.beginPath();
    if (typeof ctx.ellipse === "function") {
      ctx.ellipse(bx, by, 13, 7.5, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
    }
    ctx.fill();
    if (hatches) {
      ctx.strokeStyle = "#d95d79";
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(bx + i * 5 - 2, by + 4);
        ctx.lineTo(bx + i * 5 + 2, by - 4);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawOpenEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  spec: FaceSpec,
  style: "normal" | "focus" | "smile" | "shy" | "excited",
) {
  const rx = style === "focus" ? 11.5 : 12.5;
  const ry = style === "focus" ? 11.5 : style === "smile" ? 13 : 14;
  ctx.save();
  // Sclera
  ctx.fillStyle = "#fffdfd";
  ctx.beginPath();
  if (typeof ctx.ellipse === "function") ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
  else ctx.arc(ex, ey, rx, 0, Math.PI * 2);
  ctx.fill();

  // Iris
  ctx.fillStyle = spec.iris;
  ctx.beginPath();
  if (typeof ctx.ellipse === "function") ctx.ellipse(ex, ey + 1, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
  else ctx.arc(ex, ey + 1, rx * 0.78, 0, Math.PI * 2);
  ctx.fill();

  // Upper deep pupil shade
  ctx.fillStyle = spec.irisDark;
  ctx.beginPath();
  ctx.arc(ex, ey - 1, rx * 0.46, 0, Math.PI * 2);
  ctx.fill();

  // Crisp anime highlights
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(ex - 3.5, ey - 4.2, style === "excited" ? 4.2 : 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ex + 3.2, ey + 3.8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Starlight glint for excited expression
  if (style === "excited") {
    ctx.fillStyle = "#fff4a8";
    ctx.beginPath();
    ctx.moveTo(ex, ey - 5);
    ctx.lineTo(ex + 2.2, ey - 1.2);
    ctx.lineTo(ex + 6, ey + 1);
    ctx.lineTo(ex + 2.2, ey + 3.2);
    ctx.lineTo(ex, ey + 7);
    ctx.lineTo(ex - 2.2, ey + 3.2);
    ctx.lineTo(ex - 6, ey + 1);
    ctx.lineTo(ex - 2.2, ey - 1.2);
    ctx.closePath();
    ctx.fill();
  }

  // Upper lash arc
  ctx.strokeStyle = spec.irisDark;
  ctx.lineWidth = 4.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  const topY = style === "focus" ? ey - ry * 0.65 : ey - ry * 0.85;
  ctx.moveTo(ex - rx - 1, ey - 1);
  ctx.quadraticCurveTo(ex, topY - 4, ex + rx + 1, ey - 1);
  ctx.stroke();

  if (style === "smile") {
    // Soft lower lid smile lift
    ctx.fillStyle = spec.skin;
    ctx.beginPath();
    ctx.moveTo(ex - rx - 1, ey + ry + 1);
    ctx.quadraticCurveTo(ex, ey + ry * 0.45, ex + rx + 1, ey + ry + 1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCell(ctx: CanvasRenderingContext2D, id: ExpressionId, col: number, row: number, spec: FaceSpec) {
  const ox = col * CELL;
  const oy = row * CELL;
  const cx = ox + CELL * 0.5;
  const eyeY = oy + CELL * 0.47;
  const eyeSpan = CELL * 0.205;
  const mouthY = oy + CELL * 0.72;

  if (id !== "neutral") {
    drawSkinBackdrop(ctx, ox, oy, spec.skin);
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (id) {
    case "neutral": {
      drawSkinBackdrop(ctx, ox, oy, spec.skin);
      drawBlush(ctx, ox, oy, spec.blush, 0.28);
      drawOpenEye(ctx, cx - eyeSpan, eyeY, spec, "normal");
      drawOpenEye(ctx, cx + eyeSpan, eyeY, spec, "normal");
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 5, mouthY);
      ctx.quadraticCurveTo(cx, mouthY + 3.5, cx + 5, mouthY);
      ctx.stroke();
      break;
    }

    case "blink": {
      drawBlush(ctx, ox, oy, spec.blush, 0.25);
      ctx.strokeStyle = spec.irisDark;
      ctx.lineWidth = 4.2;
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSpan;
        ctx.beginPath();
        ctx.moveTo(ex - 12, eyeY + 2);
        ctx.quadraticCurveTo(ex, eyeY + 9, ex + 12, eyeY + 2);
        ctx.stroke();
      }
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 5, mouthY);
      ctx.quadraticCurveTo(cx, mouthY + 3, cx + 5, mouthY);
      ctx.stroke();
      break;
    }

    case "happy": {
      drawBlush(ctx, ox, oy, spec.blush, 0.52);
      ctx.strokeStyle = spec.irisDark;
      ctx.lineWidth = 4.5;
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSpan;
        ctx.beginPath();
        ctx.moveTo(ex - 12, eyeY + 5);
        ctx.quadraticCurveTo(ex, eyeY - 9, ex + 12, eyeY + 5);
        ctx.stroke();
      }
      // Cheerful open smile
      ctx.fillStyle = "#e77c8d";
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 9, mouthY - 2);
      ctx.quadraticCurveTo(cx, mouthY + 13, cx + 9, mouthY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case "focus": {
      drawBlush(ctx, ox, oy, spec.blush, 0.22);
      drawOpenEye(ctx, cx - eyeSpan, eyeY + 1, spec, "focus");
      drawOpenEye(ctx, cx + eyeSpan, eyeY + 1, spec, "focus");
      // Determined brows angled slightly inward
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 3.2;
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSpan;
        ctx.beginPath();
        ctx.moveTo(ex - s * 10, eyeY - 19);
        ctx.lineTo(ex + s * 10, eyeY - 23);
        ctx.stroke();
      }
      // Small concentrated mouth
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 5, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY - 1, cx + 5, mouthY + 1);
      ctx.stroke();
      break;
    }

    case "smile": {
      drawBlush(ctx, ox, oy, spec.blush, 0.38);
      drawOpenEye(ctx, cx - eyeSpan, eyeY, spec, "smile");
      drawOpenEye(ctx, cx + eyeSpan, eyeY, spec, "smile");
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - 7, mouthY - 1);
      ctx.quadraticCurveTo(cx, mouthY + 6.5, cx + 7, mouthY - 1);
      ctx.stroke();
      break;
    }

    case "shy": {
      drawBlush(ctx, ox, oy, spec.blush, 0.68, true);
      drawOpenEye(ctx, cx - eyeSpan + 1.5, eyeY + 1, spec, "shy");
      drawOpenEye(ctx, cx + eyeSpan + 1.5, eyeY + 1, spec, "shy");
      // Soft upturned worried/bashful brows
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 2.8;
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSpan;
        ctx.beginPath();
        ctx.moveTo(ex - s * 9, eyeY - 22);
        ctx.lineTo(ex + s * 9, eyeY - 18);
        ctx.stroke();
      }
      // Tiny cat/wavy shy mouth
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 6, mouthY + 1);
      ctx.quadraticCurveTo(cx - 3, mouthY + 5, cx, mouthY + 1);
      ctx.quadraticCurveTo(cx + 3, mouthY + 5, cx + 6, mouthY + 1);
      ctx.stroke();
      break;
    }

    case "sleepy": {
      drawBlush(ctx, ox, oy, spec.blush, 0.30);
      ctx.strokeStyle = spec.irisDark;
      ctx.lineWidth = 4.2;
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSpan;
        ctx.beginPath();
        ctx.moveTo(ex - 11, eyeY + 1);
        ctx.quadraticCurveTo(ex, eyeY + 7, ex + 11, eyeY + 1);
        ctx.stroke();
        // Tiny sleep lash curl
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(ex + s * 10, eyeY + 2);
        ctx.lineTo(ex + s * 13, eyeY + 5);
        ctx.stroke();
        ctx.lineWidth = 4.2;
      }
      // Small cozy round mouth
      ctx.fillStyle = "#e28b9b";
      ctx.beginPath();
      ctx.arc(cx, mouthY + 2, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case "excited": {
      drawBlush(ctx, ox, oy, spec.blush, 0.56);
      drawOpenEye(ctx, cx - eyeSpan, eyeY, spec, "excited");
      drawOpenEye(ctx, cx + eyeSpan, eyeY, spec, "excited");
      // Happy wide laugh
      ctx.fillStyle = "#e8788a";
      ctx.strokeStyle = spec.brow;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 10, mouthY - 2);
      ctx.quadraticCurveTo(cx, mouthY + 15, cx + 10, mouthY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function buildAtlasTexture(spec: FaceSpec): T.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const ids: ExpressionId[] = [
    "neutral", "blink", "happy", "focus",
    "smile", "shy", "sleepy", "excited",
  ];
  for (let i = 0; i < ids.length; i++) {
    drawCell(ctx, ids[i]!, i % COLS, Math.floor(i / COLS), spec);
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.repeat.set(1 / COLS, 1 / ROWS);
  tex.offset.set(0, 0.5);
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface ResidentExpressionRig {
  readonly id: ExpressionResidentId;
  readonly enabled: boolean;
  readonly current: ExpressionId;
  setExpression: (expr: ExpressionId) => void;
  tick: (dt: number) => void;
  dispose: () => void;
}

/**
 * Mounts an 8-cell UV-offset expression atlas onto a character's Head bone.
 * - Uses 0 extra draw calls when in `neutral` (shows the original GLB painted face).
 * - Automatically performs natural 0.11s blinks every 3.0–5.2s on open-eyed states.
 * - Reserves a clean slot for Grok (enabled=false until her faced model ships).
 */
export function attachResidentExpression(
  id: ExpressionResidentId,
  model: T.Object3D,
): ResidentExpressionRig {
  const spec = FACE_SPECS[id];
  let current: ExpressionId = "neutral";
  let shown: ExpressionId = "neutral";
  let blinkWait = 2.4 + ((id.charCodeAt(0) * 19) % 23) * 0.1;
  let blinkLeft = 0;

  let mesh: T.Mesh | null = null;
  let texture: T.CanvasTexture | null = null;
  let material: T.MeshBasicMaterial | null = null;
  let geometry: T.BufferGeometry | null = null;

  const head = model.getObjectByName("Head");
  if (spec.enabled && head) {
    texture = buildAtlasTexture(spec);
    if (texture) {
      // Gently curved spherical patch hugged right in front of the chibi face.
      const phiStart = Math.PI * 0.5 - spec.widthRad * 0.5;
      const thetaStart = Math.PI * 0.5 - spec.heightRad * 0.5;
      geometry = new T.SphereGeometry(
        spec.radius,
        8,
        6,
        phiStart,
        spec.widthRad,
        thetaStart,
        spec.heightRad,
      );
      // Shift sphere center back by radius so the patch apex sits at (0, 0, 0).
      geometry.translate(0, 0, -spec.radius);
      material = new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      mesh = new T.Mesh(geometry, material);
      mesh.name = `expression_face_${id}`;
      mesh.position.set(spec.offset[0], spec.offset[1], spec.offset[2]);
      // Head local -Z faces forward; SphereGeometry phi=PI/2 points toward +Z, so flip Y by PI.
      mesh.rotation.y = Math.PI;
      mesh.renderOrder = 3;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.visible = false;
      mesh.userData.skipVillaPicking = true;
      head.add(mesh);
    }
  }

  function applyCell(expr: ExpressionId) {
    shown = expr;
    if (!mesh || !texture) return;
    if (expr === "neutral") {
      mesh.visible = false;
      return;
    }
    const idx = EXPRESSION_INDEX[expr];
    const col = idx % COLS;
    const row = Math.floor(idx / COLS);
    texture.offset.set(col / COLS, 1 - (row + 1) / ROWS);
    mesh.visible = true;
  }

  return {
    id,
    enabled: spec.enabled,
    get current() {
      return current;
    },
    setExpression(expr: ExpressionId) {
      if (current === expr) return;
      current = expr;
      if (blinkLeft <= 0) applyCell(expr);
    },
    tick(dt: number) {
      if (!mesh) return;
      const closedEyes = current === "sleepy" || current === "happy" || current === "blink";
      if (closedEyes) {
        blinkLeft = 0;
        if (shown !== current) applyCell(current);
        return;
      }
      if (blinkLeft > 0) {
        blinkLeft -= dt;
        if (blinkLeft <= 0) {
          applyCell(current);
        }
        return;
      }
      blinkWait -= dt;
      if (blinkWait <= 0) {
        blinkLeft = 0.11;
        blinkWait = 3.1 + Math.random() * 2.2;
        applyCell("blink");
      }
    },
    dispose() {
      if (mesh) mesh.removeFromParent();
      geometry?.dispose();
      material?.dispose();
      texture?.dispose();
      mesh = null;
      geometry = null;
      material = null;
      texture = null;
    },
  };
}
