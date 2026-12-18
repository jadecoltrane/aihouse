import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { MemberHead, STATUS_META, relTime, statusDotColor } from "./team";
import { displaySeats, displayMemberName } from "./teamSeats";
import { TeamBar, useMemberStatus } from "./TeamBar";
import { DailyChatPresence } from "./DailyChat";
import { residentSpots } from "./villaResidents";
import { RESIDENT_IDS } from "./galgame";
import { PhoneButton, ResidentVisit, VillaPhone, type PhoneTab } from "./VillaPhone";
import { HouseView, useRoomJournal } from "./RoomJournal";
import { loadSavedCameraView } from "./cameraView";
import { Scene3D } from "./scene";
import { useMinuteClock, loadWeatherCity, saveWeatherCity, useCityWeather, resolveShanghaiWeather, shanghaiHour, type WeatherMode } from "./weather";
import { VillaHud } from "./VillaHud";
import { measureDock, saveDockReading, type DockReading } from "./dockProbe";
import { isMemberChatId, type MemberChatId, type SceneAction, type DayMode } from "./villaInteraction";
import "./villaUI.css";
import {
PHASE_LOOK,
dayPhaseForHour,
type FloorView,
type RoomName,
} from "./houseConfig";

// App owns only camera, HUD and navigation. Member status queries
// remain in TeamBar and mounted panels, never in the whole villa.
function elapsedText(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "刚开始";
  if (mins < 60) return `已进行 ${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `已进行 ${h} 小时 ${m} 分` : `已进行 ${h} 小时`;
}

const IDLE_CARD_LINES: Record<string, string[]> = {
  chii: ["在新家门口晒太阳~", "等主人来找她说话", "看看房子搭得怎么样"],
  gemini: ["在床上酝酿灵感", "哼着歌等新任务", "翻翻最近的想法"],
  grok: ["刷着最新消息", "靠着窗边发呆", "琢磨一篇长分析"],
  gpt: ["安静地看书", "整理工具中", "随时准备帮忙"],
};

function idleCardLine(id: string) {
  const pool = IDLE_CARD_LINES[id] ?? IDLE_CARD_LINES.chii!;
  let hash = 0;
  for (const char of id + ":idle") hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length];
}

/** 临时 Dock 探针浮窗：进别墅即可见，pointer-events none 不挡操作。
 *  显示 safeBottom / innerH / screenH / search 四数，供主人分别从
 *  侧边栏与底部 Dock 两个入口各看一次报数；读数同时存本机
 *  （dockProbe.ts），定案并移除探针后删除本组件。 */
function DockProbeFloat() {
  const [reading, setReading] = useState<DockReading | null>(null);
  useEffect(() => {
    const run = () => { const next = measureDock(); setReading(next); saveDockReading(next); };
    run();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", run);
    window.addEventListener("resize", run);
    return () => { vv?.removeEventListener("resize", run); window.removeEventListener("resize", run); };
  }, []);
  if (!reading) return null;
  return <div aria-hidden="true" className="villa-dock-probe-float">
    safe {reading.safeBottom} · innerH {reading.innerHeight} · screenH {reading.screenHeight}
    <br />search {window.location.search || "(空)"}
  </div>;
}

type Page = { kind: "phone"; tab: PhoneTab } | { kind: "focus"; member: MemberChatId };
export function App() {
  const [page, setPage] = useState<Page | null>(null);
  const [pure,setPure]=useState(false);
  const [weatherMode,setWeatherMode]=useState<WeatherMode>("live");
  const [city,setCity]=useState(loadWeatherCity);
  const {reading,status}=useCityWeather(city);
  const [dayMode,setDayMode]=useState<DayMode>("auto");
  const now = useMinuteClock();
  const dayPhase = dayMode === "auto" ? dayPhaseForHour(shanghaiHour(now)) : dayMode;
  const {mix:weather,label:weatherLabel}=resolveShanghaiWeather(weatherMode,reading,status,dayPhase);
  const [saved] = useState(loadSavedCameraView);
  const [floorView,setFloorView]=useState<FloorView>(saved?.floorView??"daily");
  const [floorViewSignal,setFloorViewSignal]=useState(0);
  const [focusRoom,setFocusRoom]=useState<RoomName|null>(saved?.focusRoom??null);
  const goFloorView=useCallback((view:FloorView)=>{
    setFocusRoom(null);setFloorView(view);
    setFloorViewSignal(n=>n+1);
  },[]);
  // A member visit is temporary. Keep the user's floor separate from the room.
  const member = page?.kind === "focus" ? page.member : null;
  const room = residentSpots.find(s => s.id === member)?.room;
  const phone = page?.kind === "phone";
  const close = useCallback(() => setPage(null), []);
  const openCard = useCallback((id:string) => {
    if (isMemberChatId(id)) setPage({kind:"focus", member:id});
  }, []);
  const openDrawer = useCallback(() => setPage({kind:"phone",tab:"主页"}), []);
  const onSceneAction = useCallback((action: SceneAction) => {
    if (action === "restore") { setPure(false); return; }
    if (action === "journal" || action === "projects") {
      setPage({kind:"phone",tab:"工作台"}); return;
    }
    if (isMemberChatId(action)) { openCard(action); return; }
    goFloorView(action);
  }, [goFloorView, openCard]);
  useEffect(() => {
    if (!pure) return;
    const restore = (event: KeyboardEvent) => { if (event.key === "Escape") setPure(false); };
    window.addEventListener("keydown",restore);
    return () => window.removeEventListener("keydown",restore);
  }, [pure]);
  return <div className={"villa-app relative h-[100dvh] overflow-hidden overscroll-none text-[var(--text)]"+(pure?" villa-pure":"")}
    style={{background:PHASE_LOOK[dayPhase].bg,transition:"background 0.8s ease"}}>
    <DailyChatPresence/>
    <DockProbeFloat/>
    <main aria-label="粉色别墅娃娃屋" className="absolute inset-0" inert={!!page}
      onDragStart={(e: DragEvent<HTMLElement>)=>e.preventDefault()}>
      <Scene3D panelHeight={phone ? 100 : member ? 52 : 0} weather={weather} autoTime={dayMode==="auto"}
        dayPhase={dayPhase} floorView={member ? "focus" : floorView}
        floorViewSignal={member ? -1 - RESIDENT_IDS.indexOf(member) : floorViewSignal}
        focusMember={member} focusRoom={room ?? focusRoom} pure={pure} onSceneAction={onSceneAction}/>
      {!page && <>
        {!pure && <PhoneButton onOpen={openDrawer}/>}
        <button type="button" className="villa-quiet-toggle" aria-label={pure?"恢复界面":"隐藏界面"} title={pure?'恢复界面':'隐藏界面，长按场景恢复'} onClick={()=>setPure(!pure)}>
          <span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>
            {!pure&&<path d="m4 3 16 18"/>}
          </svg></span>
        </button>
      </>}
    </main>
    <TeamBar hidden={pure || !!page} onOpenCard={openCard} onOpenDrawer={openDrawer}/>
    {member && room && <ResidentVisit key={member} member={member} room={room} onClose={close}
      onMember={openCard} onDetails={openDrawer}/>}
    {page?.kind === "phone" && <VillaPhone initialTab={page.tab} phase={dayPhase} ambience={weather} onClose={close} city={city}
      onCity={next=>{saveWeatherCity(next);setCity(next);setWeatherMode("live");}}
      weatherText={weatherMode==="live" && status!=="live" ? (status==="loading"?"读取中":"天气暂不可用") : weatherLabel}
      details={chat=><DetailDrawer onChat={chat}/>} settings={<VillaHud dayMode={dayMode} onDayMode={setDayMode}
        view={floorView} onView={next=>{goFloorView(next);close();}}
        weatherMode={weatherMode} onWeatherMode={setWeatherMode} house={<HouseSheet/>}/>}/>}
  </div>;
}

function HouseSheet() {
  const journal = useRoomJournal();
  return <div className="villa-journal">{journal.isError && <p role="alert">屋规和共同记忆暂时没同步上。<button type="button" className="room-expand" onClick={() => void journal.refetch()}>再试一次</button></p>}
    {(!journal.isError || journal.data) && <HouseView data={journal.data} />}</div>;
}

function DetailDrawer({onChat}:{onChat:(id:MemberChatId)=>void}) {

  const memberStatus = useMemberStatus();
  const [allActivity,showActivity]=useState(false);
  const [allMilestones,showMilestones]=useState(false);
  const preview = {activity:!allActivity, milestones:!allMilestones};
  const team = useQuery({
    queryKey: ["team",preview],
    queryFn: () => api.getTeam({preview}),
    placeholderData: keepPreviousData,
    staleTime: 15000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const teamSignature = memberStatus.data
    ? memberStatus.data.members.map((m) => `${m.id}:${m.status}:${m.task}`).join("|") + "#" + (memberStatus.data.latestActivity?.id ?? 0)
    : "";
  const lastTeamSignature = useRef("");
  useEffect(() => {
    if (!teamSignature) return;
    if (lastTeamSignature.current && lastTeamSignature.current !== teamSignature) void team.refetch();
    lastTeamSignature.current = teamSignature;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamSignature]);

  const members = useMemo(() => displaySeats(memberStatus.data?.members ?? []), [memberStatus.data?.members]);
  const activity = team.data?.activity ?? [];
  const milestones = team.data?.milestones ?? [];
  const completedTotal = team.data?.completed_total ?? 0;

  return (
      <div className="villa-detail-content">
            {(memberStatus.isError || team.isError) && <p role="alert">最近动态暂时没同步上。<button type="button" className="room-expand" onClick={()=>{void memberStatus.refetch();void team.refetch();}}>重新读取</button></p>}
            <section aria-label="团队成员">
              <h2>团队成员</h2>
              {members.map((m) => {
                const meta = STATUS_META[m.status];
                const dotColor = statusDotColor(m.status, m.activity);
                return (
                  <button type="button" key={m.id} title={"和 "+m.name+" 聊天"}
                    onClick={()=>{if(isMemberChatId(m.id))onChat(m.id);}}
                    className="phone-member"
                  >
                    <span className="relative shrink-0">
                      <MemberHead figure={m.animal} status={m.status} size={42} />
                      <span
                        className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[var(--surface)]"
                        style={{ background: dotColor }}
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="shrink-0 font-bold">{m.name}</span>
                        <span className="truncate text-xs text-[var(--dim)]">{m.role}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                        {m.status === "working"
                          ? m.task || meta.hint
                          : (idleCardLine(m.id) ?? "休息中")}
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
                      <span className="mt-1 block text-xs text-[var(--dim)]">
                        {m.status === "working"
                          ? elapsedText(m.updated_at)
                          : relTime(m.updated_at)}
                      </span>
                    </span>
                    <span aria-hidden="true">›</span>
                  </button>
                );
              })}
            </section>
            <HistoryList title="最近动态" rows={activity} expanded={allActivity} setExpanded={showActivity}
              pending={team.isPending} loading={team.isPlaceholderData}/>
            <HistoryList title="完成记录" rows={milestones} expanded={allMilestones} setExpanded={showMilestones}
              pending={team.isPending} loading={team.isPlaceholderData} total={completedTotal}/>
      </div>
  );
}

function HistoryList({title,rows,expanded,setExpanded,pending,loading,total}:{
  title:string; rows:ApiResponse<typeof api,"getTeam">["activity"]; expanded:boolean;
  setExpanded:(value:boolean)=>void; pending:boolean; loading:boolean; total?:number;
}) {
  const completed = total !== undefined;
  const label = completed ? "记录" : "动态";
  return <section aria-label={title} aria-busy={pending || loading}>
    <h2>{title}{completed && !pending && ` · 累计完成 ${total} 项`}</h2>
    {pending || !rows.length ? <p className="mt-2 px-1 text-sm text-[var(--dim)]">
      {pending ? `${label}加载中…` : `还没有${title}。`}
    </p> : <ul>
      {rows.slice(0,expanded && !loading ? undefined : 3).map(row =>
        <li key={row.id}>
          {completed && <span aria-hidden="true">✓</span>}
          <span className="shrink-0 font-bold">{displayMemberName(row.member_name)}</span>
          <span className="min-w-0 flex-1 text-[var(--dim)]">{row.text}</span>
          <span className="shrink-0 text-xs text-[var(--dim)]">{relTime(row.created_at)}</span>
        </li>)}
    </ul>}
    {rows.length>3 && <button type="button" className="room-expand" aria-expanded={expanded}
      disabled={loading} onClick={()=>setExpanded(!expanded)}>
      {loading && expanded ? "读取中…" : expanded ? "收起" : "查看全部"+label}
    </button>}
  </section>;
}
