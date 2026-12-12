import { memo } from "react";
import type { ApiResponse } from "./api";
import type { api } from "./api";
import chiiAvatar from "./assets/chii-white-dress.jpg";
import geminiAvatar from "./assets/gemini-stand.png";
import grokAvatar from "./assets/grok-stand.png";
import codexAvatar from "./assets/codex-stand.png";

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

/** Preserve the crop used by the team bar, member panels, and Widget. */
const AVATARS: Record<
  Figure,
  { image: string; tile: string; scale: number; shiftX: string; shiftY: string }
> = {
  chick: { image: chiiAvatar, tile: "#fdeedd", scale: 1.2, shiftX: "-50%", shiftY: "-8%" },
  gemini: { image: geminiAvatar, tile: "#ece7fb", scale: 1.52, shiftX: "-49%", shiftY: "-10.7%" },
  grok: { image: grokAvatar, tile: "#f3e9dc", scale: 1.56, shiftX: "-49%", shiftY: "-13%" },
  codex: { image: codexAvatar, tile: "#dfe4f3", scale: 2.1, shiftX: "-43%", shiftY: "-11%" },
};

/** Round clay-face avatar, for the widget. Memoized: status
 *  refreshes re-render the member bar, and the avatar <img>
 *  must not be touched (no re-decode/repaint) when only the
 *  status dot changed. */
export const MemberHead = memo(function MemberHead({ figure, size = 44 }: { figure: Figure; status: Status; size?: number }) {
  const avatar = AVATARS[figure];
  return (
    <span
      className="relative block shrink-0 overflow-hidden rounded-full"
      style={{ width: size, height: size, background: avatar.tile }}
      aria-hidden="true"
    >
      <img
        src={avatar.image}
        alt=""
        draggable={false}
        className="absolute left-1/2 top-0 h-auto max-w-none object-contain"
        style={{
          width: size * avatar.scale,
          maxWidth: "none",
          transform: `translate(${avatar.shiftX}, ${avatar.shiftY})`,
        }}
      />
    </span>
  );
},(a,b)=>a.figure===b.figure&&a.size===b.size);
