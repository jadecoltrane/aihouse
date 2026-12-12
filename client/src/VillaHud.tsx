import {useEffect,useRef,useState} from "react";
import type {FloorView} from "./houseConfig";
import {HOLD_MS,TAP_SLOP,type DayMode} from "./villaInteraction";
const DAYS={auto:["◷","自动"],day:["☀","白天"],dusk:["◐","傍晚"],night:["☾","夜晚"]} as const;
const MODES=[["daily","日常"],["open","全敞开"],["show","观赏"]] as const;
const FLOORS=[["panorama","全景"],["f1","1F"],["f2","2F"],["f3","3F"]] as const;
export function VillaHud({dayMode,onDay,view,mode,onView,onPure}:{dayMode:DayMode;onDay:()=>void;view:FloorView;mode:"daily"|"open"|"show";onView:(v:FloorView)=>void;onPure:()=>void}){
  const [menu,setMenu]=useState(false);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null),held=useRef(false),start=useRef<{x:number;y:number}|null>(null);
  function cancel(){if(timer.current!==null)clearTimeout(timer.current);timer.current=null;start.current=null;}
  useEffect(()=>()=>{if(timer.current!==null)clearTimeout(timer.current);},[]);
  useEffect(()=>{if(!menu)return;const close=(e:PointerEvent)=>{if(!(e.target instanceof Element)||!e.target.closest(".villa-camera-area"))setMenu(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[menu]);
  return <>
    <button type="button" className="villa-hud-circle villa-day" aria-label={"昼夜光影："+DAYS[dayMode][1]+"，点击切换"} title={DAYS[dayMode][1]} onClick={onDay}>{DAYS[dayMode][0]}</button>
    <div className="villa-camera-area">
      {menu&&<div className="villa-camera-menu" aria-label="镜头设置">
        <div role="group" aria-label="房屋显示方式">{MODES.map(([id,label])=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>onView(id)}>{label}</button>)}</div>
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
