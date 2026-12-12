import { memo, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META, relTime, statusDotColor, type Status } from "./team";
import { displaySeats } from "./teamSeats";
import { TEAM_POLL_MS } from "./houseConfig";

/**
 * 底部成员栏（状态灯隔离层）。
 *
 * 状态一变只刷新这里：它自己管轻量查询 ["memberStatus"]
 * （4 人状态＋最新动态一句），不经过顶层 App（App 本体
 * 不订阅任何状态查询，派活卡／抽屉打开才挂载订阅）。
 * 状态推送只让这个组件重渲染，3D 场景（Scene3D 经
 * React.memo 隔离）不受影响；底部栏自己一个合成层，
 * 重绘不牵连画布层（防整屏闪，见 App.tsx 文件头）。
 * 上滑打开详情抽屉的手势也收在这里。
 */
export const TeamBar = memo(function TeamBar({
  cardMemberId,
  onOpenCard,
  onOpenDrawer,
}: {
  cardMemberId: string | null;
  onOpenCard: (id: string) => void;
  onOpenDrawer: () => void;
}) {
  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    // 推送兜底轮询：推送到了即时失效重取，推送不到时
    // 30 秒内兜底。后台也跑，壳内 webview 的可见性
    // 不一定如实反映前台。
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: true,
    // 推送失效＋30 秒轮询已覆盖更新；窗口聚焦/重连再刷
    // 一次只会多一次无谓重绘（壳内 webview 聚焦事件频繁）。
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const members = useMemo(()=>displaySeats(memberStatus.data?.members ?? []),[memberStatus.data?.members]);
  const latest = memberStatus.data?.latestActivity ?? null;
  const counts = (s: Status) => members.filter((m) => m.status === s).length;

  const swipeStartRef = useRef<number | null>(null);

  return (
    <>
      {memberStatus.isPending && (
        <p className="pointer-events-none absolute inset-x-0 top-[calc(56px+env(safe-area-inset-top))] z-20 text-center text-sm text-[#9a8474]">
          大家正在入住…
        </p>
      )}
      {memberStatus.isError && (
        <div className="absolute inset-x-0 top-[calc(56px+env(safe-area-inset-top))] z-20 text-center">
          <p className="text-sm text-[#9a8474]">成员状态没读到，房子先看着</p>
          <button
            type="button"
            onClick={() => memberStatus.refetch()}
            className="mt-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white"
          >
            重新读一次
          </button>
        </div>
      )}

      {/* 底部成员栏 + 状态胶囊 + 最新动态 */}
      {members.length > 0 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center px-3 pb-[calc(84px+env(safe-area-inset-bottom))] pt-2 [transform:translateZ(0)] md:pb-5"
          onPointerDown={(e) => {
            swipeStartRef.current = e.clientY;
          }}
          onPointerUp={(e) => {
            if (swipeStartRef.current !== null && swipeStartRef.current - e.clientY > 36) {
              onOpenDrawer();
            }
            swipeStartRef.current = null;
          }}
        >
          <div className="pointer-events-auto mb-1 flex flex-wrap items-center justify-center gap-1 px-1">
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onOpenCard(m.id)}
                aria-label={`${m.name}，${STATUS_META[m.status].label}${m.task ? `，当前任务：${m.task}` : ""}。点开派活卡`}
                className={`flex items-center gap-1 rounded-full bg-[var(--surface)]/90 py-0.5 pl-1 pr-1.5 shadow-sm ${cardMemberId === m.id ? "ring-2 ring-[var(--accent)]" : ""
                  }`}
                style={{ minHeight: 0 }}
              >
                <MemberHead figure={m.animal} status={m.status} size={16} />
                <span className="text-[11px] font-bold leading-none text-[var(--text)]">
                  {m.name}
                </span>
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: statusDotColor(m.status, m.activity) }}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label={`工作中 ${counts("working")}，休息中 ${counts("idle")}。点开看大家具体在干嘛`}
            className="pointer-events-auto flex items-center justify-center gap-2 px-2 py-0.5"
          >
            {(Object.keys(STATUS_META) as Status[]).map((s) => (
              <span
                key={s}
                className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1 text-[12px] font-semibold shadow-sm"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: STATUS_META[s].color }}
                />
                {STATUS_META[s].label} {counts(s)}
              </span>
            ))}
          </button>
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label={
              latest
                ? `最新动态：${relTime(latest.created_at)}，${latest.member_name} ${latest.text}。点开看全部`
                : "最近动态。点开看全部"
            }
            className="pointer-events-auto mt-1 flex max-w-full items-center gap-1.5 rounded-full bg-[var(--surface)]/80 px-3 py-1 text-[12px] text-[var(--dim)] shadow-sm"
          >
            <span className="min-w-0 truncate">
              {latest
                ? `${relTime(latest.created_at)} · ${latest.member_name} ${latest.text}`
                : "还没有动态"}
            </span>
            <span aria-hidden="true" className="shrink-0 text-[10px]">︿</span>
          </button>
        </div>
      )}
    </>
  );
});
