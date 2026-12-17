import { memo, useMemo, useRef } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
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
  const memberStatus=useQuery({queryKey:["memberStatus"],queryFn:()=>api.getMemberStatus({}),refetchInterval:TEAM_POLL_MS,refetchIntervalInBackground:true,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const rows=memberStatus.data?.members;
  const members=useMemo(()=>displaySeats(rows??[]),[rows]);
  // Derive gold only from a real REVIEWING project and its frozen executor.
  // The review state is currently reserved; do not fabricate it from task text.
  const reviewing=useQuery({queryKey:["roundTable"],queryFn:()=>api.listRoundTable({}),select:data=>data.projects.filter(p=>p.state==="REVIEWING").map(p=>p.id),refetchInterval:60000,enabled:!hidden,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const reviews=useQueries({queries:(reviewing.data??[]).map(id=>({queryKey:["roundProject",id],queryFn:()=>api.readRoundTable({id}),select:(data:Awaited<ReturnType<typeof api.readRoundTable>>)=>data.meta.state==="REVIEWING"?data.meta.frozen_spec?.executor??null:null,refetchInterval:60000,enabled:!hidden,refetchOnWindowFocus:false,refetchOnReconnect:false}))});
  const waiting=new Set(reviews.flatMap(r=>r.data?[r.data]:[]));
  const unread=useDailyChatUnread();
  const swipe=useRef<{x:number;y:number;id:number}|null>(null),suppress=useRef(false);
  function pending(id:string){
    return id==="gpt"?waiting.has("gpt-chat")||waiting.has("gpt-astra"):waiting.has(id);
  }
  return <div className={"villa-dock-layer"+(hidden?" villa-dock-hidden":"")} aria-hidden={hidden} inert={hidden}>
    <div className="villa-dock" role="group" aria-label="四位住户，点头像单聊，上滑查看成员详情"
      onPointerDown={e=>{if(e.isPrimary){swipe.current={id:e.pointerId,x:e.clientX,y:e.clientY};suppress.current=false;}}}
      onPointerUp={e=>{const s=swipe.current;swipe.current=null;if(s&&s.id===e.pointerId&&s.y-e.clientY>36&&Math.abs(s.x-e.clientX)<44){suppress.current=true;onOpenDrawer();}}}
      onPointerCancel={()=>{swipe.current=null;}} onKeyDown={e=>{if(e.key==="ArrowUp"){e.preventDefault();onOpenDrawer();}}}>
      {members.map(m=>{const ring=dockRing(m.status,pending(m.id));return <div className="villa-avatar-wrap" key={m.id}><button type="button" className={"villa-avatar villa-avatar-"+ring} aria-label={m.name+"，"+(ring==="review"?"待验收":STATUS_META[m.status].label)+"，点开单聊"} title={m.name} onClick={()=>{if(!suppress.current)onOpenCard(m.id);suppress.current=false;}}>
        <MemberHead figure={m.animal} status={m.status} size={34}/>
      </button><ChatUnreadBadge count={unread.data?.counts.find(c=>c.channel===m.id)?.count??0}/></div>;})}
      {!members.length&&memberStatus.isError&&<button type="button" onClick={()=>void memberStatus.refetch()} aria-label="重新读取成员状态">↻</button>}
    </div>
  </div>;
});
