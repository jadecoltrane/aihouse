import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api } from "./api";
import type { Actions } from "../../server/src/actions";
import { MemberHead, STATUS_META, relTime, statusDotColor, type Member, type Status } from "./team";
import { TeamBar } from "./TeamBar";
import { displaySeats, defaultGptTarget } from "./teamSeats";
import { RoomJournal } from "./RoomJournal";
import { loadSavedCameraView } from "./cameraView";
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
 *
 * 防整屏闪（2026-12-12 二修）：App 本体不订阅任何成员
 * 状态查询。上一版用 enabled:false 想隔离，但 React Query
 * 里 disabled 的 observer 仍挂在缓存上，TeamBar 一拿到新
 * 状态，App 照样整树重渲染，顶栏毛玻璃层跟着在 WebGL
 * 画布上重绘，整屏闪一下。派活卡／抽屉改成打开时才挂载
 * 的子组件、各自订阅，关着时缓存更新传不到 App；覆盖在
 * 画布上的控件同时去掉毛玻璃模糊（iOS 上它压 WebGL
 * 画布，任何一层重绘都可能让它闪一帧），改用更实一点
 * 的底色，样子基本不变。
 */

/** 输入框限制直接读服务端 schema（任务最长 120 字）。 */
const FIELDS = actionFields<typeof Actions>();

type MemberId = "chii" | "gemini" | "grok" | "gpt-chat" | "gpt-astra";

