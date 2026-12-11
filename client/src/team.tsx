import type { ApiResponse } from "./api";
import type { api } from "./api";
import chiiImg from "./assets/chii.png";
import chiiStandImg from "./assets/chii-stand.png";
import chiiSlackImg from "./assets/chii-slack.png";
import chiiWhiteDressImg from "./assets/chii-white-dress.jpg";
import geminiImg from "./assets/gemini.png";
import geminiStandImg from "./assets/gemini-stand.png";
import geminiSlackImg from "./assets/gemini-slack.png";
import grokImg from "./assets/grok.png";
import grokStandImg from "./assets/grok-stand.png";
import grokSlackImg from "./assets/grok-slack.png";
import codexImg from "./assets/codex.png";
import codexStandImg from "./assets/codex-stand.png";
import codexSlackImg from "./assets/codex-slack.png";

export type Member = ApiResponse<typeof api, "getTeam">["members"][number];
export type Status = Member["status"];
export type Activity = Member["activity"];
export type Figure = Member["animal"];

export const STATUS_META: Record<
  Status,
  { label: string; color: string; hint: string }
> = {
  working: { label: "工作中", color: "var(--working)", hint: "正在干活" },
  idle: { label: "休息中", color: "var(--idle)", hint: "摸鱼中" },
};

/** 状态灯颜色（蓝绿区分）：工作中自己跑亮绿灯，只有派出去的子线程
 *  在跑亮蓝灯；休息中亮灰灯。两个都有时 activity 一定是 self（绿优先），
 *  判定在桥侧做，前端只按字段取色。 */
export function statusDotColor(
  status: Status,
  activity?: Activity | null,
): string {
  if (status !== "working") return "var(--idle)";
  return activity === "delegated" ? "var(--delegated)" : "var(--working)";
}

/** 相对时间（动态／完成记录用）：刚刚／N 分钟前／N 小时前／M月D日。 */
export function relTime(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins} 分钟前`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} 小时前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/**
 * The team as soft 3D clay figures (generated from the user's reference
 * images, owned under ./assets). 叽 is Chii from Chobits as in the
 * user's avatar. Gemini blue-purple hair, cat ears, heterochromatic
 * pink/amber-gold eyes. Grok blonde twin-tails, black bows, crescent
 * crown, blue eyes, black gothic dress, no axe. Codex white long hair,
 * dragon horns, lavender wings, scaled tail, white frog-button dress,
 * droopy half-lidded purple eyes, blank sanwu, never smiles.
 * Only three poses remain in the simplified anchor villa: desk
 * (working), slack (resting), stand (visiting / greeting). Motion is
 * plain CSS — breathing, jelly hops, fade in/out — no skeletal parts.
 */
export type Pose = "desk" | "stand" | "slack";

/**
 * headScale/headShift/headShiftX crop the stand pose into the round
 * widget avatar. MemberHead sets maxWidth:"none" inline: the preflight
 * img{max-width:100%} otherwise caps the img at the circle's width on
 * the user's phone and Codex stays a whole tiny doll in the circle.
 */
const CLAY: Record<
  Figure,
  {
    poses: Record<Pose, string>;
    /** 面板/小部件圆形头像专用图（预裁方形）；没有就裁 stand 姿势。
     *  叽用现在空间里的白裙子 Q 版形象，不再用圣诞红裙贴片。 */
    avatar?: string;
    /** avatar 图在圆里的放大倍数与上移量（translate 的 Y 百分比）。
     *  叽的头像图是整头带肩的方形图，原样塞进圆里脸比另外三人
     *  （stand 图裁头、头发贴满圆边）显小一圈，所以放大裁紧，
     *  让四张脸在圆里差不多大。 */
    avatarScale?: number;
    avatarShift?: string;
    tile: string;
    headScale: number;
    headShift: string;
    headShiftX: string;
  }
> = {
  chick: {
    poses: { desk: chiiImg, stand: chiiStandImg, slack: chiiSlackImg },
    // 主人 2026-12-09 反馈：再稍微缩小一点、往上移一点
    // （1.27/-6% → 1.20/-8%），脸心回到圆心附近。
    avatar: chiiWhiteDressImg, avatarScale: 1.2, avatarShift: "-8%",
    tile: "#fdeedd", headScale: 1.52, headShift: "-9%", headShiftX: "-50%",
  },
  gemini: {
    poses: { desk: geminiImg, stand: geminiStandImg, slack: geminiSlackImg },
    // P5：原裁切 1.65 让她的脸在圆里比另外三人显大一圈，
    // 收到 1.52 并把上移量从 -13% 放到 -10.7%，脸宽与
    // 另外三人一致、脸心位置不动；圆圈尺寸四人本来就统一。
    tile: "#ece7fb", headScale: 1.52, headShift: "-10.7%", headShiftX: "-49%",
  },
  grok: {
    poses: { desk: grokImg, stand: grokStandImg, slack: grokSlackImg },
    tile: "#f3e9dc", headScale: 1.56, headShift: "-13%", headShiftX: "-49%",
  },
  codex: {
    poses: { desk: codexImg, stand: codexStandImg, slack: codexSlackImg },
    tile: "#dfe4f3", headScale: 2.1, headShift: "-11%", headShiftX: "-43%",
  },
};

/** Pose sticker sources. 3D 场景里小叽/Gemini/GPT 用绑骨
 *  GLB、Grok 暂用胶囊占位；desk/slack 贴片先留着
 *  （文件与引用都在），等 v2 新模型方案定了再决定是否恢复
 *  2D 立牌兜底。stand 同时是面板/小部件头像裁切源。 */
export const FIGURE_SRC: Record<Figure, Record<Pose, string>> = {
  chick: CLAY.chick.poses,
  gemini: CLAY.gemini.poses,
  grok: CLAY.grok.poses,
  codex: CLAY.codex.poses,
};

/** Round clay-face avatar, for the widget. */
export function MemberHead({ figure, size = 44 }: { figure: Figure; status: Status; size?: number }) {
  const clay = CLAY[figure];
  return (
    <span
      className="relative block shrink-0 overflow-hidden rounded-full"
      style={{ width: size, height: size, background: clay.tile }}
      aria-hidden="true"
    >
      <img
        src={clay.avatar ?? clay.poses.stand}
        alt=""
        draggable={false}
        className="absolute left-1/2 top-0 h-auto max-w-none object-contain"
        style={{
          width: clay.avatar
            ? size * (clay.avatarScale ?? 1)
            : size * clay.headScale,
          maxWidth: "none",
          transform: clay.avatar
            ? `translate(-50%, ${clay.avatarShift ?? "0"})`
            : `translate(${clay.headShiftX}, ${clay.headShift})`,
        }}
      />
    </span>
  );
}
