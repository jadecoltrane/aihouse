import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META, relTime, statusDotColor, type Member } from "./team";
import { TeamBar } from "./TeamBar";
import { RoomJournal } from "./RoomJournal";
import { WorkbenchPanel } from "./Workbench";
import { loadSavedCameraView } from "./cameraView";
import { Scene3D } from "./scene";
import { awakeLighting,localHour } from "./house/continuousEnvironment";
import { useShanghaiWeather, CLEAR_WEATHER, PREVIEW_WEATHER, type WeatherMode } from "./weather";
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
  "gpt-chat": ["待命，随时可开干", "安静地等指令", "整理工具中"],
  "gpt-astra": ["待命攻坚", "安静地等指令", "整理工具中"],
};

type Sheet = {kind:"member";memberId:string}|{kind:"journal"|"projects"|"detail"|"workbench"};
export function App() {
  const [sheet,setSheet]=useState<Sheet|null>(null);
  const [height,setHeight]=useState<SheetHeight>(65);
  const [pure,setPure]=useState(false);
  const [weatherMode,setWeatherMode]=useState<WeatherMode>("live");
  const {reading:shanghai,status:weatherStatus}=useShanghaiWeather();
  const weather=weatherMode==="live"?(shanghai?.mix??CLEAR_WEATHER):PREVIEW_WEATHER[weatherMode];
  const [autoPhase,setAutoPhase]=useState<DayPhase>(()=>dayPhaseFor(new Date()));
  const [asleep,setAsleep]=useState(()=>awakeLighting(localHour(new Date()))===0);
  useEffect(()=>{
    const refresh=()=>{const now=new Date();setAutoPhase(dayPhaseFor(now));setAsleep(awakeLighting(localHour(now))===0);};
    const t=window.setInterval(refresh,1000);document.addEventListener("visibilitychange",refresh);
    return()=>{window.clearInterval(t);document.removeEventListener("visibilitychange",refresh);};
  },[]);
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
  const openCard=useCallback((memberId:string)=>open({kind:"member",memberId}),[open]);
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
      void queryClient.prefetchQuery({ queryKey: ["workbenchCards"], queryFn: () => api.listWorkbenchCards({}), staleTime: 15000 });
    }, 1200);
    return () => window.clearTimeout(t);
  }, [queryClient]);
  useEffect(()=>{if(!pure)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setPure(false);};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[pure]);
  const longRead=useCallback(()=>setHeight(88),[]);
  const title=sheet?.kind==="member"?"成员状态":sheet?.kind==="journal"?"别墅手账":sheet?.kind==="projects"?"别墅议事":sheet?.kind==="workbench"?"别墅工作台":"成员状态 · 最近动态";
  return <div className={"villa-app relative h-[100dvh] overflow-hidden overscroll-none text-[var(--text)]"+(pure?" villa-pure":"")} style={{background:PHASE_LOOK[dayPhase].bg,transition:"background 0.8s ease"}}>
    <main aria-label="粉色别墅娃娃屋" className="absolute inset-0" inert={!!sheet} onDragStart={(e: DragEvent<HTMLElement>)=>e.preventDefault()}>
      <Scene3D weather={weather} autoTime={dayMode==="auto"} dayPhase={dayPhase} floorView={floorView} floorViewSignal={floorViewSignal} focusRoom={focusRoom} pure={pure} onSceneAction={onSceneAction}/>
      {!pure&&!sheet&&<div className="villa-weather" title="上海天气 · Open-Meteo">
        <select aria-label="天气模式" value={weatherMode} onChange={e=>setWeatherMode(e.target.value as WeatherMode)}>
          <option value="live">上海 · {shanghai?shanghai.label+(Number.isFinite(shanghai.temperature)?" "+Math.round(shanghai.temperature)+"°":"")+(weatherStatus==="offline"?"（缓存）":""):weatherStatus==="offline"?"暂不可用":"同步中"}</option>
          <option value="clear">晴天预览</option><option value="cloudy">阴天预览</option><option value="rain">雨天预览</option><option value="snow">雪天预览</option>
        </select>
        <small title="灯光修订 2026-12-14 · R2">Open-Meteo{dayMode==="auto"&&asleep?" · 休息模式":""}</small>
      </div>}
      {!pure&&!sheet&&<WorkbenchButton onOpen={()=>open({kind:"workbench"})}/>}
      <TeamBar hidden={pure||!!sheet} onOpenCard={openCard} onOpenDrawer={openDrawer}/>
      {!pure&&!sheet&&<VillaHud dayMode={dayMode} onDay={()=>setDayMode(nextDayMode)} view={floorView} mode={mode} onView={goFloorView} onPure={enterPure}/>}
    </main>
    {sheet&&<VillaSheet title={title} height={height} onHeight={setHeight} onClose={close}>
      {sheet.kind==="member"?<MemberSheet key={sheet.memberId} memberId={sheet.memberId} onShowAll={openDrawer}/>:sheet.kind==="detail"?<DetailDrawer/>:sheet.kind==="workbench"?<WorkbenchPanel/>:<RoomJournal key={sheet.kind} initialTab={sheet.kind} onLongRead={longRead} onTabChange={tab=>setHeight(tab==="projects"?45:65)}/>}
    </VillaSheet>}
  </div>;
}

/**
 * 工作台入口：左上角天气下面的一颗小药丸。有卡停在卡点等拍板时
 * 带数字角标；没有就安安静静写「工作台」。只看和拍板，不派活。
 */
function WorkbenchButton({ onOpen }: { onOpen: () => void }) {
  const query = useQuery({
    queryKey: ["workbenchCards"],
    queryFn: () => api.listWorkbenchCards({}),
    refetchInterval: 20000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 15000,
  });
  const waiting = (query.data?.cards ?? []).filter((c) => c.status === "waiting").length;
  return (
    <button
      type="button"
      className="villa-workbench-btn"
      aria-label={waiting > 0 ? `打开别墅工作台，有 ${waiting} 张卡等你拍板` : "打开别墅工作台"}
      onClick={onOpen}
    >
      工作台
      {waiting > 0 && <span className="villa-workbench-badge" aria-hidden="true">{waiting}</span>}
    </button>
  );
}

/**
 * 成员卡：点头像打开，只看这个成员（GPT 席位含 Chat／Astra 两位）
 * 现在在干什么。不派活——派活直接找成员本人或跟叽说，别墅里
 * 只留手账、议事和辩论。打开才挂载，数据走轻量状态查询。
 */
function MemberSheet({ memberId, onShowAll }: { memberId: string; onShowAll: () => void }) {
  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    refetchInterval: TEAM_POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const members = memberStatus.data?.members ?? [];
  const idleCardLine = useIdleCardLines(members);
  const shown =
    memberId === "gpt"
      ? members.filter((m) => m.id === "gpt-chat" || m.id === "gpt-astra")
      : members.filter((m) => m.id === memberId);
  return (
    <div className="villa-detail-content">
      {memberStatus.isPending ? (
        <p className="px-1 text-sm text-[var(--dim)]">正在找室友…</p>
      ) : shown.length === 0 ? (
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
      <p className="mt-3 px-1 text-sm text-[var(--dim)]">
        要派活儿不用在这里点——直接去找他们，或者跟叽说一声就行。
      </p>
      <button
        type="button"
        className="mt-2 w-full rounded-full bg-[var(--bg)] px-3 py-2 text-sm font-bold"
        onClick={onShowAll}
      >
        看全员状态 · 最近动态
      </button>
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
