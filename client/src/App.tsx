import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { MemberHead, STATUS_META, relTime, statusDotColor } from "./team";
import { displaySeats } from "./teamSeats";
import { TeamBar, useBoard, useMemberStatus } from "./TeamBar";
import { DailyChatPresence } from "./DailyChat";
import { residentSpots } from "./villaResidents";
import { RESIDENT_IDS } from "./galgame";
import { PhoneButton, ResidentVisit, VillaPhone, type PhoneTab } from "./VillaPhone";
import { HouseView, useRoomJournal } from "./RoomJournal";
import { Scene3D } from "./scene";
import { useMinuteClock, loadWeatherCity, saveWeatherCity, useCityWeather, resolveShanghaiWeather, shanghaiHour, type WeatherMode } from "./weather";
import { VillaHud } from "./VillaHud";
import { isMemberChatId, layerForView, retreatView, type MemberChatId, type SceneAction, type DayMode } from "./villaInteraction";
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
  const hour = new Date(Date.now() + 8 * 3600000).getUTCHours();
  const night = hour >= 23 || hour < 7;
  const pool = night
    ? ["夜深了，屋里安安静静", "在休息，明早再聊", "睡前放空一会儿"]
    : IDLE_CARD_LINES[id] ?? IDLE_CARD_LINES.chii!;
  let hash = 0;
  for (const char of id + ":idle") hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length];
}

type Page = { kind: "phone"; tab: PhoneTab } | { kind: "focus"; member: MemberChatId };
export function App() {
  const [page, setPage] = useState<Page | null>(null);
  const [pure,setPure]=useState(false);
  const [weatherMode,setWeatherModeState]=useState<WeatherMode>(() => {
    try { const v = localStorage.getItem("aihouse:weather-mode"); return v==="clear"||v==="cloudy"||v==="rain"||v==="snow" ? v : "live"; } catch { return "live"; }
  });
  const setWeatherMode=(m:WeatherMode)=>{ setWeatherModeState(m);
    try { localStorage.setItem("aihouse:weather-mode", m); } catch { /* 会话内生效 */ } };
  const [city,setCity]=useState(loadWeatherCity);
  const {reading,status}=useCityWeather(city);
  const [dayMode,setDayModeState]=useState<DayMode>(() => {
    try { const v = localStorage.getItem("aihouse:day-mode");
      return v==="morning"||v==="day"||v==="dusk"||v==="night" ? v : "auto"; } catch { return "auto"; }
  });
  const setDayMode=(m:DayMode)=>{ setDayModeState(m);
    try { localStorage.setItem("aihouse:day-mode", m); } catch { /* 会话内生效 */ } };
  const now = useMinuteClock();
  const dayPhase = dayMode === "auto" ? dayPhaseForHour(shanghaiHour(now)) : dayMode;
  const {mix:weather,label:weatherLabel}=resolveShanghaiWeather(weatherMode,reading,status,dayPhase);
  // 分层视角方案 A（Jade 2026-12-21 拍板）：进来默认远景
  // （show 完整外壳、不加载住户），双击房子进中景 daily 看小人，
  // 单击住户进近景；双击空白或捏合缩小逐层退回。不再恢复上次
  // 停留的中/近景视角（远景角度仍由 scene 恢复，见 cameraView）。
  const [floorView,setFloorView]=useState<FloorView>("show");
  const [floorViewSignal,setFloorViewSignal]=useState(0);
  const [focusRoom,setFocusRoom]=useState<RoomName|null>(null);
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
    if (!isMemberChatId(id)) return;
    // 从远景点头像直达近景时，中景 daily 垫在下面，
    // 退层（捏合/双击空白/返回）落回中景而不是跳回远景。
    if (layerForView(floorView) === "far") goFloorView("daily");
    setPage({kind:"focus", member:id});
  }, [floorView, goFloorView]);
  const openDrawer = useCallback(() => setPage({kind:"phone",tab:"主页"}), []);
  const onSceneAction = useCallback((action: SceneAction) => {
    if (action === "restore") { setPure(false); return; }
    if (action === "enter-house") { goFloorView("daily"); return; }
    if (action === "retreat") {
      // 近景退回进来时的中景视角；中景子视角退回整栋 daily；
      // daily 退回远景 show；远景已是最外层，不动。
      if (member) { close(); return; }
      const back = retreatView(floorView);
      if (back) goFloorView(back);
      return;
    }
    if (action === "journal" || action === "projects") {
      if (!member) setPage({kind:"phone",tab:"工作台"});
      return;
    }
    if (isMemberChatId(action)) { openCard(action); return; }
    if (!member) goFloorView(action);
  }, [goFloorView, openCard, member, floorView, close]);
  useEffect(() => {
    if (!pure) return;
    const restore = (event: KeyboardEvent) => { if (event.key === "Escape") setPure(false); };
    window.addEventListener("keydown",restore);
    return () => window.removeEventListener("keydown",restore);
  }, [pure]);
  return <div data-phase={dayPhase} className={"villa-app relative h-[100dvh] overflow-hidden overscroll-none text-[var(--text)]"+(pure?" villa-pure":"")}
    style={{background:PHASE_LOOK[dayPhase].bg,transition:"background 0.8s ease"}}>
    <DailyChatPresence/>
    {/* 近景时画布保持可交互：旋转看住户、双击空白/捏合缩小退回
        中景都走画布手势，聊天面板自己盖住底部（见 VillaSheet
        透明层指针穿透）。只有手机面板打开时才 inert 画布。 */}
    <main aria-label="粉色别墅娃娃屋" className="absolute inset-0" inert={phone}
      onDragStart={(e: DragEvent<HTMLElement>)=>e.preventDefault()}>
      <Scene3D panelHeight={phone ? 100 : member ? 52 : 0} weather={weather} autoTime={dayMode==="auto"}
        dayPhase={dayPhase} floorView={member ? "focus" : floorView}
        floorViewSignal={member ? -1 - RESIDENT_IDS.indexOf(member) : floorViewSignal}
        focusMember={member} focusRoom={room ?? focusRoom} pure={pure} onSceneAction={onSceneAction}/>
      {!page && <>
        {!pure && <PhoneButton onOpen={openDrawer}/>}
        <button type="button" className="villa-quiet-toggle" aria-label={pure?"恢复界面":"隐藏界面"} title={pure?'恢复界面':'隐藏界面'} onClick={()=>setPure(!pure)}>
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
      onCity={next=>{saveWeatherCity(next);setCity(next);}}
      weatherText={weatherMode==="live" && status!=="live" ? (status==="loading"?"读取中":"天气暂不可用") : weatherLabel}
      details={chat=><DetailDrawer onChat={chat} house={<HouseSheet/>}/>} settings={<VillaHud dayMode={dayMode} onDayMode={setDayMode}
        weatherMode={weatherMode} onWeatherMode={setWeatherMode}/>}/>}
  </div>;
}

