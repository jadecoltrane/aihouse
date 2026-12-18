import { Activity, useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META, relTime, statusDotColor, type Member } from "./team";
import { displaySeats, displayMemberName } from "./teamSeats";
import { TeamBar } from "./TeamBar";
import { DrawerSheet } from "./VillaDrawer";
import { DailyChat, DailyChatPresence, chatLabel } from "./DailyChat";
import { HouseView, useRoomJournal } from "./RoomJournal";
import { loadSavedCameraView } from "./cameraView";
import { Scene3D } from "./scene";
import { useShanghaiWeather, resolveShanghaiWeather, shanghaiHour, type WeatherMode } from "./weather";
import {VillaHud} from "./VillaHud";
import {VillaSheet} from "./VillaSheet";
import {defaultSheetHeight,isMemberChatId,memberChatSheet,type ChatSheet,type MemberChatId,type SceneAction,type SheetHeight,type DayMode} from "./villaInteraction";
import "./villaUI.css";
import {
  PHASE_LOOK,
  TEAM_POLL_MS,
  dayPhaseForHour,
  type DayPhase,
  type FloorView,
  type RoomName,
} from "./houseConfig";

// App owns only camera, HUD and one drawer selection. Member status queries
// remain in TeamBar and mounted drawer content, never in the whole villa.
function elapsedText(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "刚开始";
  if (mins < 60) return `已进行 ${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `已进行 ${h} 小时 ${m} 分` : `已进行 ${h} 小时`;
}

/** 每人一条休息台词，状态不变就不换。只在成员卡／抽屉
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
  chii: ["在新家门口晒太阳~", "等主人来找她说话", "看看房子搭得怎么样"],
  gemini: ["在床上酝酿灵感", "哼着歌等新任务", "翻翻最近的想法"],
  grok: ["刷着最新消息", "靠着窗边发呆", "琢磨一篇长分析"],
  gpt: ["安静地看书", "整理工具中", "随时准备帮忙"],
};

type Sheet = (ChatSheet & {fromMain?:boolean})|{kind:"member";memberId:MemberChatId}|{kind:"detail"}|{kind:"house"}|{kind:"drawer"};
export function App() {
  const [sheet,setSheet]=useState<Sheet|null>(null);
  const [height,setHeight]=useState<SheetHeight>(65);
  const [pure,setPure]=useState(false);
  const [weatherMode,setWeatherMode]=useState<WeatherMode>("live");
  const {reading:shanghai,status:weatherStatus}=useShanghaiWeather();
  const [autoPhase,setAutoPhase]=useState<DayPhase>(()=>dayPhaseForHour(shanghaiHour(new Date())));
  useEffect(()=>{
    const refresh=()=>{const hour=shanghaiHour(new Date());setAutoPhase(dayPhaseForHour(hour));};
    const t=window.setInterval(refresh,1000);document.addEventListener("visibilitychange",refresh);
    return()=>{window.clearInterval(t);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  const [dayMode,setDayMode]=useState<DayMode>("auto");
  const dayPhase=dayMode==="auto"?autoPhase:dayMode;
  const {mix:weather,label:weatherLabel}=resolveShanghaiWeather(weatherMode,shanghai,weatherStatus,dayPhase);
  const [floorView,setFloorView]=useState<FloorView>(()=>loadSavedCameraView()?.floorView??"daily");
  const [floorViewSignal,setFloorViewSignal]=useState(0);
  const [focusRoom,setFocusRoom]=useState<RoomName|null>(()=>loadSavedCameraView()?.focusRoom??null);
  const goFloorView=useCallback((view:FloorView)=>{
    setFocusRoom(null);setFloorView(view);
    setFloorViewSignal(n=>n+1);
  },[]);
  const close=useCallback(()=>setSheet(null),[]);
  const open=useCallback((next:Sheet)=>{setHeight(defaultSheetHeight(next.kind, next.kind === "chat" && next.channel === "group"));setSheet(next);},[]);
  const openCard=useCallback((memberId:string)=>{if(isMemberChatId(memberId))open(memberChatSheet(memberId));},[open]);
  const openDrawer=useCallback(()=>open({kind:"detail"}),[open]);
  const openWorkbench=useCallback(()=>open({kind:"drawer"}),[open]);
  const [drawerHeight, setDrawerHeight] = useState<SheetHeight>(defaultSheetHeight("drawer"));
  const fromProject = sheet?.kind === "chat" && !!sheet.draft;
  const openStepChat = useCallback((memberId: MemberChatId, text: string) => {
    setDrawerHeight(height);
    open(memberChatSheet(memberId, false, { id: Date.now(), text }));
  }, [height, open]);
  const returnToProject = () => {
    setHeight(drawerHeight);
    setSheet({ kind: "drawer" });
  };
  const onSceneAction=useCallback((action:SceneAction)=>{
    if(action==="restore"){setPure(false);return;}
    if(action==="journal"||action==="projects"){open({kind:"drawer"});return;}
    goFloorView(action);
  },[open,goFloorView]);
  const togglePure=useCallback(()=>{setSheet(null);setPure(v=>!v);},[]);
  // 工作台数据预热；旧会议和屋规按需打开，不在进屋时读取旧手账。
  const queryClient = useQueryClient();
  useEffect(() => {
    const t = window.setTimeout(() => {
      void queryClient.prefetchQuery({ queryKey: ["workbenchCards"], queryFn: () => api.listWorkbenchCards({}), staleTime: 15000 });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [queryClient]);
  useEffect(()=>{if(!pure)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setPure(false);};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[pure]);
  return <div className={"villa-app relative h-[100dvh] overflow-hidden overscroll-none text-[var(--text)]"+(pure?" villa-pure":"")} style={{background:PHASE_LOOK[dayPhase].bg,transition:"background 0.8s ease"}}>
    <DailyChatPresence/>
    <main aria-label="粉色别墅娃娃屋" className="absolute inset-0" inert={!!sheet} onDragStart={(e: DragEvent<HTMLElement>)=>e.preventDefault()}>
      <Scene3D panelHeight={sheet ? height : 0} weather={weather} autoTime={dayMode==="auto"} dayPhase={dayPhase} floorView={floorView} floorViewSignal={floorViewSignal} focusRoom={focusRoom} pure={pure} onSceneAction={onSceneAction}/>
      {!sheet&&<button type="button" className="villa-quiet-toggle" aria-label={pure?"恢复界面":"隐藏界面"} title={pure?"恢复界面":"隐藏界面"} onClick={togglePure}>
        <span><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>{!pure&&<path d="m4 3 16 18"/>}</svg></span>
      </button>}
      {!pure&&!sheet&&<VillaHud workbenchEntry={<WorkbenchButton onOpen={openWorkbench}/>} onGroupChat={()=>open({...memberChatSheet("chii",true),fromMain:true})} dayMode={dayMode} onDayMode={setDayMode} view={floorView} onView={goFloorView} weatherMode={weatherMode} onWeatherMode={setWeatherMode} onHouse={()=>open({kind:"house"})} weatherText={weatherLabel}/>}
    </main>
    <TeamBar hidden={pure||(!!sheet&&sheet.kind!=="member")} onOpenCard={openCard} onOpenDrawer={openDrawer}/>
    {(sheet?.kind === "drawer" || fromProject) && (
      <Activity mode={fromProject ? "hidden" : "visible"}>
        <DrawerSheet height={fromProject ? drawerHeight : height} onHeight={setHeight} onClose={close} onStepChat={openStepChat}/>
      </Activity>
    )}
    {sheet?.kind==="member"&&<div className="villa-member-bubble" role="dialog" aria-label="成员状态">
      <button type="button" className="villa-member-bubble-close" aria-label="关闭成员状态" onClick={close}>×</button>
      <MemberSheet key={sheet.memberId} memberId={sheet.memberId} onChat={()=>open(memberChatSheet(sheet.memberId))} onGroupChat={()=>open(memberChatSheet(sheet.memberId,true))}/>
    </div>}
    {sheet?.kind==="chat"&&<VillaSheet label={sheet.channel==="group"?chatLabel(sheet.channel):"和 "+chatLabel(sheet.channel)+" 聊天"} header={
      <div className="villa-chat-header">
        {fromProject ? <button type="button" className="villa-chat-back" aria-label="返回原项目" onClick={returnToProject}>‹</button>
          : null}
        <h2>{chatLabel(sheet.channel)}</h2>
      </div>
    } height={height} onHeight={setHeight} onClose={close} contentClassName="villa-chat-sheet-content" swipeToClose={false}>
      <DailyChat channel={sheet.channel} seedDraft={sheet.draft}/>
    </VillaSheet>}
    {sheet?.kind==="detail"&&<VillaSheet label="成员状态 · 最近动态" height={height} onHeight={setHeight} onClose={close}><DetailDrawer/></VillaSheet>}
    {sheet?.kind==="house"&&<VillaSheet label="屋规和共同记忆" height={height} onHeight={setHeight} onClose={close}><HouseSheet/></VillaSheet>}
  </div>;
}

/**
 * 工作台主入口：保留已有待拍板数，不改变角标逻辑。
 */
function WorkbenchButton({ onOpen }: { onOpen: () => void }) {
  const query = useQuery({
    queryKey: ["workbenchCards"],
    queryFn: () => api.listWorkbenchCards({}),
    refetchInterval: 20000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 15000,
  });
  const meetingCount = query.data?.meetingCount ?? 0;
  const pending = (query.data?.cards ?? []).filter(c=>c.status==="waiting");
  const milestones = (query.data?.projects ?? []).filter(p=>p.milestonePendingApproval &&
    !pending.some(c=>(c.title.match(/^\[([^\]]+)\]/)?.[1]?.trim() || "粉色别墅")===p.name));
  const waiting = meetingCount + pending.length + milestones.length;
  return (
    <button
      type="button"
      className="villa-more-btn villa-workbench-entry"
      aria-label={waiting > 0 ? `打开工作台，有 ${waiting} 件事等你拍板` : "打开工作台"}
      onClick={onOpen}
    >
      工作台
      {waiting > 0 && <span className="villa-journal-badge" aria-hidden="true">{waiting}</span>}
    </button>
  );
}

/** 屋规 · 共同记忆：从右下「更多」进来，不再占抽屉右上角。 */
function HouseSheet() {
  const journal = useRoomJournal();
  return <div className="villa-journal">{journal.isError && <p role="alert">屋规和共同记忆暂时没同步上。<button type="button" className="room-expand" onClick={() => void journal.refetch()}>再试一次</button></p>}
    {(!journal.isError || journal.data) && <HouseView data={journal.data} />}</div>;
}

/** 成员小气泡：状态和聊天入口，不占大半屏。 */
function MemberSheet({ memberId, onChat, onGroupChat }: { memberId: MemberChatId; onChat: () => void; onGroupChat: () => void }) {
  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const members = useMemo(() => displaySeats(memberStatus.data?.members ?? []), [memberStatus.data?.members]);
  const idleCardLine = useIdleCardLines(members);
  const shown = members.filter((m) => m.id === memberId);
  return (
    <div className="villa-detail-content">
      {memberStatus.isError && <p role="alert">成员状态暂时没同步上。<button className="room-expand" onClick={()=>void memberStatus.refetch()}>重试</button></p>}
      {memberStatus.isPending ? (
        <p className="px-1 text-sm text-[var(--dim)]">正在找室友…</p>
      ) : memberStatus.isError && !shown.length ? null : shown.length === 0 ? (
        <p className="px-1 text-sm text-[var(--dim)]">这位成员暂时不在。</p>
      ) : (
        <section aria-label="成员状态" className="space-y-1.5">
          {shown.map((m) => {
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
      )}
      <div className="villa-member-chat-actions">
        <button type="button" className="villa-member-chat-primary" onClick={onChat}>和 {chatLabel(memberId)} 聊天</button>
        <button type="button" className="villa-member-chat-secondary" onClick={onGroupChat}>全屋群聊</button>
      </div>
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
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const team = useQuery({
    queryKey: ["team"],
    queryFn: () => api.getTeam({}),
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const members = useMemo(() => displaySeats(memberStatus.data?.members ?? []), [memberStatus.data?.members]);
  const activity = team.data?.activity ?? [];
  const milestones = team.data?.milestones ?? [];
  const completedTotal = team.data?.completed_total ?? 0;
  const idleCardLine = useIdleCardLines(members);

  return (
      <div className="villa-detail-content">
            {(memberStatus.isError || team.isError) && <p role="alert">最近动态暂时没同步上。<button type="button" className="room-expand" onClick={()=>{void memberStatus.refetch();void team.refetch();}}>重新读取</button></p>}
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
                      <span className="shrink-0 font-bold">{displayMemberName(a.member_name)}</span>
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
                      <span className="shrink-0 font-bold">{displayMemberName(m.member_name)}</span>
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
