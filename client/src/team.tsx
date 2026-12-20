import { memo } from "react";
import type { ApiResponse } from "./api";
import type { api } from "./api";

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

/** Member avatars: Jade picked four character portraits (2026-12-16)
 *  and cute chibi versions were generated for the four seats, in the
 *  order she sent them: 叽 / Gemini / Grok / GPT. Memoized: status
 *  refreshes re-render the member bar, and the disc must not be
 *  repainted when only the status dot changed. */
import chiiAvatar from "./assets/avatars/chii.webp";
import geminiAvatar from "./assets/avatars/gemini.webp";
import grokAvatar from "./assets/avatars/grok.webp";
import gptAvatar from "./assets/avatars/gpt.webp";
const AVATARS: Record<Figure, { label: string; tile: string; img: string }> = {
  chick: { label: "叽", tile: "#fdeedd", img: chiiAvatar },
  gemini: { label: "Ge", tile: "#ece7fb", img: geminiAvatar },
  grok: { label: "Gr", tile: "#f3e9dc", img: grokAvatar },
  codex: { label: "GPT", tile: "#dfe4f3", img: gptAvatar },
};

/** Group-chat avatar: the four residents as a 2x2 collage in the same
 *  round disc as a member head (Jade 2026-12-20: 群聊做成头像). */
export const GroupHead = memo(function GroupHead({ size = 44 }: { size?: number }) {
  return (
    <span
      className="relative grid shrink-0 grid-cols-2 overflow-hidden rounded-full"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {(Object.keys(AVATARS) as Figure[]).map(figure => (
        <img key={figure} src={AVATARS[figure].img} alt="" className="h-full w-full object-cover" draggable={false} />
      ))}
    </span>
  );
});

export const MemberHead = memo(function MemberHead({ figure, size = 44 }: { figure: Figure; status: Status; size?: number }) {
  const avatar = AVATARS[figure];
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-[var(--dim)]"
      style={{ width: size, height: size, background: avatar.tile, fontSize: size * (avatar.label.length > 2 ? 0.3 : 0.38) }}
      aria-hidden="true"
    >
      <img src={avatar.img} alt="" className="h-full w-full object-cover" draggable={false} />
    </span>
  );
},(a,b)=>a.figure===b.figure&&a.size===b.size);
