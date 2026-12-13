import {useEffect,useRef,useState} from "react";
import type {FloorView} from "./houseConfig";
import {HOLD_MS,TAP_SLOP,type DayMode} from "./villaInteraction";
// 昼夜图标用手绘 SVG 而不是 ◷/☀/◐/☾ 文字符号：符号字形在各家字体里
// 基线和重心不一致，看着就是歪的；SVG 按 viewBox 居中，永远正。
const DAY_ICONS={
  auto:<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/></svg>,
  morning:<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 17h16M7 17a5 5 0 0 1 10 0M12 6v3M6.2 10.2l2 2M17.8 10.2l-2 2"/></svg>,
  day:<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/></svg>,
  dusk:<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/></svg>,
  night:<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>,
} as const;
const DAYS={auto:"自动",morning:"清晨",day:"正午",dusk:"傍晚",night:"夜晚"} as const;
const MODES=[["daily","日常"],["open","全敞开"],["show","观赏"]] as const;
const FLOORS=[["panorama","全景"],["f1","1F"],["f2","2F"],["f3","3F"]] as const;
export function VillaHud({dayMode,onDay,view,mode,onView,onPure}:{dayMode:DayMode;onDay:()=>void;view:FloorView;mode:"daily"|"open"|"show";onView:(v:FloorView)=>void;onPure:()=>void}){
  const [menu,setMenu]=useState(false);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null),held=useRef(false),start=useRef<{x:number;y:number}|null>(null);
  function cancel(){if(timer.current!==null)clearTimeout(timer.current);timer.current=null;start.current=null;}
  useEffect(()=>()=>{if(timer.current!==null)clearTimeout(timer.current);},[]);
  useEffect(()=>{if(!menu)return;const close=(e:PointerEvent)=>{if(!(e.target instanceof Element)||!e.target.closest(".villa-camera-area"))setMenu(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[menu]);
  return <>
    <button type="button" className="villa-hud-circle villa-day" aria-label={"昼夜光影："+DAYS[dayMode]+"，点击切换"} title={DAYS[dayMode]} onClick={onDay}>{DAY_ICONS[dayMode]}</button>
    <div className="villa-camera-area">
      {menu&&<div className="villa-camera-menu" aria-label="镜头设置">
        <div role="group" aria-label="房屋显示方式">{MODES.map(([id,label])=><button key={id} type="button" aria-pressed={view!=="coast"&&mode===id} onClick={()=>onView(id)}>{label}</button>)}<button type="button" aria-pressed={view==="coast"} onClick={()=>{onView("coast");setMenu(false);}}>海滨全景</button></div>
        <div role="group" aria-label="楼层">{FLOORS.map(([id,label])=><button key={id} type="button" aria-pressed={id==="panorama"?view==="daily"||view==="open"||view==="show":view===id} onClick={()=>{onView(id==="panorama"?mode:id);setMenu(false);}}>{label}</button>)}</div>
      </div>}
      <button type="button" className="villa-hud-circle villa-camera" aria-label="镜头设置，长按进入纯净观赏" aria-expanded={menu} title="镜头 · 长按纯净观赏"
        onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;held.current=false;start.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);timer.current=setTimeout(()=>{held.current=true;setMenu(false);onPure();},HOLD_MS);}}
        onPointerMove={e=>{if(start.current&&Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>TAP_SLOP){held.current=true;cancel();}}}
        onPointerUp={cancel} onPointerCancel={()=>{held.current=true;cancel();}} onLostPointerCapture={cancel}
        onContextMenu={e=>e.preventDefault()} onClick={e=>{if(e.detail!==0&&held.current){held.current=false;return;}setMenu(v=>!v);}}
        onKeyDown={e=>{if(e.key==="Escape")setMenu(false);if(e.key==="Enter"&&e.shiftKey){e.preventDefault();onPure();}}}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4v13H4z" strokeLinejoin="round"/><circle cx="12" cy="13" r="4"/></svg>
      </button>
    </div>
  </>;
}
