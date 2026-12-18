import { Activity, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { AgendaPanel } from "./Agenda";
import { ChatUnreadBadge, DailyChat, chatLabel, useDailyChatUnread } from "./DailyChat";
import { RESIDENT_IDS } from "./galgame";
import type { RoomName } from "./houseConfig";
import { MemberHead, type Figure } from "./team";
import { TeamBar } from "./TeamBar";
import { VillaSurface } from "./VillaSheet";
import type { MemberChatId } from "./villaInteraction";
import { searchWeatherCities, type WeatherCity } from "./weather";
import { WorkbenchPanel } from "./Workbench";

const tabs = ["主页","工作台","聊天室","更多"] as const;
export type PhoneTab = typeof tabs[number];
type Channel = MemberChatId | "group" | "agenda";
type ProjectDraft = ApiResponse<typeof api,"draftWorkbenchProject">;
const figures: Record<MemberChatId,Figure> = {chii:"chick",gemini:"gemini",grok:"grok",gpt:"codex"};

function useBoard() {
  const query = useQuery({
    queryKey:["workbenchCards"],queryFn:()=>api.listWorkbenchCards({}),
    staleTime:15000,refetchOnWindowFocus:false,refetchOnReconnect:false,
  });
  const pending=(query.data?.cards ?? []).filter(c=>c.status==="waiting");
  const milestones=(query.data?.projects ?? []).filter(p=>p.milestonePendingApproval &&
    !pending.some(c=>(c.title.match(/^\[([^\]]+)\]/)?.[1]?.trim() || "粉色别墅")===p.name));
  return {query,projects:pending.length+milestones.length,meetings:query.data?.meetingCount ?? 0};
}

export function PhoneButton({onOpen}:{onOpen:()=>void}) {
  const {projects,meetings}=useBoard();
  const unread=useDailyChatUnread();
  const count=projects+meetings+(unread.data?.counts.find(c=>c.channel==="group")?.count ?? 0);
  return <button type="button" className="villa-phone-button villa-hud-circle" onClick={onOpen}
    aria-label={count?"打开手机，"+count+" 项提醒":"打开手机"}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="5" y="2" width="14" height="20" rx="3"/><path d="M10 18.5h4" strokeLinecap="round"/>
    </svg>
    <ChatUnreadBadge count={count}/>
  </button>;
}

export function ResidentVisit({member,room,onClose,onMember,onDetails}:{
  member:MemberChatId; room:RoomName; onClose:()=>void; onMember:(id:string)=>void; onDetails:()=>void;
}) {
  const unread=useDailyChatUnread();
  const count=unread.data?.counts.find(c=>c.channel===member)?.count;
  // Capture the opening state once. A read acknowledgement must not close the sheet.
  const [choice,choose]=useState<boolean | null>(null);
  useEffect(()=>{
    if(count!==undefined) choose(previous=>previous ?? count>0);
  },[count]);
  const expanded=choice ?? (count ?? 0)>0;
  const label=chatLabel(member);
  return <VillaSurface label={"和 "+label+" 聊天"} onClose={onClose} transparent>
    <button type="button" className="visit-back villa-hud-circle" aria-label="返回别墅" onClick={onClose}>‹</button>
    <TeamBar hidden={false} onOpenCard={onMember} onOpenDrawer={onDetails}/>
    <div className={"visit-panel"+(expanded?" is-open":"")}>
      <button type="button" className="visit-handle" aria-expanded={expanded} onClick={()=>choose(!expanded)}>
        {expanded?"⌄ 收起记录":"⌃ 聊天记录"}{!expanded && !!count && " · "+count+" 条未读"}
      </button>
      <DailyChat channel={member} compact={!expanded} onExpand={()=>choose(true)}
        portrait={<div className="visit-portrait"><MemberHead figure={figures[member]} size={112} status="idle"/>
          <span>{label} · {room}</span></div>}/>
    </div>
  </VillaSurface>;
}

function WeatherHeader({city,weatherText,onCity}:{
  city:WeatherCity; weatherText:string; onCity:(city:WeatherCity)=>void;
}) {
  const [now,setNow]=useState(()=>new Date());
  const [open,setOpen]=useState(false);
  const [name,setName]=useState("");
  const [term,setTerm]=useState("");
  const search=useQuery({queryKey:["weatherCities",term],queryFn:({signal})=>searchWeatherCities(term,signal),
    enabled:open && !!term,retry:false,staleTime:600000});
  useEffect(()=>{
    const id=window.setInterval(()=>setNow(new Date()),15000);
    return ()=>window.clearInterval(id);
  },[]);
  return <div className="phone-weather">
    <time>{now.toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"})}</time>
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{city.name} · {weatherText} ﹀</button>
    {open && <div className="phone-city" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setOpen(false);}}}>
      <form onSubmit={e=>{e.preventDefault();if(name.trim().length<2)return;if(term===name.trim())void search.refetch();else setTerm(name.trim());}}>
        <input type="search" aria-label="天气城市" placeholder="输入城市名" value={name}
          onChange={e=>{setName(e.target.value);setTerm("");}}/>
        <button type="submit" disabled={name.trim().length<2}>查找</button>
        <button type="button" onClick={()=>setOpen(false)}>关闭</button>
      </form>
      <small>切换实况天气，作息和时钟仍按北京时间。</small>
      {term && (search.isFetching ? <p>查找中…</p> : search.isError ? <p role="alert">暂时无法查询，请重试。</p> :
        !search.data?.length ? <p>没有找到城市，试试完整名称。</p> :
        search.data.map(item=><button type="button" key={item.latitude+","+item.longitude}
          onClick={()=>{onCity(item);setOpen(false);setName("");setTerm("");}}>{item.name} · {item.region}</button>))}
    </div>}
  </div>;
}