function elapsedText(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "刚开始";
  if (mins < 60) return `已进行 ${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `已进行 ${h} 小时 ${m} 分` : `已进行 ${h} 小时`;
}

/** 每人一条休息台词，状态不变就不换。只在派活卡／抽屉
 *  挂载时算，不进 App 本体。 */
function useIdleCardLines(members: Member[]): Record<string, string> {
  return useMemo(() => {
    const picks: Record<string, string> = {};
    for (const m of members) {
      const pool = IDLE_CARD_LINES[m.id] ?? IDLE_CARD_LINES.chii!;
      picks[m.id] = pool[Math.floor(Math.random() * pool.length)]!;
    }
    return picks;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members.map((m) => `${m.id}:${m.status}:${m.updated_at}`).join("|")]);
}

const IDLE_CARD_LINES: Record<string, string[]> = {
  chii: ["在新家门口晒太阳~", "等主人派活儿", "看看房子搭得怎么样"],
  gemini: ["在床上酝酿灵感", "哼着歌等新任务", "翻翻最近的想法"],
  grok: ["翻看旧记忆中", "靠着窗边发呆", "等下一批要抓的东西"],
  "gpt-chat": ["待命，随时可开干", "安静地等指令", "整理工具中"],
  "gpt-astra": ["待命攻坚", "安静地等指令", "整理工具中"],
};

export function App() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cardMemberId, setCardMemberId] = useState<string | null>(null);

  // 时钟只存 phase：phase 没变时 setState 同值直接 bail，
  // 不每分钟整树重渲染。
  const [autoPhase, setAutoPhase] = useState<DayPhase>(() =>
    dayPhaseFor(new Date()),
  );
  useEffect(() => {
    const t = window.setInterval(
      () => setAutoPhase(dayPhaseFor(new Date())),
      60000,
    );
    return () => window.clearInterval(t);
  }, []);
  const [dayMode, setDayMode] = useState<"auto" | DayPhase>("auto");
  const dayPhase: DayPhase = dayMode === "auto" ? autoPhase : dayMode;

  // 视角持久化：重开后回到刚才看的视角，不丢视角。
  const [floorView, setFloorView] = useState<FloorView>(
    () => loadSavedCameraView()?.floorView ?? "daily",
  );
  const [floorViewSignal, setFloorViewSignal] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  // P1-R3：房间聚焦目标（中文房间名）；null 时 focus 回退全敞开。
  const [focusRoom, setFocusRoom] = useState<RoomName | null>(
    () => loadSavedCameraView()?.focusRoom ?? null,
  );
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

  // 回调稳定引用：TeamBar 已 memo，App 重渲染时不连带它。
  // 派活卡／抽屉的查询与输入状态都在各自子组件里，
  // 打开才挂载订阅，状态刷新传不到 App 本体。
  const openCard = useCallback((id: string) => setCardMemberId(id), []);
  const closeCard = useCallback(() => setCardMemberId(null), []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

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
        {/* 底部成员栏（状态灯隔离层）：状态只刷新它，3D 场景不受影响 */}
        <TeamBar
          cardMemberId={cardMemberId}
          onOpenCard={openCard}
          onOpenDrawer={openDrawer}
        />

        <RoomJournal />

        {/* 顶部时间切换：自动/白天/傍晚/夜晚 */}
        <div
          role="group"
          aria-label="昼夜光影切换"
          className="absolute left-3 top-[calc(10px+env(safe-area-inset-top))] z-30 flex items-center gap-0.5 rounded-full bg-white/90 p-0.5 shadow-md"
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
            className="flex max-w-full flex-wrap items-center justify-end gap-0.5 rounded-2xl bg-white/90 p-0.5 shadow-md"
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
            className="rounded-full bg-white/90 px-2.5 py-1.5 text-[11px] font-bold text-[#8a6f52] shadow-md"
          >
            室外开会
          </button>
          {/* P1-R3：房间聚焦目标——点房间飞向该房间；未选房间时 focus 回退全敞开 */}
          {floorView === "focus" && (
            <div
              role="group"
              aria-label="房间选择"
              className="flex max-w-full flex-wrap items-center justify-end gap-0.5 rounded-2xl bg-white/90 p-0.5 shadow-md"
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
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[18px] font-bold text-[#8a6f52] shadow-md"
          >
            <span aria-hidden="true">⤢</span>
          </button>
        </div>

      </main>

      {/* 派活卡：点底部成员打开，打开才挂载订阅 */}
      {cardMemberId !== null && (
        <DispatchCard key={cardMemberId} memberId={cardMemberId} onClose={closeCard} />
      )}

      {/* 详情抽屉：打开才挂载订阅 */}
      {drawerOpen && <DetailDrawer onClose={closeDrawer} />}
    </div>
  );
}

/**
 * 派活卡：打开才挂载，自己订阅轻量状态。关着时不存在，
 * 状态刷新不会连带 App 整树重渲染（防整屏闪，见文件头）。
 * key 按成员 id，换人打开时输入草稿自动重置。
 */
function DispatchCard({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: true,
    // 推送失效＋轮询已覆盖更新，不再靠窗口聚焦/重连多刷一次。
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const members = memberStatus.data?.members ?? [];
  const combined=memberId==="gpt";
  const gptRows=useMemo(()=> (memberStatus.data?.members??[]).filter(m=>m.id==="gpt-chat"||m.id==="gpt-astra").sort((a,b)=>a.id==="gpt-chat"?-1:b.id==="gpt-chat"?1:0),[memberStatus.data?.members]);
  const gptSeat=useMemo(()=>displaySeats(memberStatus.data?.members??[]).find(m=>m.id==="gpt"),[memberStatus.data?.members]);
  const [target,setTarget]=useState<string|null>(null);
  const defaultTarget=useMemo(()=>defaultGptTarget(gptRows),[gptRows]);
  const member=combined?(gptRows.find(m=>m.id===target)??defaultTarget):members.find(m=>m.id===memberId)??null;
  const idleCardLine = useIdleCardLines(members);

  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [sentTask, setSentTask] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const statusMutation = useMutation({
    mutationFn: (args: { memberId: MemberId; status: Status; task: string }) =>
      api.setMemberStatus(args),
    onSuccess: async (_data, args) => {
      if (args.status === "working") {
        setSentTask(args.task);
        setDraft("");
      } else {
        setSentTask(null);
      }
      // 本地立即刷新：轻量状态（成员栏）；抽屉数据标脏，
      // 下次打开重读（抽屉关着时没有活跃订阅，不会多刷）。
      await queryClient.invalidateQueries({ queryKey: ["memberStatus"] });
      await queryClient.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (error) => {
      setDraftError(error instanceof Error ? error.message : "没发出去，再试一次");
    },
  });
  const sendDispatch = () => {
    if (!member) return;
    const task = draft.trim();
    if (!task) {
      setDraftError("先写一句要她做的事~");
      return;
    }
    setDraftError(null);
    if(combined)setTarget(member.id);
    statusMutation.mutate({
      memberId: member.id as MemberId,
      status: "working",
      task,
    });
  };

  if (!member) return null;
  return (
      <div className="absolute inset-0 z-40" role="dialog" aria-label={`给${combined?"GPT":member.name}派活`}>
        <button
          type="button"
          aria-label="收起派活卡"
          className="drawer-fade absolute inset-0 h-full w-full bg-black/10"
          onClick={() => onClose()}
        />
        <section className="drawer-up absolute inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] mx-auto max-w-[520px] rounded-3xl border border-white/50 bg-[var(--surface)] p-4 shadow-xl md:bottom-6">
          <div className="flex items-center gap-3">
            <MemberHead figure={member.animal} status={gptSeat&&combined?gptSeat.status:member.status} size={44} />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-[var(--text)]">
                {combined?"GPT":member.name}
                <span className="ml-2 text-xs font-semibold text-[var(--dim)]">
                  {combined?"Chat / Astra":member.role}
                </span>
              </h2>
              <p className="truncate text-[13px] text-[var(--dim)]">
                {combined?(gptSeat?.status==="working"?"工作中":"休息中"):member.status === "working"
                  ? `工作中：${member.task || STATUS_META.working.hint} · ${elapsedText(member.updated_at)}`
                  : `休息中 · ${idleCardLine[member.id] ?? ""}`}
              </p>
            </div>
            <button
              type="button"
              aria-label="关闭派活卡"
              onClick={() => onClose()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg)]/80 text-base font-bold text-[var(--dim)]"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {combined&&<div className="mt-3 space-y-1" role="group" aria-label="选择 GPT 派活对象">{gptRows.map(m=><button type="button" key={m.id} aria-pressed={member.id===m.id} disabled={statusMutation.isPending} onClick={()=>{setTarget(m.id);setSentTask(null);setDraftError(null);}} className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ${member.id===m.id?"ring-1 ring-[var(--accent)]":"bg-[var(--bg)]/80"}`}><span className="h-2 w-2 shrink-0 rounded-full" style={{background:statusDotColor(m.status,"self")}}/><b className="shrink-0">{m.id==="gpt-chat"?"Chat":"Astra"}</b><span className="min-w-0 flex-1 break-words">{STATUS_META[m.status].label}{m.task?" · "+m.task:""}</span>{member.id===m.id&&<small>已选</small>}</button>)}</div>}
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
              placeholder={`给${member.name}派个活儿…`}
              aria-label={`给${member.name}的任务`}
              className="min-w-0 flex-1 rounded-full bg-[var(--bg)]/80 px-4 py-2.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
            />
            <button
              type="button"
              onClick={sendDispatch}
              disabled={statusMutation.isPending}
              aria-label={`派活给${member.name}`}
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
          {member.status === "working" && (
            <button
              type="button"
              disabled={statusMutation.isPending}
              onClick={() =>
                statusMutation.mutate({
                  memberId: member.id as MemberId,
                  status: "idle",
                  task: "",
                })
              }
              aria-label={`让${member.name}完成当前任务，休息一下`}
              className="mt-3 w-full rounded-full bg-[var(--bg)]/80 px-5 py-2.5 text-sm font-bold text-[var(--dim)] shadow-sm disabled:opacity-60"
            >
              完成，休息一下
            </button>
          )}
        </section>
      </div>
  );
}

