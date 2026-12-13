import { useCallback, useEffect, useMemo, useState } from "react";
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
import {VillaHud} from "./VillaHud";
import {VillaSheet} from "./VillaSheet";
import {defaultSheetHeight,nextDayMode,type SceneAction,type SheetHeight,type DayMode} from "./villaInteraction";
import "./villaUI.css";
import {
  PHASE_LOOK,
  TEAM_POLL_MS,
  dayPhaseFor,
  type DayPhase,
  type FloorView,
  type RoomName,
} from "./houseConfig";

// App owns only camera, HUD and one drawer selection. Member status queries
// remain in TeamBar and mounted drawer content, never in the whole villa.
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
  grok: ["刷着最新消息", "靠着窗边发呆", "琢磨一篇长分析"],
  "gpt-chat": ["待命，随时可开干", "安静地等指令", "整理工具中"],
  "gpt-astra": ["待命攻坚", "安静地等指令", "整理工具中"],
};

type Sheet = {kind:"dispatch";memberId:string}|{kind:"journal"|"projects"|"detail"};
export function App() {
  const [sheet,setSheet]=useState<Sheet|null>(null);
  const [height,setHeight]=useState<SheetHeight>(65);
  const [pure,setPure]=useState(false);
  const [autoPhase,setAutoPhase]=useState<DayPhase>(()=>dayPhaseFor(new Date()));
  useEffect(()=>{const t=window.setInterval(()=>setAutoPhase(dayPhaseFor(new Date())),60000);return()=>window.clearInterval(t);},[]);
  const [dayMode,setDayMode]=useState<DayMode>("auto");
  const dayPhase=dayMode==="auto"?autoPhase:dayMode;
  const [floorView,setFloorView]=useState<FloorView>(()=>loadSavedCameraView()?.floorView??"daily");
  const [mode,setMode]=useState<"daily"|"open"|"show">(()=>{const v=loadSavedCameraView()?.floorView;return v==="open"||v==="show"?v:"daily";});
  const [floorViewSignal,setFloorViewSignal]=useState(0);
  const [focusRoom,setFocusRoom]=useState<RoomName|null>(()=>loadSavedCameraView()?.focusRoom??null);
  const goFloorView=useCallback((view:FloorView)=>{
    setFocusRoom(null);setFloorView(view);
    if(view==="daily"||view==="open"||view==="show")setMode(view);
    setFloorViewSignal(n=>n+1);
  },[]);
  const close=useCallback(()=>setSheet(null),[]);
  const open=useCallback((next:Sheet)=>{setHeight(defaultSheetHeight(next.kind));setSheet(next);},[]);
  const openCard=useCallback((memberId:string)=>open({kind:"dispatch",memberId}),[open]);
  const openDrawer=useCallback(()=>open({kind:"detail"}),[open]);
  const onSceneAction=useCallback((action:SceneAction)=>{
    if(action==="restore"){setPure(false);return;}
    if(action==="journal"||action==="projects"){open({kind:action});return;}
    goFloorView(action);
  },[open,goFloorView]);
  const enterPure=useCallback(()=>{setSheet(null);setPure(true);},[]);
  // 抽屉数据预热：进屋 1.2 秒后在后台把手账/议事/辩论三份列表先拉进
  // 查询缓存（prefetch 不订阅、不触发 App 重渲染）。抽屉打开时先渲染
  // 缓存、再按各组件的轮询在后台刷新，不再点开干等 GitHub 读取。
  const queryClient = useQueryClient();
  useEffect(() => {
    const t = window.setTimeout(() => {
      void queryClient.prefetchQuery({ queryKey: ["roomJournal"], queryFn: () => api.getRoomJournal({}), staleTime: 60000 });
      void queryClient.prefetchQuery({ queryKey: ["roundTable"], queryFn: () => api.listRoundTable({}), staleTime: 30000 });
      void queryClient.prefetchQuery({ queryKey: ["debates"], queryFn: () => api.listDebates({}), staleTime: 30000 });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [queryClient]);
  useEffect(()=>{if(!pure)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setPure(false);};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[pure]);
  const longRead=useCallback(()=>setHeight(88),[]);
  const title=sheet?.kind==="dispatch"?"派活":sheet?.kind==="journal"||sheet?.kind==="projects"?"别墅手账 · 议事":"成员状态 · 最近动态";
  return <div className={"villa-app relative h-[100dvh] overflow-hidden overscroll-none text-[var(--text)]"+(pure?" villa-pure":"")} style={{background:PHASE_LOOK[dayPhase].bg,transition:"background 0.8s ease"}}>
    <main aria-label="粉色别墅娃娃屋" className="absolute inset-0" inert={!!sheet}>
      <Scene3D dayPhase={dayPhase} floorView={floorView} floorViewSignal={floorViewSignal} focusRoom={focusRoom} pure={pure} onSceneAction={onSceneAction}/>
      <TeamBar hidden={pure||!!sheet} onOpenCard={openCard} onOpenDrawer={openDrawer}/>
      {!pure&&!sheet&&<VillaHud dayMode={dayMode} onDay={()=>setDayMode(nextDayMode)} view={floorView} mode={mode} onView={goFloorView} onPure={enterPure}/>}
    </main>
    {sheet&&<VillaSheet title={title} height={height} onHeight={setHeight} onClose={close}>
      {sheet.kind==="dispatch"?<DispatchCard key={sheet.memberId} memberId={sheet.memberId}/>:sheet.kind==="detail"?<DetailDrawer/>:<RoomJournal key={sheet.kind} initialTab={sheet.kind} onLongRead={longRead}/>}
    </VillaSheet>}
  </div>;
}

/**
 * 派活卡：打开才挂载，自己订阅轻量状态。关着时不存在，
 * 状态刷新不会连带 App 整树重渲染（防整屏闪，见文件头）。
 * key 按成员 id，换人打开时输入草稿自动重置。
 */
function DispatchCard({ memberId }: { memberId: string }) {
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
        window.dispatchEvent(new CustomEvent("villa:dispatch", { detail: { memberId: args.memberId } }));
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
      <div className="villa-dispatch-content">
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
      </div>
  );
}

/**
 * 详情抽屉：成员状态 + 最近动态 + 完成记录。打开才挂载，
 * 重量数据（100 事件＋300 动态＋200 完成记录）只在这里读，
 * 关着时状态刷新传不到 App 本体（防整屏闪，见文件头）。
 */
function DetailDrawer() {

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
      <div className="villa-detail-content">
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
  );
}
