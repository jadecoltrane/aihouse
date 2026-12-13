import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { MemberHead } from "./team";
import { defaultGptTarget } from "./teamSeats";
import { TEAM_POLL_MS } from "./houseConfig";
import { ChatMessage, WaitLine } from "./VillaChat";
type Task=ApiResponse<typeof api,"listDispatchTasks">["tasks"][number];
const labels:Record<Task["state"],string>={queued:"排队中",approval:"等你拍板",ready:"等执行",web_wait:"待小叽转交",starting:"正在启动",running:"执行中",web_sent:"已转交网页",stopping:"正在叫停",done:"已交差",failed:"没跑成",timeout:"超时已停",cancelled:"已取消"};
const terminal=new Set<Task["state"]>(["done","failed","timeout","cancelled"]);
export function useDispatchTasks(){
 return useQuery({queryKey:["dispatchTasks"],queryFn:()=>api.listDispatchTasks({}),refetchInterval:15000,staleTime:10000,refetchOnWindowFocus:false,refetchOnReconnect:false});
}
export function DispatchCard({memberId,taskId}:{memberId:string;taskId?:string}){
 const qc=useQueryClient();
 const status=useQuery({queryKey:["memberStatus"],queryFn:()=>api.getMemberStatus({}),refetchInterval:TEAM_POLL_MS,refetchOnWindowFocus:false,refetchOnReconnect:false});
 const tasks=useDispatchTasks();
 const combined=memberId==="gpt",rows=useMemo(()=>status.data?.members??[],[status.data]);
 const gpts=rows.filter(m=>m.id==="gpt-chat"||m.id==="gpt-astra");
 const [selected,setSelected]=useState<string|null>(null),[draft,setDraft]=useState(""),[error,setError]=useState("");
 const member=combined?gpts.find(m=>m.id===selected)??defaultGptTarget(gpts):rows.find(m=>m.id===memberId);
 const refresh=()=>qc.invalidateQueries({queryKey:["dispatchTasks"]});
 const send=useMutation({mutationFn:api.createDispatchTask,onSuccess:()=>{setDraft("");setError("");void refresh();},onError:()=>setError("没送到小叽那里，再试一次。")});
 const control=useMutation({mutationFn:api.controlDispatchTask,onSuccess:()=>{setError("");void refresh();},onError:()=>{setError("任务状态有变化，刷新后再试。");void refresh();}});
 const hasTask=!!tasks.data?.tasks.some(t=>t.id===taskId);
 useEffect(()=>{if(!taskId||!hasTask)return;document.getElementById("dispatch-"+taskId)?.scrollIntoView({block:"center",behavior:"smooth"});},[taskId,hasTask,member?.id]);
 if(!member)return <p>正在找室友…</p>;
 const records=(tasks.data?.tasks??[]).filter(t=>t.memberId===member.id);
 const busy=send.isPending||control.isPending;
 function change(t:Task,op:"approve"|"cancel"|"retry"){control.mutate({id:t.id,revision:t.revision,op});}
 function submit(){if(!member||!draft.trim()||busy)return;if(combined)setSelected(member.id);send.mutate({memberId:member.id as Task["memberId"],task:draft.trim()});}
 return <div className="villa-dispatch-content">
  <div className="flex items-center gap-3"><MemberHead figure={member.animal} status={member.status} size={42}/><div><b>{member.name}</b><p className="round-muted">{member.role} · {member.status==="working"?"正在工作":"空闲"}</p><p className="round-muted">{records[0]?"最近："+labels[records[0].state]+" · "+records[0].task:"还没有派活记录"}</p></div></div>
  {combined&&<div className="round-options">{gpts.map(m=><button key={m.id} aria-pressed={member.id===m.id} disabled={busy} onClick={()=>{setSelected(m.id);setError("");}}>{m.id==="gpt-chat"?"网页 Chat":"命令行 Astra"}</button>)}</div>}
  <p className="round-muted">Claude · 尚未入驻</p>
  <form className="flex items-center gap-2 mt-3" onSubmit={e=>{e.preventDefault();submit();}}><input className="min-w-0 flex-1 rounded-full bg-[var(--bg)] px-3 py-2" value={draft} maxLength={120} placeholder="给她派个活儿…" aria-label="任务" onChange={e=>setDraft(e.target.value)}/><button className="round-primary" disabled={busy||!draft.trim()||tasks.isError}>派活</button></form>
  {error&&<p role="alert">{error}</p>}{tasks.isError&&<p role="alert">暂时读不到任务。<button onClick={()=>void tasks.refetch()}>重试</button></p>}
  {records.filter((t,i)=>i<12||t.id===taskId||!terminal.has(t.state)).map(t=><section id={"dispatch-"+t.id} key={t.id} className="villa-task-record">
   <ChatMessage member="chii"><b>{labels[t.state]}</b><p>{t.task}</p>
    {t.state==="approval"&&<><p>{t.risk}</p><details><summary>小叽整理的任务</summary>{t.brief}</details><div className="round-options"><button disabled={busy} onClick={()=>change(t,"approve")}>同意</button><button disabled={busy} onClick={()=>change(t,"cancel")}>取消</button></div></>}
    {!terminal.has(t.state)&&t.state!=="approval"&&t.state!=="stopping"&&<button disabled={busy} onClick={()=>change(t,"cancel")}>{["running","starting","web_sent"].includes(t.state)?"叫停":"取消"}</button>}
   </ChatMessage>
   {t===records[0]&&["queued","ready","web_wait","starting"].includes(t.state)&&<WaitLine waiting since={new Date(t.updatedAt).toISOString()}/>}
   {t.result&&<ChatMessage member={t.memberId}><details><summary>{labels[t.state]} · 查看交差</summary><p>{t.result}</p></details></ChatMessage>}
   {["failed","timeout","cancelled"].includes(t.state)&&<button className="round-primary" disabled={busy} onClick={()=>change(t,"retry")}>重试</button>}
  </section>)}
 </div>;
}