function HouseSheet() {
  const journal = useRoomJournal();
  return <div className="villa-journal">{journal.isError && <p role="alert">屋规和共同记忆暂时没同步上。<button type="button" className="room-expand" onClick={() => void journal.refetch()}>再试一次</button></p>}
    {(!journal.isError || journal.data) && <HouseView data={journal.data} />}</div>;
}

function DetailDrawer({onChat,house}:{onChat:(id:MemberChatId)=>void;house:React.ReactNode}) {

  const memberStatus = useMemberStatus();
  const members = useMemo(() => displaySeats(memberStatus.data?.members ?? []), [memberStatus.data?.members]);

  return (
      <div className="villa-detail-content">
            {memberStatus.isError && <p role="alert">队员状态暂时没同步上。<button type="button" className="room-expand" onClick={()=>void memberStatus.refetch()}>重新读取</button></p>}
            <section aria-label="团队成员">
              <h2>团队成员</h2>
              {!members.length && <p className="mt-2 px-1 text-sm text-[var(--dim)]">成员状态加载中…</p>}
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
                      <MemberStats stats={m.stats}/>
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
            <WorkbenchDynamics/>
            <section aria-label="屋规与共同记忆">
              <h2>屋规 · 共同记忆</h2>
              {house}
            </section>
      </div>
  );
}

/** 队员状态值：饥饿/好感/精力三条小条（服务端按作息、
 *  工作状态与真实互动量算，见 actions.memberStats）。 */
function MemberStats({stats}:{stats:{hunger:number;affection:number;energy:number}}){
  const rows=[
    {label:"饿意",value:stats.hunger,color:"#e8a04c"},
    {label:"好感",value:stats.affection,color:"#e8798a"},
    {label:"精力",value:stats.energy,color:"#5ea87a"},
  ];
  return <span className="member-stats" aria-label={rows.map(r=>r.label+r.value).join("，")}>
    {rows.map(r=><span key={r.label} className="member-stat">
      <span className="member-stat-label">{r.label}</span>
      <span className="member-stat-track"><span className="member-stat-fill"
        style={{width:r.value+"%",background:r.color}}/></span>
      <span className="member-stat-value">{r.value}</span>
    </span>)}
  </span>;
}

/** 最近动态只留工作台动态（Jade 2026-12-21）：工作台变化流
 *  （提交/拍板/步骤推进），成员状态流水不再进动态。 */
function WorkbenchDynamics(){
  const {query}=useBoard();
  const [expanded,setExpanded]=useState(false);
  const changes=query.data?.changes ?? [];
  return <section aria-label="最近动态" aria-busy={query.isPending}>
    <h2>最近动态</h2>
    {query.isError && <p role="alert">工作台动态暂时没同步上。<button type="button" className="room-expand" onClick={()=>void query.refetch()}>重新读取</button></p>}
    {query.isPending ? <p className="mt-2 px-1 text-sm text-[var(--dim)]">动态加载中…</p>
    : !changes.length ? <p className="mt-2 px-1 text-sm text-[var(--dim)]">工作台还没有新动态。</p>
    : <ul>
      {changes.slice(0,expanded?undefined:3).map(change =>
        <li key={change.seq}>
          <span className="shrink-0 font-bold">{change.project}</span>
          <span className="min-w-0 flex-1 text-[var(--dim)]">{change.label}</span>
          <span className="shrink-0 text-xs text-[var(--dim)]">{relTime(new Date(change.at).toISOString())}</span>
        </li>)}
    </ul>}
    {changes.length>3 && <button type="button" className="room-expand" aria-expanded={expanded}
      onClick={()=>setExpanded(!expanded)}>{expanded?"收起":"查看更多动态（最近 30 条）"}</button>}
  </section>;
}
