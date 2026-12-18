import { memo, useMemo, useRef, useEffect, useState } from "react";
import { ownerSeat, OWNER_OPTIONS } from "./workbenchOwners";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { ChatUnreadBadge, useDailyChatUnread } from "./DailyChat";
import { MemberHead, STATUS_META } from "./team";
import { displaySeats } from "./teamSeats";
import { TEAM_POLL_MS } from "./houseConfig";
import {dockRing} from "./villaInteraction";

// Own query and animation state: no member-status subscription in App.
// 点头像直接进入单聊；上滑保留真实成员详情，不派活。
export const TeamBar = memo(function TeamBar({hidden,onOpenCard,onOpenDrawer}:{
  hidden:boolean;onOpenCard:(id:string)=>void;onOpenDrawer:()=>void;
}){
  const memberStatus=useQuery({queryKey:["memberStatus"],queryFn:()=>api.getMemberStatus({}),refetchInterval:TEAM_POLL_MS,refetchIntervalInBackground:false,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const rows=memberStatus.data?.members;
  const members=useMemo(()=>displaySeats(rows??[]),[rows]);
  const cards=useQuery({queryKey:["workbenchCards"],queryFn:()=>api.listWorkbenchCards({}),enabled:!hidden,staleTime:15000,refetchOnWindowFocus:false});
  const waiting=new Set(cards.data?.cards.filter(c=>c.status==="waiting").map(c=>
    ownerSeat(c.actor) || OWNER_OPTIONS.find(o=>o.label===c.actor)?.id));
  const [hint,setHint]=useState(false);
  useEffect(()=>{
    if(hidden)return;
    try {
      if(sessionStorage.getItem("villa-swipe-hint")) return;
    } catch { return; }
    setHint(true);
    const id=window.setTimeout(()=>{
      setHint(false);
      try { sessionStorage.setItem("villa-swipe-hint","1"); } catch { /* optional */ }
    },5000);
    return ()=>{window.clearTimeout(id);setHint(false);};
  },[hidden]);
  const unread=useDailyChatUnread();
  const swipe=useRef<{x:number;y:number;id:number}|null>(null),suppress=useRef(false);
  return <div className={"villa-dock-layer"+(hidden?" villa-dock-hidden":"")} aria-hidden={hidden} inert={hidden}>
    <div className="villa-dock" role="group" aria-label="四位住户，点头像单聊，上滑查看成员详情"
      onPointerDown={e=>{if(e.isPrimary){swipe.current={id:e.pointerId,x:e.clientX,y:e.clientY};suppress.current=false;}}}
      onPointerUp={e=>{const s=swipe.current;swipe.current=null;if(s&&s.id===e.pointerId&&s.y-e.clientY>36&&Math.abs(s.x-e.clientX)<44){suppress.current=true;onOpenDrawer();}}}
      onPointerCancel={()=>{swipe.current=null;}} onKeyDown={e=>{if(e.key==="ArrowUp"){e.preventDefault();onOpenDrawer();}}}>
      {members.map(m=>{const ring=dockRing(m.status,waiting.has(m.id));return <div className="villa-avatar-wrap" key={m.id}><button type="button" className={"villa-avatar villa-avatar-"+ring} aria-label={m.name+"，"+(ring==="review"?"待验收":STATUS_META[m.status].label)+"，点开单聊"} title={m.name} onClick={()=>{if(!suppress.current)onOpenCard(m.id);suppress.current=false;}}>
        <MemberHead figure={m.animal} status={m.status} size={34}/>
      </button><ChatUnreadBadge count={unread.data?.counts.find(c=>c.channel===m.id)?.count??0}/></div>;})}
      {hint&&<small className="villa-swipe-hint">↑ 上滑头像看动态</small>}
      {!members.length&&memberStatus.isError&&<button type="button" onClick={()=>void memberStatus.refetch()} aria-label="重新读取成员状态">↻</button>}
    </div>
  </div>;
});
