import { memo, useMemo, useRef, useEffect, useState } from "react";
import { ownerSeat, OWNER_OPTIONS } from "./workbenchOwners";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { ChatUnreadBadge, useDailyChatUnread } from "./DailyChat";
import { MemberHead, STATUS_META } from "./team";
import { displaySeats } from "./teamSeats";
import { TEAM_POLL_MS } from "./houseConfig";
import {dockRing} from "./villaInteraction";

// Both surfaces share one reminder cache. While the workbench is visible,
// subscribe to its full query so decisions update the badges immediately.
export function useBoard(enabled = true, full = false) {
  const query = useQuery({
    queryKey: full ? ["workbenchCards"] : ["workbenchCards","summary"],
    queryFn: () => api.listWorkbenchCards(full ? {} : {summary:true}),
    enabled, staleTime:15000, refetchOnWindowFocus:false, refetchOnReconnect:false,
  });
  return {query,projects:query.data?.pendingCount ?? 0,meetings:query.data?.meetingCount ?? 0};
}

export function useMemberStatus(enabled = true) {
  return useQuery({
    queryKey:["memberStatus"], queryFn:()=>api.getMemberStatus({}), enabled,
    refetchInterval:TEAM_POLL_MS, refetchIntervalInBackground:false,
    refetchOnWindowFocus:false, refetchOnReconnect:false, staleTime:5000,
  });
}

// 点头像直接进入单聊；上滑保留真实成员详情，不派活。
export const TeamBar = memo(function TeamBar({hidden,onOpenCard,onOpenDrawer,visit}:{
  visit?:boolean;hidden:boolean;onOpenCard:(id:string)=>void;onOpenDrawer:()=>void;
}){
  const memberStatus=useMemberStatus(!hidden);
  const rows=memberStatus.data?.members;
  const members=useMemo(()=>displaySeats(rows??[]),[rows]);
  const {query:cards}=useBoard(!hidden);
  const waiting=new Set(cards.data?.waitingActors.map(actor =>
    ownerSeat(actor) || OWNER_OPTIONS.find(o=>o.label===actor)?.id));
  const [hint,setHint]=useState(false);
  useEffect(()=>{
    if(hidden || visit)return;
    try {
      if(sessionStorage.getItem("villa-swipe-hint")) return;
    } catch { return; }
    setHint(true);
    const id=window.setTimeout(()=>{
      setHint(false);
      try { sessionStorage.setItem("villa-swipe-hint","1"); } catch { /* optional */ }
    },5000);
    return ()=>{window.clearTimeout(id);setHint(false);};
  },[hidden,visit]);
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
      {hint&&<small className="villa-swipe-hint">点人物聊天 · 上滑头像看动态<br/>双击楼层进入 · 双击屋外返回</small>}
      {!members.length&&memberStatus.isError&&<button type="button" onClick={()=>void memberStatus.refetch()} aria-label="重新读取成员状态">↻</button>}
    </div>
  </div>;
});
