import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { subscribeSpaceViewer } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api } from "./api";
import type { Actions } from "../../server/src/actions";
import { MemberHead, STATUS_META, statusDotColor, type Status } from "./team";
import { Scene3D } from "./scene";
import {
  FLOOR_VIEW_LABELS,
  FLOOR_VIEW_ORDER,
  PHASE_LOOK,
  ROOM_ORDER,
  TEAM_POLL_MS,
  dayPhaseFor,
  type DayPhase,
  type FloorView,
  type RoomName,
} from "./houseConfig";

/**
 * 粉色别墅娃娃屋（阶段二空房）：默认日常背面剖面态，
 * 单指 360° 旋转，9 视角按钮平滑推近＋墙体升降联动，
 * 顶部时间切换（自动/白天/傍晚/夜晚）。家具第三步、
 * 人物第三步再放；
 * 底部成员栏、状态胶囊、最新动态和详情抽屉保留，点成员
 * 打开派活卡（走现有 setMemberStatus），角色互动系统
 * 等人物入住时接回 3D。旧单层大平层、旧二楼开关、旧
 * 寻路网格已全部废弃。
 */

/** 输入框限制直接读服务端 schema（任务最长 120 字）。 */
const FIELDS = actionFields<typeof Actions>();

type MemberId = "chii" | "gemini" | "grok" | "codex";

/** 实时刷新诊断：推送链路状态记在 window 与 <html> 属性
 *  上，可在探针/devtools 里查，不打扰人。 */
type RealtimeDiagnostic = {
  framed: boolean;
  viewerSubscribed: boolean;
  viewerState: "pending" | "available" | "unavailable" | "not-subscribed";
  visibilityState: string;
  subscribedAt: string | null;
  lastViewerEventAt: string | null;
  lastViewerChangeAt: string | null;
  pollIntervalMs: number;
  lastTeamDataAt: string | null;
};

function updateRealtimeDiagnostic(patch: Partial<RealtimeDiagnostic>) {
  const host = window as unknown as {
    __aiTeamRealtime?: RealtimeDiagnostic;
  };
  const next: RealtimeDiagnostic = {
    framed: window.parent !== window,
    viewerSubscribed: false,
    viewerState: "pending",
    visibilityState: document.visibilityState,
    subscribedAt: null,
    lastViewerEventAt: null,
    lastViewerChangeAt: null,
    pollIntervalMs: TEAM_POLL_MS,
    lastTeamDataAt: null,
    ...host.__aiTeamRealtime,
    ...patch,
  };
  host.__aiTeamRealtime = next;
  document.documentElement.dataset.realtimeFramed = String(next.framed);
  document.documentElement.dataset.realtimeViewer = next.viewerState;
}

function elapsedText(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "刚开始";
  if (mins < 60) return `已进行 ${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `已进行 ${h} 小时 ${m} 分` : `已进行 ${h} 小时`;
}

function relTime(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins} 分钟前`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} 小时前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

const IDLE_CARD_LINES: Record<string, string[]> = {
  chii: ["在新家门口晒太阳~", "等主人派活儿", "看看房子搭得怎么样"],
  gemini: ["在床上酝酿灵感", "哼着歌等新任务", "翻翻最近的想法"],
  grok: ["翻看旧记忆中", "靠着窗边发呆", "等下一批要抓的东西"],
  codex: ["待命，随时可开干", "安静地等指令", "整理工具中"],
};

