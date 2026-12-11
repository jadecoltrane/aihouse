import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META, statusDotColor, type Status } from "./team";
import { widgetSize } from "./spaceTarget";

export function Widget() {
  const team = useQuery({ queryKey: ["team"], queryFn: () => api.getTeam({}) });
  const members = team.data?.members ?? [];
  const big = widgetSize === "large" || widgetSize === "medium";
  const counts = (s: Status) => members.filter((m) => m.status === s).length;

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-2 p-3 text-[var(--text)]">
      {members.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">小团队入座中…</p>
      ) : (
        <>
          <div className="flex items-end justify-center gap-1">
            {members.map((m) => (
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