type PhoneProps = Parameters<typeof WeatherHeader>[0] & {
  initialTab:PhoneTab; onClose:()=>void; details:ReactNode; settings:ReactNode;
};
export function VillaPhone({initialTab,onClose,details,settings,...weather}:PhoneProps) {
  const [tab,setTab]=useState(initialTab);
  const [channel,setChannel]=useState<Channel>("group");
  const [agenda,setAgenda]=useState<{id?:string;visit:number}>({visit:0});
  const [registration,setRegistration]=useState<{draft?:ProjectDraft;visit:number}>({visit:0});
  const [step,setStep]=useState<{id:number;text:string;member:MemberChatId}>();
  const {query,projects,meetings}=useBoard();
  const unread=useDailyChatUnread();
  const count=(id:Channel)=>id==="agenda"?meetings:unread.data?.counts.find(c=>c.channel===id)?.count ?? 0;
  const messages=unread.data?.counts.reduce((n,c)=>n+c.count,0) ?? 0;
  const [visited,setVisited]=useState(()=>new Set<PhoneTab>([initialTab]));
  function visit(next:PhoneTab) {
    setVisited(old=>new Set(old).add(next));
    if(next==="工作台")setStep(undefined);
    setTab(next);
  }
  function chat(next:Channel,meetingId?:string) {
    if(next==="agenda" && meetingId) setAgenda(old=>({id:meetingId,visit:old.visit+1}));
    if(step && next!==step.member) setStep(undefined);
    setChannel(next);
    visit("聊天室");
  }
  function channelButton(id:Channel,content:ReactNode) {
    const label=id==="agenda"?"会议群":id==="group"?"普通群聊":chatLabel(id);
    return <button type="button" key={id} aria-label={label+(count(id)?"，"+count(id)+" 项提醒":"")}
      aria-pressed={channel===id} title={label} onClick={()=>chat(id)}>
      {content}<ChatUnreadBadge count={count(id)}/>
    </button>;
  }
  return <VillaSurface label="别墅手机" onClose={onClose}>
    <div className="phone-body">
      <header>
        <button type="button" className="phone-close" aria-label="收起手机，返回别墅" onClick={onClose}>‹</button>
        <WeatherHeader {...weather}/>
      </header>
      <nav aria-label="手机导航">{tabs.map(t=><button type="button" key={t} aria-pressed={t===tab}
        onClick={()=>visit(t)}>{t}<ChatUnreadBadge count={t==="工作台"?projects:t==="聊天室"?messages+meetings:0}/></button>)}</nav>
      {tab==="主页" && <div className="phone-scroll villa-sheet-content">
        <div className="phone-summary">
          <button type="button" onClick={()=>visit("工作台")}>项目待拍板 <strong>{query.data?projects:"—"}</strong> ›</button>
          <button type="button" onClick={()=>chat("agenda")}>会议待决定 <strong>{query.data?meetings:"—"}</strong> ›</button>
          {query.isError && <button type="button" onClick={()=>void query.refetch()}>提醒暂时没同步，点此重试</button>}
          {query.data?.pendingMeetings?.map(m=><button key={m.id} type="button" onClick={()=>chat("agenda",m.id)}>会议群 · {m.question} ›</button>)}
          {unread.data?.counts.filter(c=>c.count>0).map(c=><button type="button" key={c.channel}
            onClick={()=>chat(c.channel)}>{chatLabel(c.channel)} · {c.count} 条未读 ›</button>)}
        </div>
        {details}
      </div>}
      {visited.has("工作台") && <Activity mode={tab==="工作台"?"visible":"hidden"}>
        <div className="phone-scroll villa-sheet-content"><div className="villa-journal">
          <WorkbenchPanel key={registration.visit} initialDraft={registration.draft}
            onStepChat={(member,text)=>{chat(member);setStep({member,text,id:Date.now()});}}/>
        </div></div>
      </Activity>}
      {visited.has("聊天室") && <Activity mode={tab==="聊天室"?"visible":"hidden"}>
        <div className="phone-chat">
          <nav aria-label="会话列表">
            {RESIDENT_IDS.map(id=>channelButton(id,<MemberHead figure={figures[id]} size={37} status="idle"/>))}
            {channelButton("group","普通群聊")}
            {channelButton("agenda","会议群")}
            <button type="button" disabled title="暂未开放">朋友圈</button>
          </nav>
          <div className="phone-thread">
            {step && <button type="button" aria-label="返回原项目" className="round-back"
              onClick={()=>visit("工作台")}>‹ 返回原项目</button>}
            {channel!=="agenda" && <>
              <h2>{chatLabel(channel)}</h2>
              <DailyChat key={channel} channel={channel} seedDraft={step?.member===channel?step:undefined}/>
            </>}
            <Activity mode={channel==="agenda"?"visible":"hidden"}>
              <div className="phone-scroll villa-sheet-content" key={agenda.visit}>
                <AgendaPanel initialId={agenda.id} onProjectDraft={draft=>{
                  setRegistration(old=>({draft,visit:old.visit+1}));visit("工作台");
                }}/>
              </div>
            </Activity>
          </div>
        </div>
      </Activity>}
      {tab==="更多" && <div className="phone-scroll villa-sheet-content">{settings}</div>}
    </div>
  </VillaSurface>;
}