export function App() {
  const team = useQuery({
    queryKey: ["team"],
    queryFn: () => api.getTeam({}),
    // 推送兜底轮询：推送到了即时失效重取，推送不到时
    // 30 秒内兜底。后台也跑，壳内 webview 的可见性
    // 不一定如实反映前台。
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: true,
  });

  // 平台推送订阅：外部聊天派活改了数据时通知已打开的
  // 页面失效查询。顶层打开且无 viewer 断言时跳过（只会
  // 403），状态靠轮询兜底。
  useEffect(() => {
    const framed = window.parent !== window;
    const hasViewerAssertion = new URLSearchParams(
      window.location.search,
    ).has("viewer_assertion");
    const shouldSubscribe = framed || hasViewerAssertion;
    updateRealtimeDiagnostic({
      framed,
      viewerSubscribed: shouldSubscribe,
      viewerState: shouldSubscribe ? "pending" : "not-subscribed",
      visibilityState: document.visibilityState,
      subscribedAt: shouldSubscribe ? new Date().toISOString() : null,
    });
    if (!shouldSubscribe) return;
    return subscribeSpaceViewer((viewer, event) => {
      const now = new Date().toISOString();
      updateRealtimeDiagnostic({
        viewerState: viewer ? "available" : "unavailable",
        visibilityState: document.visibilityState,
        lastViewerEventAt: now,
        ...(event?.type === "change"
          ? { lastViewerChangeAt: now }
          : {}),
      });
    });
  }, []);

  const teamDataUpdatedAt = team.dataUpdatedAt;
  useEffect(() => {
    if (!teamDataUpdatedAt) return;
    updateRealtimeDiagnostic({
      visibilityState: document.visibilityState,
      lastTeamDataAt: new Date(teamDataUpdatedAt).toISOString(),
    });
  }, [teamDataUpdatedAt]);

  const members = team.data?.members ?? [];
  const activity = team.data?.activity ?? [];
  const milestones = team.data?.milestones ?? [];
  const completedTotal = team.data?.completed_total ?? 0;
  const latest = activity[0];
  const counts = (s: Status) => members.filter((m) => m.status === s).length;

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(t);
  }, []);
  const [dayMode, setDayMode] = useState<"auto" | DayPhase>("auto");
  const dayPhase: DayPhase = dayMode === "auto" ? dayPhaseFor(now) : dayMode;

  const [floorView, setFloorView] = useState<FloorView>("daily");
  const [floorViewSignal, setFloorViewSignal] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  // P1-R3：房间聚焦目标（中文房间名）；null 时 focus 回退全敞开。
  const [focusRoom, setFocusRoom] = useState<RoomName | null>(null);
  const goFloorView = (view: FloorView) => {
    if (view !== "focus") setFocusRoom(null);
    setFloorView(view);
    setFloorViewSignal((n) => n + 1);
  };
  /** 点房间：切 focus 并飞向该房间（分层规则＋井段按房间楼层取）。 */
  const goFocusRoom = (room: RoomName) => {
    setFocusRoom(room);
    setFloorView("focus");
    setFloorViewSignal((n) => n + 1);
  };
  /** 室外开会事件：切 show 的完整外壳（暂无后端开会事件，按钮即入口）。 */
  const goMeeting = () => {
    setFocusRoom(null);
    setFloorView("show");
    setFloorViewSignal((n) => n + 1);
  };

  const [drawerOpen, setDrawerOpen] = useState(false);
  const swipeStartRef = useRef<number | null>(null);
  const drawerScrollRef = useRef<HTMLDivElement>(null);

  // 点成员打开派活卡：状态/当前任务 + 派活输入，发送走
  // 现有 setMemberStatus；工作中可点「完成，休息」。
  const [cardMemberId, setCardMemberId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [sentTask, setSentTask] = useState<string | null>(null);
  const cardMember = members.find((m) => m.id === cardMemberId) ?? null;
  const queryClient = useQueryClient();
  const statusMutation = useMutation({
    mutationFn: (args: { memberId: MemberId; status: Status; task: string; }) =>
      api.setMemberStatus(args),
    onSuccess: async (_data, args) => {
      if (args.status === "working") {
        setSentTask(args.task);
        setDraft("");
      } else {
        setSentTask(null);
      }
      await queryClient.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (error) => {
      setDraftError(error instanceof Error ? error.message : "没发出去，再试一次");
    },
  });
  const openCard = (id: string) => {
    setCardMemberId(id);
    setDraft("");
    setDraftError(null);
    setSentTask(null);
  };
  const sendDispatch = () => {
    if (!cardMember) return;
    const task = draft.trim();
    if (!task) {
      setDraftError("先写一句要她做的事~");
      return;
    }
    setDraftError(null);
    statusMutation.mutate({
      memberId: cardMember.id as MemberId,
      status: "working",
      task,
    });
  };

  // 每人一条休息台词，状态不变就不换。
  const idleCardLine = useMemo(() => {
    const picks: Record<string, string> = {};
    for (const m of members) {
      const pool = IDLE_CARD_LINES[m.id] ?? IDLE_CARD_LINES.chii!;
      picks[m.id] = pool[Math.floor(Math.random() * pool.length)]!;
    }
    return picks;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members.map((m) => `${m.id}:${m.status}:${m.updated_at}`).join("|")]);

  return (
    <div
      className="relative h-[100dvh] touch-none overflow-hidden overscroll-none text-[var(--text)]"
      style={{
        background: PHASE_LOOK[dayPhase].bg,
        transition: "background 0.8s ease",
      }}
    >
      <main aria-label="粉色别墅娃娃屋" className="absolute inset-0">
        <Scene3D
          dayPhase={dayPhase}
          floorView={floorView}
          floorViewSignal={floorViewSignal}
          focusRoom={focusRoom}
          resetSignal={resetSignal}
        />
        {team.isPending && (
          <p className="pointer-events-none absolute inset-x-0 top-[calc(56px+env(safe-area-inset-top))] z-20 text-center text-sm text-[#9a8474]">
            大家正在入住…
          </p>
        )}
        {team.isError && (
          <div className="absolute inset-x-0 top-[calc(56px+env(safe-area-inset-top))] z-20 text-center">
            <p className="text-sm text-[#9a8474]">成员状态没读到，房子先看着</p>
            <button
              type="button"
              onClick={() => team.refetch()}
              className="mt-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white"
            >
              重新读一次
            </button>
          </div>
        )}

        {/* 顶部时间切换：自动/白天/傍晚/夜晚 */}
        <div
          role="group"
          aria-label="昼夜光影切换"
          className="absolute left-3 top-[calc(10px+env(safe-area-inset-top))] z-30 flex items-center gap-0.5 rounded-full bg-white/80 p-0.5 shadow-md backdrop-blur-sm"
        >
          {(
            [
              ["auto", "自动"],
              ["day", "白天"],
              ["dusk", "傍晚"],
              ["night", "夜晚"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setDayMode(mode)}
              aria-pressed={dayMode === mode}
              aria-label={`昼夜光影：${label}`}
              className={`rounded-full px-2 py-1 text-[11px] font-bold leading-none ${dayMode === mode
                  ? "bg-[#f2c94c] text-[#6a4a1f]"
                  : "text-[#8a6f52]"
                }`}
              style={{ minHeight: 0 }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 视角切换：日常 / 全敞开 / 观赏 / 1F / 2F / 3F / 客厅大景 / 工作室大景 / 房间聚焦 */}
        <div className="absolute inset-x-3 top-[calc(44px+env(safe-area-inset-top))] z-30 flex flex-wrap justify-end gap-1">
          <div
            role="group"
            aria-label="视角切换"
            className="flex max-w-full flex-wrap items-center justify-end gap-0.5 rounded-2xl bg-white/80 p-0.5 shadow-md backdrop-blur-sm"
          >
            {FLOOR_VIEW_ORDER.map((view) => (
              <button
                key={view}
                type="button"
                onClick={() => goFloorView(view)}
                aria-pressed={floorView === view}
                aria-label={`视角：${FLOOR_VIEW_LABELS[view]}`}
                className={`rounded-full px-2 py-1.5 text-[11px] font-bold leading-none ${floorView === view
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[#8a6f52]"
                  }`}
              >
                {FLOOR_VIEW_LABELS[view]}
              </button>
            ))}
          </div>
          {/* P1-R3：室外开会事件入口——切 show 的完整外壳 */}
          <button
            type="button"
            onClick={goMeeting}
            aria-label="室外开会：切到观赏完整外壳"
            title="室外开会：切到观赏完整外壳"
            className="rounded-full bg-white/80 px-2.5 py-1.5 text-[11px] font-bold text-[#8a6f52] shadow-md backdrop-blur-sm"
          >
            室外开会
          </button>
          {/* P1-R3：房间聚焦目标——点房间飞向该房间；未选房间时 focus 回退全敞开 */}
          {floorView === "focus" && (
            <div
              role="group"
              aria-label="房间选择"
              className="flex max-w-full flex-wrap items-center justify-end gap-0.5 rounded-2xl bg-white/80 p-0.5 shadow-md backdrop-blur-sm"
            >
              {ROOM_ORDER.map((room) => (
                <button
                  key={room}
                  type="button"
                  onClick={() => goFocusRoom(room)}
                  aria-pressed={focusRoom === room}
                  aria-label={`聚焦房间：${room}`}
                  className={`rounded-full px-2 py-1.5 text-[11px] font-bold leading-none ${focusRoom === room
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "text-[#8a6f52]"
                    }`}
                >
                  {room}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 复位视角 */}
        <div className="absolute bottom-[calc(176px+env(safe-area-inset-bottom))] right-4 z-30 md:bottom-28">
          <button
            type="button"
            onClick={() => {
              setFloorView("daily");
              setFocusRoom(null); // M-R5：复位清掉残留房间，别下次点「房间聚焦」时复活旧房间
              setResetSignal((n) => n + 1);
            }}
            aria-label="复位视角，回到默认正面全景"
            title="复位视角"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/85 text-[18px] font-bold text-[#8a6f52] shadow-md backdrop-blur-sm"
          >
            <span aria-hidden="true">⤢</span>
          </button>
        </div>

        {/* 底部成员栏 + 状态胶囊 + 最新动态 */}
        {members.length > 0 && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center px-3 pb-[calc(84px+env(safe-area-inset-bottom))] pt-2 md:pb-5"
            onPointerDown={(e) => {
              swipeStartRef.current = e.clientY;
            }}
            onPointerUp={(e) => {
              if (swipeStartRef.current !== null && swipeStartRef.current - e.clientY > 36) {
                setDrawerOpen(true);
              }
              swipeStartRef.current = null;
            }}
          >
            <div className="pointer-events-auto mb-1 flex items-center justify-center gap-1.5 px-1">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openCard(m.id)}
                  aria-label={`${m.name}，${STATUS_META[m.status].label}${m.task ? `，当前任务：${m.task}` : ""}。点开派活卡`}
                  className={`flex items-center gap-1 rounded-full bg-[var(--surface)]/90 py-0.5 pl-1 pr-2 shadow-sm ${cardMemberId === m.id ? "ring-2 ring-[var(--accent)]" : ""
                    }`}
                  style={{ minHeight: 0 }}
                >
                  <MemberHead figure={m.animal} status={m.status} size={18} />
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
              onClick={() => setDrawerOpen(true)}
              aria-label={`工作中 ${counts("working")}，休息中 ${counts("idle")}。点开看大家具体在干嘛`}
              aria-expanded={drawerOpen}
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
              onClick={() => setDrawerOpen(true)}
              aria-label={
                latest
                  ? `最新动态：${relTime(latest.created_at)}，${latest.member_name} ${latest.text}。点开看全部`
                  : "最近动态。点开看全部"
              }
              aria-expanded={drawerOpen}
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
      </main>

      {/* 派活卡：点底部成员打开 */}
      {cardMember && (
        <div className="absolute inset-0 z-40" role="dialog" aria-label={`给${cardMember.name}派活`}>
          <button
            type="button"
            aria-label="收起派活卡"
            className="drawer-fade absolute inset-0 h-full w-full bg-black/10"
            onClick={() => setCardMemberId(null)}
          />
          <section className="drawer-up absolute inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] mx-auto max-w-[520px] rounded-3xl border border-white/50 bg-[var(--surface)]/90 p-4 shadow-xl backdrop-blur-xl md:bottom-6">
            <div className="flex items-center gap-3">
              <MemberHead figure={cardMember.animal} status={cardMember.status} size={44} />
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold text-[var(--text)]">
                  {cardMember.name}
                  <span className="ml-2 text-xs font-semibold text-[var(--dim)]">
                    {cardMember.role}
                  </span>
                </h2>
                <p className="truncate text-[13px] text-[var(--dim)]">
                  {cardMember.status === "working"
                    ? `工作中：${cardMember.task || STATUS_META.working.hint} · ${elapsedText(cardMember.updated_at)}`
                    : `休息中 · ${idleCardLine[cardMember.id] ?? ""}`}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭派活卡"
                onClick={() => setCardMemberId(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg)]/80 text-base font-bold text-[var(--dim)]"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            {sentTask && (
              <p role="status" className="mt-3 rounded-2xl bg-[var(--bg)]/80 px-3 py-2 text-sm text-[var(--text)]">
                已派发 ✓ {sentTask}
              </p>
            )}
            <div className="mt-3 flex items-center gap-2">
              <input
                {...FIELDS.setMemberStatus.task}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setDraftError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendDispatch();
                }}
                placeholder={`给${cardMember.name}派个活儿…`}
                aria-label={`给${cardMember.name}的任务`}
                className="min-w-0 flex-1 rounded-full bg-[var(--bg)]/80 px-4 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
              />
              <button
                type="button"
                onClick={sendDispatch}
                disabled={statusMutation.isPending}
                aria-label={`派活给${cardMember.name}`}
                className="shrink-0 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-white shadow-md disabled:opacity-60"
              >
                派活
              </button>
            </div>
            {draftError && (
              <p role="alert" className="mt-2 text-[13px] font-semibold text-[#c0392b]">
                {draftError}
              </p>
            )}
            {cardMember.status === "working" && (
              <button
                type="button"
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    memberId: cardMember.id as MemberId,
                    status: "idle",
                    task: "",
                  })
                }
                aria-label={`让${cardMember.name}完成当前任务，休息一下`}
                className="mt-3 w-full rounded-full bg-[var(--bg)]/80 px-5 py-2.5 text-sm font-bold text-[var(--dim)] shadow-sm disabled:opacity-60"
              >
                完成，休息一下
              </button>
            )}
          </section>
        </div>
      )}

      {/* 详情抽屉：成员状态 + 最近动态 + 完成记录 */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[200]"
          role="dialog"
          aria-modal="true"
          aria-label="成员状态和最近动态"
        >
          <button
            type="button"
            aria-label="收起详情"
            className="drawer-fade absolute inset-0 h-full w-full bg-black/35"
            onClick={() => setDrawerOpen(false)}
          />
          <div
            className="drawer-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[62dvh] w-full max-w-[640px] flex-col rounded-t-3xl bg-[var(--surface)] shadow-xl"
            onTouchStart={(e) => {
              swipeStartRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchMove={(e) => {
              const y = e.touches[0]?.clientY;
              if (
                y !== undefined &&
                swipeStartRef.current !== null &&
                y - swipeStartRef.current > 64 &&
                (drawerScrollRef.current?.scrollTop ?? 0) <= 0
              ) {
                swipeStartRef.current = null;
                setDrawerOpen(false);
              }
            }}
          >
            <button
              type="button"
              aria-label="收起详情"
              onClick={() => setDrawerOpen(false)}
              className="flex shrink-0 flex-col items-center pb-1 pt-2.5"
            >
              <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-[var(--border)]" />
              <span className="mt-1.5 text-[13px] font-bold text-[var(--text)]">
                成员状态 · 最近动态
              </span>
            </button>
            <div
              ref={drawerScrollRef}
              className="min-h-0 touch-pan-y overflow-y-auto px-3 pb-[calc(92px+env(safe-area-inset-bottom))] pt-1 md:pb-6"
            >
              <section aria-label="团队成员" className="space-y-1.5">
                {members.map((m) => {
                  const meta = STATUS_META[m.status];
                  const dotColor = statusDotColor(m.status, m.activity);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center gap-2.5 rounded-2xl bg-[var(--bg)] px-3 py-2"
                    >
                      <span className="relative shrink-0">
                        <MemberHead figure={m.animal} status={m.status} size={42} />
                        <span
                          className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[var(--bg)]"
                          style={{ background: dotColor }}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="font-bold">{m.name}</span>
                          <span className="truncate text-xs text-[var(--dim)]">{m.role}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                          {m.status === "working"
                            ? m.task || meta.hint
                            : (idleCardLine[m.id] ?? "休息中")}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span
                          className="inline-block rounded-full px-2.5 py-1 text-xs font-bold"
                          style={{
                            background: `color-mix(in srgb, ${dotColor} 16%, transparent)`,
                            color: "var(--text)",
                          }}
                        >
                          {meta.label}
                        </span>
                        <span className="mt-1 block text-[11px] text-[var(--dim)]">
                          {m.status === "working"
                            ? elapsedText(m.updated_at)
                            : `休息中 · ${relTime(m.updated_at)}`}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </section>
              <section aria-label="最近动态" className="mt-3">
                <h2 className="px-1 text-sm font-bold">最近动态</h2>
                {activity.length === 0 ? (
                  <p className="mt-2 px-1 text-sm text-[var(--dim)]">还没有动态。</p>
                ) : (
                  <ul className="mt-1.5 space-y-0.5">
                    {activity.map((a) => (
                      <li
                        key={a.id}
                        className="flex items-baseline gap-2 rounded-xl px-2 py-1.5 text-[13px]"
                      >
                        <span className="shrink-0 font-bold">{a.member_name}</span>
                        <span className="min-w-0 flex-1 text-[var(--dim)]">{a.text}</span>
                        <span className="shrink-0 text-xs text-[var(--dim)]">
                          {relTime(a.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section aria-label="完成记录" className="mt-3">
                <h2 className="px-1 text-sm font-bold">
                  完成记录 · 累计完成 {completedTotal} 项
                </h2>
                {milestones.length === 0 ? (
                  <p className="mt-2 px-1 text-sm text-[var(--dim)]">还没有完成记录。</p>
                ) : (
                  <ul className="mt-1.5 space-y-0.5">
                    {milestones.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-baseline gap-2 rounded-xl px-2 py-1.5 text-[13px]"
                      >
                        <span aria-hidden="true">✓</span>
                        <span className="shrink-0 font-bold">{m.member_name}</span>
                        <span className="min-w-0 flex-1 text-[var(--dim)]">{m.text}</span>
                        <span className="shrink-0 text-xs text-[var(--dim)]">
                          {relTime(m.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
