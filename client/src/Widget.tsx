import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META, statusDotColor, type Status } from "./team";
import { displaySeats } from "./teamSeats";
import { widgetSize } from "./spaceTarget";

export function Widget() {
  const team = useQuery({ queryKey: ["memberStatus"], queryFn: () => api.getMemberStatus({}) });
  // 显示层与空间成员条一致：GPT 的内部状态源合并成一席（任一干活即工作中），
  // 人数统计按 4 席算；后端工作路由不动。
  const seats = displaySeats(team.data?.members ?? []);
  const big = widgetSize === "large" || widgetSize === "medium";
  const counts = (s: Status) => seats.filter((m) => m.status === s).length;

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-2 p-3 text-[var(--text)]">
      {seats.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">小团队入座中…</p>
      ) : (
        <>
          <div className="flex items-end justify-center gap-1">
            {seats.map((m) => (
              <div key={m.id} className="flex flex-col items-center">
                <MemberHead figure={m.animal} status={m.status} size={big ? 56 : 34} />
                <span
                  className="-mt-1 h-2 w-2 rounded-full"
                  style={{ background: statusDotColor(m.status, m.activity) }}
                  aria-label={`${m.name} ${STATUS_META[m.status].label}`}
                />
                {big && <span className="mt-0.5 text-[11px] font-semibold">{m.name}</span>}
              </div>
            ))}
          </div>
          <p className="text-center text-xs font-semibold text-[var(--dim)]">
            工作中 {counts("working")} · 休息中 {counts("idle")}
          </p>
        </>
      )}
    </div>
  );
}
