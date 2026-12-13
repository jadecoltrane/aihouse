import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { MemberHead, STATUS_META } from "./team";
import { displaySeats } from "./teamSeats";
import { TEAM_POLL_MS } from "./houseConfig";
import {useDispatchTasks} from "./DispatchCard";
import type {ApiResponse} from "./api";
import {dockRing,newActivity} from "./villaInteraction";

// Own query and animation state: no member-status subscription in App.
export const TeamBar = memo(function TeamBar({hidden,onOpenCard,onOpenDrawer}:{
  hidden:boolean;onOpenCard:(id:string,taskId?:string)=>void;onOpenDrawer:()=>void;
}){
  const memberStatus=useQuery({queryKey:["memberStatus"],queryFn:()=>api.getMemberStatus({}),refetchInterval:TEAM_POLL_MS,refetchIntervalInBackground:true,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const rows=memberStatus.data?.members;
  const members=useMemo(()=>displaySeats(rows??[]),[rows]);
  // Derive gold only from a real REVIEWING project and its frozen executor.
  // The review state is currently reserved; do not fabricate it from task text.
  const reviewing=useQuery({queryKey:["roundTable"],queryFn:()=>api.listRoundTable({}),select:data=>data.projects.filter(p=>p.state==="REVIEWING").map(p=>p.id),refetchInterval:60000,enabled:!hidden,refetchOnWindowFocus:false,refetchOnReconnect:false});
  const reviews=useQueries({queries:(reviewing.data??[]).map(id=>({queryKey:["roundProject",id],queryFn:()=>api.readRoundTable({id}),select:(data:Awaited<ReturnType<typeof api.readRoundTable>>)=>data.meta.state==="REVIEWING"?data.meta.frozen_spec?.executor??null:null,refetchInterval:60000,enabled:!hidden,refetchOnWindowFocus:false,refetchOnReconnect:false}))});
  const waiting=new Set(reviews.flatMap(r=>r.data?[r.data]:[]));
  const tasks=useDispatchTasks();
  const pendingTasks=tasks.data?.tasks??[];
  const latest=memberStatus.data?.latestActivity??null;
  const seen=useRef<number|null>(null);
  const [notice,setNotice]=useState<{id:number;member_name:string;text:string}|null>(null);
  const timeout=useRef<ReturnType<typeof setTimeout>|null>(null);
  const taskSeen=useRef<Map<string,string>|null>(null);
  const [taskNotice,setTaskNotice]=useState<{id:string;memberId:string;speaker:string;text:string}|null>(null);
  const taskTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const swipe=useRef<{x:number;y:number;id:number}|null>(null),suppress=useRef(false);
  useEffect(()=>{
    if(!latest)return;
    const fresh=newActivity(seen.current,latest.id);
    if(seen.current===null||latest.id>seen.current)seen.current=latest.id;
    if(!fresh||latest.text.includes("别墅派活 T-"))return;
    if(timeout.current!==null)clearTimeout(timeout.current);
    setNotice(latest);timeout.current=setTimeout(()=>setNotice(null),7000);
  },[latest]);
  useEffect(()=>{
    if(!tasks.data)return;
    const list=tasks.data.tasks,previous=taskSeen.current;
    taskSeen.current=new Map(list.map(t=>[t.id,t.state]));
    if(!previous)return;
    type Task=ApiResponse<typeof api,"listDispatchTasks">["tasks"][number];
    const lines:Partial<Record<Task["state"],string>>={queued:"收到啦，我先看看",approval:"这件事需要你拍板",web_wait:"等我转交给网页 GPT",done:"做好啦，来看结果",failed:"这次没跑成",timeout:"等太久了，已经停下",cancelled:"已经取消"};
    const fresh=list.filter(t=>previous.get(t.id)!==t.state&&lines[t.state]).sort((a,b)=>b.updatedAt-a.updatedAt)[0];
    if(!fresh)return;
    const speaker=["queued","approval","web_wait","cancelled"].includes(fresh.state)?"chii":fresh.memberId;
    const text=lines[fresh.state]!;
    if(taskTimer.current!==null)clearTimeout(taskTimer.current);
    setNotice(null);
    setTaskNotice({id:fresh.id,memberId:fresh.memberId,speaker,text});
    window.dispatchEvent(new CustomEvent("villa:task-notice",{detail:{memberId:speaker,text,open:()=>{setTaskNotice(null);onOpenCard(fresh.memberId,fresh.id);}}}));
    taskTimer.current=setTimeout(()=>setTaskNotice(null),7000);
  },[tasks.data,onOpenCard]);
  useEffect(()=>()=>{if(timeout.current!==null)clearTimeout(timeout.current);if(taskTimer.current!==null)clearTimeout(taskTimer.current);},[]);
  function pending(id:string){
    return id==="gpt"?waiting.has("gpt-chat")||waiting.has("gpt-astra"):waiting.has(id);
  }
  return <div className={"villa-dock-layer"+(hidden?" villa-dock-hidden":"")} aria-hidden={hidden} inert={hidden}>
    {!taskNotice&&notice&&<button key={notice.id} type="button" className="villa-activity-toast" onClick={onOpenDrawer} aria-label="查看最近动态"><span>{Array.from(notice.member_name+" "+notice.text).slice(0,20).join("")}</span></button>}
    <div className="villa-dock" role="group" aria-label="成员 Dock，点头像派活，上滑查看成员详情"
      onPointerDown={e=>{if(e.isPrimary){swipe.current={id:e.pointerId,x:e.clientX,y:e.clientY};suppress.current=false;}}}
      onPointerUp={e=>{const s=swipe.current;swipe.current=null;if(s&&s.id===e.pointerId&&s.y-e.clientY>36&&Math.abs(s.x-e.clientX)<44){suppress.current=true;onOpenDrawer();}}}
      onPointerCancel={()=>{swipe.current=null;}} onKeyDown={e=>{if(e.key==="ArrowUp"){e.preventDefault();onOpenDrawer();}}}>
      {members.map(m=>{const bubble=taskNotice&&(taskNotice.speaker===m.id||(m.id==="gpt"&&taskNotice.speaker.startsWith("gpt-")))?taskNotice:null;const queued=pendingTasks.some(t=>["queued","approval","ready","web_wait","starting"].includes(t.state)&&(t.state==="queued"||t.state==="approval"||t.state==="web_wait"?m.id==="chii":m.id==="gpt"?t.memberId.startsWith("gpt-"):t.memberId===m.id));const ring=dockRing(m.status,pending(m.id));return <div className="villa-avatar-wrap" key={m.id}>{bubble&&<button type="button" key={bubble.id} className="villa-dock-task-bubble" onClick={()=>{onOpenCard(bubble.memberId,bubble.id);setTaskNotice(null);}}>{bubble.text}</button>}<button type="button" className={"villa-avatar villa-avatar-"+ring+(queued&&ring==="idle"?" villa-avatar-queued":"")} aria-label={m.name+"，"+(ring==="review"?"待验收":STATUS_META[m.status].label)+"，点开派活"} title={m.name} onClick={()=>{if(!suppress.current)onOpenCard(m.id);suppress.current=false;}}>
        <MemberHead figure={m.animal} status={m.status} size={34}/>
      </button></div>;})}
      {!members.length&&memberStatus.isError&&<button type="button" onClick={()=>void memberStatus.refetch()} aria-label="重新读取成员状态">↻</button>}
    </div>
  </div>;
});