/**
 * 详情抽屉：成员状态 + 最近动态 + 完成记录。打开才挂载，
 * 重量数据（100 事件＋300 动态＋200 完成记录）只在这里读，
 * 关着时状态刷新传不到 App 本体（防整屏闪，见文件头）。
 */
function DetailDrawer({ onClose }: { onClose: () => void }) {
  const swipeStartRef = useRef<number | null>(null);
  const drawerScrollRef = useRef<HTMLDivElement>(null);

  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const team = useQuery({
    queryKey: ["team"],
    queryFn: () => api.getTeam({}),
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const members = memberStatus.data?.members ?? [];
  const activity = team.data?.activity ?? [];
  const milestones = team.data?.milestones ?? [];
  const completedTotal = team.data?.completed_total ?? 0;
  const idleCardLine = useIdleCardLines(members);

  return (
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
          onClick={() => onClose()}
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
              onClose();
            }
          }}
        >
          <button
            type="button"
            aria-label="收起详情"
            onClick={() => onClose()}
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
              {team.isPending ? (
                <p className="mt-2 px-1 text-sm text-[var(--dim)]">动态加载中…</p>
              ) : activity.length === 0 ? (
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
              {team.isPending ? (
                <p className="mt-2 px-1 text-sm text-[var(--dim)]">记录加载中…</p>
              ) : milestones.length === 0 ? (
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
  );
}
