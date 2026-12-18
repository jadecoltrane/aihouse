import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {useEffect, useState, type ReactNode} from "react";
import { loadDockReadings, measureDock, saveDockReading, type DockReading } from "./dockProbe";
import type {FloorView} from "./houseConfig";
import type {DayMode} from "./villaInteraction";
import type {WeatherMode} from "./weather";
// Rounded, filled icons sit in the same color family as the settings chips.
const DAY_ICONS={
  auto:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".24"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  day:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2.5v2m0 15v2m-9.5-9.5h2m15 0h2M5.4 5.4l1.4 1.4m10.4 10.4 1.4 1.4m0-13.2-1.4 1.4M6.8 17.2l-1.4 1.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".72"/></svg>,
  night:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20.8 14.2c-1 4.4-4.2 7-8.1 7A8.6 8.6 0 0 1 11 4.1a6.8 6.8 0 0 0 9.8 10.1z" fill="currentColor"/></svg>,
} as const;
const DAY_OPTIONS=[["auto","自动"],["day","白天"],["night","夜晚"]] as const satisfies ReadonlyArray<readonly [DayMode,string]>;
const MODES=[["daily","日常"],["open","全敞开"],["show","观赏"],["coast","海滨全景"]] as const;
const WEATHERS=[["live","实况"],["clear","晴天"],["cloudy","阴天"],["rain","雨天"],["snow","雪天"]] as const;
/** 临时探针：测宿主 Dock 在本入口的信号（safe-area / 高度 / 宿主占位），
 *  读数存本机供侧边栏与底栏两个入口对比，定案后连同 dockProbe.ts 删除。 */
function DockProbe(){
  const [current,setCurrent]=useState<DockReading|null>(null);
  const [readings,setReadings]=useState<DockReading[]>(loadDockReadings);
  const run=()=>{ const r=measureDock(); setCurrent(r); setReadings(saveDockReading(r)); };
  useEffect(()=>{ run(); },[]);
  const line=(r:DockReading)=>`safe ${r.safeBottom} · innerH ${r.innerHeight} · visualH ${r.visualHeight} · screen ${r.screenWidth}×${r.screenHeight} · tabInset ${r.tabInset} · 根padding ${r.rootPadBottom}`;
  return <details>
    <summary className="villa-menu-house">Dock 探针（临时）</summary>
    <div className="villa-dock-probe">
      {current ? <>
        <p>本入口（{current.entry}）：{line(current)}</p>
        <p>{current.verdict}</p>
      </> : <p>测量中…</p>}
      <button type="button" onClick={run}>重新测量</button>
      {readings.length>0 && <ul>{readings.map((r,i)=><li key={i}>{r.at} · {r.entry} · {line(r)}</li>)}</ul>}
      <p>请分别从侧边栏入口和底部 Dock 入口各打开一次这里，把两组数告诉叽，对比后才能定是哪种情况。</p>
    </div>
  </details>;
}

/** 手机「更多」中的常驻设置。 */
export function VillaHud({dayMode,onDayMode,view,onView,weatherMode,onWeatherMode,house}:{
  dayMode:DayMode; onDayMode:(m:DayMode)=>void; view:FloorView;
  onView:(v:"daily"|"open"|"show"|"coast")=>void;
  weatherMode:WeatherMode; onWeatherMode:(m:WeatherMode)=>void; house:ReactNode;
}){
  const schedule = useQuery({queryKey:["dailyChatScheduleStatus"],queryFn:()=>api.dailyChatScheduleStatus({}),staleTime:60000});
  return <div className="villa-camera-menu" aria-label="更多设置">
        <div className="villa-menu-row"><span className="villa-menu-label">镜头</span><div role="group" aria-label="房屋显示方式">{MODES.map(([id,label])=><button key={id} type="button" aria-pressed={view===id} onClick={()=>onView(id)}>{label}</button>)}</div></div>
        <div className="villa-menu-row"><span className="villa-menu-label">昼夜</span><div role="group" aria-label="昼夜光影">{DAY_OPTIONS.map(([id,label])=>{const selected=id==="auto"?dayMode==="auto":id==="night"?dayMode==="night":dayMode!=="auto"&&dayMode!=="night";return <button key={id} type="button" aria-pressed={selected} onClick={()=>onDayMode(id)}>{DAY_ICONS[id]}{label}</button>;})}</div></div>
        <div className="villa-menu-row"><span className="villa-menu-label">天气</span><div role="group" aria-label="天气预览">{WEATHERS.map(([id,label])=><button key={id} type="button" aria-pressed={weatherMode===id} onClick={()=>onWeatherMode(id)}>{label}</button>)}</div></div>
        <details><summary className="villa-menu-house">屋规 · 共同记忆</summary>{house}</details>
        <DockProbe/>
        <small className="villa-schedule">{schedule.isError ? "定时记录暂时不可用" : !schedule.data ? "读取定时记录…" :
          schedule.data.lastSuccessMs ? "最近定时检查 " + new Date(schedule.data.lastSuccessMs).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}) : "尚无定时检查记录"}</small>
  </div>;
}
