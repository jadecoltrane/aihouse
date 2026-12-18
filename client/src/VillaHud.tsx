import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {type ReactNode} from "react";
import type {FloorView} from "./houseConfig";
import type {DayMode} from "./villaInteraction";
import type {WeatherMode} from "./weather";
// 昼夜图标用手绘 SVG 而不是 ◷/☀/◐/☾ 文字符号：符号字形在各家字体里
// 基线和重心不一致，看着就是歪的；SVG 按 viewBox 居中，永远正。
const DAY_ICONS={
  auto:<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/></svg>,
  morning:<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 17h16M7 17a5 5 0 0 1 10 0M12 6v3M6.2 10.2l2 2M17.8 10.2l-2 2"/></svg>,
  day:<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/></svg>,
  dusk:<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/></svg>,
  night:<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>,
} as const;
const DAY_OPTIONS=[["auto","自动"],["day","白天"],["night","夜晚"]] as const satisfies ReadonlyArray<readonly [DayMode,string]>;
const MODES=[["daily","日常"],["open","全敞开"],["show","观赏"]] as const;
const WEATHERS=[["live","实况"],["clear","晴天"],["cloudy","阴天"],["rain","雨天"],["snow","雪天"]] as const;
/** 手机「更多」中的常驻设置。 */
export function VillaHud({dayMode,onDayMode,view,onView,weatherMode,onWeatherMode,house}:{
  dayMode:DayMode; onDayMode:(m:DayMode)=>void; view:FloorView;
  onView:(v:"daily"|"open"|"show"|"coast")=>void;
  weatherMode:WeatherMode; onWeatherMode:(m:WeatherMode)=>void; house:ReactNode;
}){
  const schedule = useQuery({queryKey:["dailyChatScheduleStatus"],queryFn:()=>api.dailyChatScheduleStatus({}),staleTime:60000});
  return <div className="villa-camera-menu" aria-label="更多设置">
        <div className="villa-menu-row"><span className="villa-menu-label">镜头</span><div role="group" aria-label="房屋显示方式">{MODES.map(([id,label])=><button key={id} type="button" aria-pressed={view===id} onClick={()=>onView(id)}>{label}</button>)}<button type="button" aria-pressed={view==="coast"} onClick={()=>{onView("coast");}}>海滨全景</button></div></div>
        <div className="villa-menu-row"><span className="villa-menu-label">昼夜</span><div role="group" aria-label="昼夜光影">{DAY_OPTIONS.map(([id,label])=>{const selected=id==="auto"?dayMode==="auto":id==="night"?dayMode==="night":dayMode!=="auto"&&dayMode!=="night";return <button key={id} type="button" aria-pressed={selected} onClick={()=>onDayMode(id)}>{DAY_ICONS[id]}{label}</button>;})}</div></div>
        <div className="villa-menu-row"><span className="villa-menu-label">天气</span><div role="group" aria-label="天气预览">{WEATHERS.map(([id,label])=><button key={id} type="button" aria-pressed={weatherMode===id} onClick={()=>onWeatherMode(id)}>{label}</button>)}</div></div>
        <details><summary className="villa-menu-house">屋规 · 共同记忆</summary>{house}</details>
        <small className="villa-schedule">{schedule.isError ? "定时记录暂时不可用" : !schedule.data ? "读取定时记录…" :
          schedule.data.lastSuccessMs ? "最近定时检查 " + new Date(schedule.data.lastSuccessMs).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}) : "尚无定时检查记录"}</small>
  </div>;
}
