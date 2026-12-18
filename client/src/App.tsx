import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META, relTime, statusDotColor, type Member } from "./team";
import { displaySeats, displayMemberName } from "./teamSeats";
import { TeamBar } from "./TeamBar";
import { DailyChatPresence } from "./DailyChat";
import { RESIDENT_IDS } from "./galgame";
import { PhoneButton, ResidentVisit, VillaPhone, type PhoneTab } from "./VillaPhone";
import { HouseView, useRoomJournal } from "./RoomJournal";
import { loadSavedCameraView } from "./cameraView";
import { Scene3D } from "./scene";
import { loadWeatherCity, saveWeatherCity, useCityWeather, resolveShanghaiWeather, shanghaiHour, type WeatherMode } from "./weather";
import { VillaHud } from "./VillaHud";
import { isMemberChatId, type MemberChatId, type SceneAction, type DayMode } from "./villaInteraction";
import "./villaUI.css";
import {
PHASE_LOOK,
TEAM_POLL_MS,
dayPhaseForHour,
type DayPhase,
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

/** 每人一条休息台词，状态不变就不换。只在成员卡／抽屉
 *  挂载时算，不进 App 本体。选句按成员自己的 id+status
 *  确定性取（不再全员随机重抽）：任何一位成员状态变化，
 *  其他人的台词保持原样，不跟着一起刷新。 */
function useIdleCardLines(members: Member[]): Record<string, string> {
  return useMemo(() => {
    const picks: Record<string, string> = {};
    for (const m of members) {
      const pool = IDLE_CARD_LINES[m.id] ?? IDLE_CARD_LINES.chii!;
      const key = `${m.id}:${m.status}`;
      let h = 0;
      for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
      picks[m.id] = pool[h % pool.length]!;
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

type Page = { kind: "phone"; tab: PhoneTab } | { kind: "focus"; member: MemberChatId };
const rooms: Record<MemberChatId, RoomName> = {
  chii: "花房", gemini: "工作室", grok: "茶室", gpt: "书房",
};

export function App() {
  const [page, setPage] = useState<Page | null>(null);
  const [pure,setPure]=useState(false);
  const [weatherMode,setWeatherMode]=useState<WeatherMode>("live");
  const [city,setCity]=useState(loadWeatherCity);
  const {reading,status}=useCityWeather(city);
  const [autoPhase,setAutoPhase]=useState<DayPhase>(()=>dayPhaseForHour(shanghaiHour(new Date())));
  useEffect(()=>{
    const refresh=()=>{const hour=shanghaiHour(new Date());setAutoPhase(dayPhaseForHour(hour));};
    const t=window.setInterval(refresh,1000);document.addEventListener("visibilitychange",refresh);
    return()=>{window.clearInterval(t);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  const [dayMode,setDayMode]=useState<DayMode>("auto");
  const dayPhase=dayMode==="auto"?autoPhase:dayMode;
  const {mix:weather,label:weatherLabel}=resolveShanghaiWeather(weatherMode,reading,status,dayPhase);
  const [floorView,setFloorView]=useState<FloorView>(()=>loadSavedCameraView()?.floorView??"daily");
  const [floorViewSignal,setFloorViewSignal]=useState(0);
  const [focusRoom,setFocusRoom]=useState<RoomName|null>(()=>loadSavedCameraView()?.focusRoom??null);
  const goFloorView=useCallback((view:FloorView)=>{
    setFocusRoom(null);setFloorView(view);
    setFloorViewSignal(n=>n+1);
  },[]);
  // A member visit is temporary. Keep the user's floor separate from the room.
  const member = page?.kind === "focus" ? page.member : null;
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
    goFloorView(action);
  }, [goFloorView]);
  useEffect(() => {
    if (!pure) return;
    const restore = (event: KeyboardEvent) => { if (event.key === "Escape") setPure(false); };
    window.addEventListener("keydown",restore);
    return () => window.removeEventListener("keydown",restore);
  }, [pure]);
  return <div className={"villa-app relative h-[100dvh] overflow-hidden overscroll-none text-[var(--text)]"+(pure?" villa-pure":"")}
    style={{background:PHASE_LOOK[dayPhase].bg,transition:"background 0.8s ease"}}>
    <DailyChatPresence/>
    <main aria-label="粉色别墅娃娃屋" className="absolute inset-0" inert={!!page}
      onDragStart={(e: DragEvent<HTMLElement>)=>e.preventDefault()}>
      <Scene3D panelHeight={phone ? 100 : member ? 52 : 0} weather={weather} autoTime={dayMode==="auto"}
        dayPhase={dayPhase} floorView={member ? "focus" : floorView}
        floorViewSignal={member ? -1 - RESIDENT_IDS.indexOf(member) : floorViewSignal}
        focusRoom={member ? rooms[member] : focusRoom} pure={pure} onSceneAction={onSceneAction}/>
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
    {member && <ResidentVisit key={member} member={member} room={rooms[member]} onClose={close}
      onMember={openCard} onDetails={openDrawer}/>}
    {page?.kind === "phone" && <VillaPhone initialTab={page.tab} onClose={close} city={city}
      onCity={next=>{saveWeatherCity(next);setCity(next);setWeatherMode("live");}}
      weatherText={weatherMode==="live" && status!=="live" ? (status==="loading"?"读取中":"天气暂不可用") : weatherLabel}
      details={<DetailDrawer/>} settings={<VillaHud dayMode={dayMode} onDayMode={setDayMode}
        view={floorView} onView={next=>{goFloorView(next);close();}}
        weatherMode={weatherMode} onWeatherMode={setWeatherMode} house={<HouseSheet/>}/>}/>}
  </div>;
}

function HouseSheet() {
  const journal = useRoomJournal();
  return <div className="villa-journal">{journal.isError && <p role="alert">屋规和共同记忆暂时没同步上。<button type="button" className="room-expand" onClick={() => void journal.refetch()}>再试一次</button></p>}
    {(!journal.isError || journal.data) && <HouseView data={journal.data} />}</div>;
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
  // team 是重量全量（300 动态＋200 完成记录）：不再每 30 秒盲刷
  // 整表替换。只在打开时读一次，之后仅当轻量成员状态真的变了
  // （成员状态签名或最新动态 id 变化）才增量跟读一次。
  const team = useQuery({
    queryKey: ["team"],
    queryFn: () => api.getTeam({}),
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
  const [allActivity,showActivity]=useState(false);
  const [allMilestones,showMilestones]=useState(false);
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
                  {activity.slice(0,allActivity ? undefined : 3).map((a) => (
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
              {activity.length>3 && <button type="button" className="room-expand" aria-expanded={allActivity}
                onClick={()=>showActivity(!allActivity)}>{allActivity?"收起":"查看全部动态"}</button>}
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
                  {milestones.slice(0,allMilestones ? undefined : 3).map((m) => (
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
              {milestones.length>3 && <button type="button" className="room-expand" aria-expanded={allMilestones}
                onClick={()=>showMilestones(!allMilestones)}>{allMilestones?"收起":"查看全部记录"}</button>}
            </section>
      </div>
  );
}
