import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { DayMode } from "./villaInteraction";
import type { WeatherMode } from "./weather";
// Rounded, filled icons sit in the same color family as the settings chips.
const DAY_ICONS={
  auto:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".24"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  morning:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 17a7 7 0 0 1 14 0Z" fill="currentColor" opacity=".55"/><path d="M12 4v2.4M4.6 8.6l1.7 1.7m13.1-1.7-1.7 1.7M3 20.5h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>,
  day:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2.5v2m0 15v2m-9.5-9.5h2m15 0h2M5.4 5.4l1.4 1.4m10.4 10.4 1.4 1.4m0-13.2-1.4 1.4M6.8 17.2l-1.4 1.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".72"/></svg>,
  dusk:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 17a7 7 0 0 1 14 0Z" fill="currentColor"/><path d="M12 4v2.4M4.6 8.6l1.7 1.7m13.1-1.7-1.7 1.7M3 20.5h18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".72"/></svg>,
  night:<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20.8 14.2c-1 4.4-4.2 7-8.1 7A8.6 8.6 0 0 1 11 4.1a6.8 6.8 0 0 0 9.8 10.1z" fill="currentColor"/></svg>,
} as const;
const DAY_OPTIONS=[["auto","自动"],["morning","清晨"],["day","中午"],["dusk","傍晚"],["night","夜晚"]] as const satisfies ReadonlyArray<readonly [DayMode,string]>;
const WEATHERS=[["live","实况"],["clear","晴天"],["cloudy","阴天"],["rain","雨天"],["snow","雪天"]] as const;
/** 手机「更多」中的常驻设置。 */
export function VillaHud({dayMode,onDayMode,weatherMode,onWeatherMode}:{
  dayMode:DayMode; onDayMode:(m:DayMode)=>void;
  weatherMode:WeatherMode; onWeatherMode:(m:WeatherMode)=>void;
}){
  const schedule = useQuery({queryKey:["dailyChatScheduleStatus"],queryFn:()=>api.dailyChatScheduleStatus({}),staleTime:60000});
  return <div className="villa-camera-menu" aria-label="更多设置">
        <div className="villa-menu-row"><span className="villa-menu-label">昼夜</span><div role="group" aria-label="昼夜光影">{DAY_OPTIONS.map(([id,label])=><button key={id} type="button" aria-pressed={dayMode===id} onClick={()=>onDayMode(id)}>{DAY_ICONS[id]}{label}</button>)}</div></div>
        <div className="villa-menu-row"><span className="villa-menu-label">天气</span><div role="group" aria-label="天气预览">{WEATHERS.map(([id,label])=><button key={id} type="button" aria-pressed={weatherMode===id} onClick={()=>onWeatherMode(id)}>{label}</button>)}</div></div>
        <small className="villa-schedule">{schedule.isError
          ? <>定时记录暂时不可用 <button type="button" onClick={() => void schedule.refetch()}>重试</button></>
          : !schedule.data ? "读取定时记录…"
          : schedule.data.lastSuccessMs
            ? "最近定时检查 " + new Date(schedule.data.lastSuccessMs).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})
              + (schedule.data.now - schedule.data.lastSuccessMs > 3 * 3600000 ? "（已超过 3 小时，定时可能没在跑）" : "")
            : "尚无定时检查记录"}</small>
  </div>;
}
