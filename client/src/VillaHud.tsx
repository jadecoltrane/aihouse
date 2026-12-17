import {useEffect,useState,type ReactNode} from "react";
import { ChatUnreadBadge, useDailyChatUnread } from "./DailyChat";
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
const DAYS={auto:"自动",morning:"清晨",day:"正午",dusk:"傍晚",night:"夜晚"} as const;
const MODES=[["daily","日常"],["open","全敞开"],["show","观赏"]] as const;
const FLOORS=[["panorama","全景"],["f1","1F"],["f2","2F"],["f3","3F"]] as const;
const WEATHERS=[["live","实况"],["clear","晴天"],["cloudy","阴天"],["rain","雨天"],["snow","雪天"]] as const;
/** 右下「更多」：镜头/楼层、昼夜、天气预览、隐藏界面都收在这里，
 *  主界面右上不再放任何按钮。 */
export function VillaHud({workbenchEntry,onGroupChat,dayMode,onDay,view,mode,onView,onPure,weatherMode,onWeatherMode,onHouse}:{workbenchEntry:ReactNode;onGroupChat:()=>void;dayMode:DayMode;onDay:()=>void;view:FloorView;mode:"daily"|"open"|"show";onView:(v:FloorView)=>void;onPure:()=>void;weatherMode:WeatherMode;onWeatherMode:(m:WeatherMode)=>void;onHouse:()=>void}){
  const [menu,setMenu]=useState(false);
  const unread=useDailyChatUnread();
  useEffect(()=>{if(!menu)return;const close=(e:PointerEvent)=>{if(!(e.target instanceof Element)||!e.target.closest(".villa-camera-area"))setMenu(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[menu]);
  return <div className="villa-camera-area">
    {menu&&<div className="villa-camera-menu" aria-label="更多设置">
      <div className="villa-menu-row"><span className="villa-menu-label">镜头</span><div role="group" aria-label="房屋显示方式">{MODES.map(([id,label])=><button key={id} type="button" aria-pressed={view!=="coast"&&mode===id} onClick={()=>onView(id)}>{label}</button>)}<button type="button" aria-pressed={view==="coast"} onClick={()=>{onView("coast");setMenu(false);}}>海滨全景</button></div></div>
      <div className="villa-menu-row"><span className="villa-menu-label">楼层</span><div role="group" aria-label="楼层">{FLOORS.map(([id,label])=><button key={id} type="button" aria-pressed={id==="panorama"?view==="daily"||view==="open"||view==="show":view===id} onClick={()=>{onView(id==="panorama"?mode:id);setMenu(false);}}>{label}</button>)}</div></div>
      <div className="villa-menu-row"><span className="villa-menu-label">昼夜</span><button type="button" className="villa-menu-cycle" aria-label={"昼夜光影："+DAYS[dayMode]+"，点击切换下一个"} onClick={onDay}>{DAY_ICONS[dayMode]}{DAYS[dayMode]}</button></div>
      <div className="villa-menu-row"><span className="villa-menu-label">天气</span><div role="group" aria-label="天气预览">{WEATHERS.map(([id,label])=><button key={id} type="button" aria-pressed={weatherMode===id} onClick={()=>onWeatherMode(id)}>{label}</button>)}</div></div>
      <button type="button" className="villa-menu-pure" onClick={()=>{setMenu(false);onHouse();}}>屋规 · 共同记忆</button>
      <button type="button" className="villa-menu-pure" onClick={()=>{setMenu(false);onPure();}}>隐藏界面 · 纯净观赏</button>
    </div>}
    <nav className="villa-primary-nav" aria-label="别墅主入口">{workbenchEntry}<button type="button" className="villa-more-btn" onClick={onGroupChat}>群聊<ChatUnreadBadge count={unread.data?.counts.find(c=>c.channel==="group")?.count??0}/></button><button type="button" className="villa-more-btn" aria-label="更多：镜头、昼夜、天气、屋规和隐藏界面" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>更多</button></nav>
  </div>;
}
