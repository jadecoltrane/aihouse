import { Activity, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { AgendaPanel } from "./Agenda";
import { ChatUnreadBadge, DailyChat, chatLabel, useDailyChatUnread } from "./DailyChat";
import { RESIDENT_IDS } from "./galgame";
import type { DayPhase, RoomName } from "./houseConfig";
import { MemberHead, type Figure } from "./team";
import { TeamBar, useBoard } from "./TeamBar";
import { VillaSurface } from "./VillaSheet";
import type { MemberChatId } from "./villaInteraction";
import { searchWeatherCities, type WeatherCity, type WeatherMix } from "./weather";
import { WorkbenchPanel } from "./Workbench";

const tabs = ["主页","工作台","聊天室"] as const;
// 「更多」不再占页签（Jade 2026-12-21）：天气右边一个图标进入。
export type PhoneTab = typeof tabs[number] | "更多";
type Channel = MemberChatId | "group" | "agenda";
type ProjectDraft = ApiResponse<typeof api,"draftWorkbenchProject">;
const figures: Record<MemberChatId,Figure> = {chii:"chick",gemini:"gemini",grok:"grok",gpt:"codex"};

/** 会议群/朋友圈的圆形头像式图标，与成员头像同尺寸（31px 圆盘）。 */
function ChannelIcon({kind}:{kind:"meeting"|"moments"}) {
  return <span className="phone-channel-icon" aria-hidden="true">
    {kind==="meeting"
      ? <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v3M8.5 21h7M7.5 12.5v-3M12 12.5V8M16.5 12.5v-4.5"/></svg>
      : <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h2.5l2-2.5h7L17.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.2"/></svg>}
  </span>;
}

export function PhoneButton({onOpen}:{onOpen:()=>void}) {
  const {projects,meetings}=useBoard();
  const unread=useDailyChatUnread();
  const count=projects+meetings+(unread.data?.counts.reduce((n,c)=>n+c.count,0) ?? 0);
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
    <div className="visit-portrait">
      <MemberHead figure={figures[member]} size={30} status="idle"/>
      <span>{label} · {room}</span>
    </div>
    <div className={"visit-panel"+(expanded?" is-open":"")}>
      <button type="button" className="visit-handle" aria-expanded={expanded} onClick={()=>choose(!expanded)}>
        {expanded?"⌄ 收起记录":"⌃ 聊天记录"}{!expanded && !!count && " · "+count+" 条未读"}
      </button>
      <DailyChat channel={member} compact={!expanded} onExpand={()=>choose(true)}/>
    </div>
  </VillaSurface>;
}

function WeatherHeader({city,weatherText,onCity}:{
  city:WeatherCity; weatherText:string; onCity:(city:WeatherCity)=>void;
}) {
  const [open,setOpen]=useState(false);
  const [name,setName]=useState("");
  const [term,setTerm]=useState("");
  const search=useQuery({queryKey:["weatherCities",term],queryFn:({signal})=>searchWeatherCities(term,signal),
    enabled:open && !!term,retry:false,staleTime:600000});
  return <div className="phone-weather">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{city.name} · {weatherText} ﹀</button>
    {open && <><div className="avatar-menu-backdrop" onClick={()=>setOpen(false)} />
    <div className="phone-city" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setOpen(false);}}}>
      <form onSubmit={e=>{e.preventDefault();if(name.trim().length<2)return;if(term===name.trim())void search.refetch();else setTerm(name.trim());}}>
        <input type="search" aria-label="天气城市" placeholder="输入城市名" value={name}
          onChange={e=>{setName(e.target.value);setTerm("");}}/>
        <button type="submit" disabled={name.trim().length<2}>查找</button>
        <button type="button" onClick={()=>setOpen(false)}>关闭</button>
      </form>
        {term && (search.isFetching ? <p>查找中…</p> : search.isError ? <p role="alert">暂时无法查询，请重试。</p> :
        !search.data?.length ? <p>没有找到城市，试试完整名称。</p> :
        search.data.map(item=><button type="button" key={item.latitude+","+item.longitude}
          onClick={()=>{onCity(item);setOpen(false);setName("");setTerm("");}}>{item.name} · {item.region}</button>))}
      <p>天气来自 Open-Meteo，只发送城市坐标查询。</p>
    </div></>}
  </div>;
}

function HousePreview({phase,weather,onOpen}:{phase:DayPhase;weather:WeatherMix;onOpen:()=>void}) {
  const mood = weather.snow>.05 ? "snow" : weather.rain>.05 ? "rain" : "clear";
  return <button type="button" className="phone-house" data-phase={phase} data-mood={mood}
    aria-label="回到别墅实景" onClick={onOpen}>
    <svg className="phone-house-art" viewBox="0 0 480 270" aria-hidden="true">
      <rect width="480" height="270" fill="var(--house-sky)"/>
      <circle cx="363" cy="56" r="26" fill="var(--house-sun)"/>
      <path d="M0 175Q130 144 258 176T480 158V270H0Z" fill="var(--house-sea)"/>
      <path d="M0 223Q103 188 232 211T480 206V270H0Z" fill="var(--house-garden)"/>
      <ellipse cx="281" cy="230" rx="95" ry="14" fill="var(--house-sea)" opacity=".35"/>
      <path d="M198 226V133H352V226Z" fill="#f2bfca"/>
      <path d="M180 137l95-66 93 66z" fill="#b76f85"/>
      <path d="M201 142h148M202 182h146" stroke="#fff5ef" strokeWidth="5" strokeLinecap="round"/>
      <path d="M213 224V190Q213 176 228 176T243 190V224ZM256 166V140Q256 125 275 125T294 140V166ZM309 224V190Q309 176 324 176T339 190V224Z" fill="var(--house-windows)"/>
      <path d="M259 226v-28q0-15 16-15t16 15v28z" fill="#a7617a"/>
      <path d="M260 226h30l17 28h-64z" fill="#f8e2e3"/>
      <g className="phone-house-weather" stroke="var(--house-sun)" strokeWidth="3" strokeLinecap="round">
        {mood==="rain" ? <path d="M178 58l-7 15m44-40-7 15m63-24-7 15m57 8-7 15m88 11-7 15m34 32-7 15m-266-17-7 15m27 30-7 15"/>
          : mood==="snow" ? <path d="M172 60h1m48-22h1m35 17h1m54-18h1m60 61h1m50 21h1m-274 7h1m21 30h1" strokeWidth="6"/> : null}
      </g>
    </svg>
    <span className="phone-house-caption"><strong>粉色别墅</strong><span>回到小屋 ›</span></span>
  </button>;
}

type PhoneProps = Parameters<typeof WeatherHeader>[0] & {
  phase:DayPhase; ambience:WeatherMix; initialTab:PhoneTab; onClose:()=>void; details:(chat:(member:MemberChatId)=>void)=>ReactNode; settings:ReactNode;
};
export function VillaPhone({initialTab,onClose,details,settings,phase,ambience,...weather}:PhoneProps) {
  const [tab,setTab]=useState(initialTab);
  const [channel,setChannel]=useState<Channel>("group");
  const [threads,setThreads]=useState<Exclude<Channel,"agenda">[]>(initialTab==="聊天室"?["group"]:[]);
  const [agenda,setAgenda]=useState<{id?:string;visit:number}>({visit:0});
  const [registration,setRegistration]=useState<{draft?:ProjectDraft;visit:number}>({visit:0});
  const [step,setStep]=useState<{id:number;text:string;member:MemberChatId}>();
  const [clearReq,setClearReq]=useState<{channel:Exclude<Channel,"agenda">;signal:number}>();
  // A consumed request clears the payload, never the next request number.
  const clearSequence=useRef(0);
  // 桌面右键头像菜单（Jade 2026-12-21）：右键出「删除对话」，
  // 点了走和手机长按同一套清空确认；手机长按保留。
  const [avatarMenu,setAvatarMenu]=useState<{channel:Exclude<Channel,"agenda">;x:number;y:number}|null>(null);
  const pressTimer=useRef<number|undefined>(undefined);
  const longPressed=useRef(false);
  // Long-press opens the target chat's clear confirmation without
  // counting as a switch: remember where we were and return there when
  // the confirmation closes (cancel or cleared).
  const clearReturn=useRef<Channel|undefined>(undefined);
  const {query,projects,meetings}=useBoard(true,tab==="工作台");
  const unread=useDailyChatUnread();
  const count=(id:Channel)=>id==="agenda"?meetings:unread.data?.counts.find(c=>c.channel===id)?.count ?? 0;
  // 群聊入口头像（Jade 2026-12-21）：谁在说话就显示谁的头像，
  // 不显示群聊拼图；还没人说话时退回站长小叽。
  const groupSpeaker=unread.data?.counts.find(c=>c.channel==="group")?.speaker ?? "chii";
  const messages=unread.data?.counts.reduce((n,c)=>n+c.count,0) ?? 0;
  const [visited,setVisited]=useState(()=>new Set<PhoneTab>([initialTab]));
  const [beforeMore,setBeforeMore]=useState<PhoneTab>("主页");
  function visit(next:PhoneTab) {
    if(!visited.has(next)) setVisited(old=>new Set(old).add(next));
    if(next==="工作台")setStep(undefined);
    setTab(next);
  }
  function chat(next:Channel,meetingId?:string) {
    if(next==="agenda" && meetingId) setAgenda(old=>({id:meetingId,visit:old.visit+1}));
    if(next!=="agenda" && !threads.includes(next)) setThreads(old=>[...old,next]);
    setChannel(next);
    visit("聊天室");
  }
  function requestClear(id:Exclude<Channel,"agenda">) {
    clearReturn.current=channel!==id?channel:undefined;
    chat(id);
    setClearReq({channel:id,signal:++clearSequence.current});
  }
  function channelButton(id:Channel,content:ReactNode) {
    const label=id==="agenda"?"会议群":chatLabel(id);
    // Long-press a chat avatar to clear-and-restart that chat (Jade
    // 2026-12-20); a plain tap only switches. Meeting/moments have no
    // chat to clear, so they keep tap-only behaviour.
    const clearable=id!=="agenda";
    const cancelPress=()=>{
      if(pressTimer.current!==undefined){window.clearTimeout(pressTimer.current);pressTimer.current=undefined;longPressed.current=false;}
    };
    const startPress=(e:ReactPointerEvent)=>{
      if(!clearable||e.button>0)return;
      longPressed.current=false;
      cancelPress();
      pressTimer.current=window.setTimeout(()=>{
        pressTimer.current=undefined;
        longPressed.current=true;
        window.setTimeout(()=>{longPressed.current=false;},800);
        requestClear(id);
      },550);
    };
    return <button type="button" key={id}
      aria-label={label+(count(id)?"，"+count(id)+" 项提醒":"")+(clearable?"，长按或右键清空重开":"")}
      aria-pressed={channel===id} title={label}
      onPointerDown={startPress} onPointerUp={cancelPress} onPointerLeave={cancelPress}
      onPointerCancel={cancelPress} onContextMenu={e=>{
        if(!clearable)return;
        e.preventDefault();cancelPress();
        setAvatarMenu({channel:id,x:e.clientX,y:e.clientY});
      }}
      onClick={()=>{if(longPressed.current){longPressed.current=false;return;}chat(id);}}>
      {content}<ChatUnreadBadge count={count(id)}/>
    </button>;
  }
  return <VillaSurface label="别墅手机" onClose={onClose}>
    {avatarMenu && <>
      <div className="avatar-menu-backdrop" onClick={()=>setAvatarMenu(null)}
        onContextMenu={e=>{e.preventDefault();setAvatarMenu(null);}} />
      <div className="avatar-menu" role="menu" aria-label="对话菜单"
        style={{left:Math.min(avatarMenu.x,window.innerWidth-170),top:Math.min(avatarMenu.y,window.innerHeight-90)}}
        onKeyDown={e=>{if(e.key==="Escape")setAvatarMenu(null);}}>
        <button type="button" role="menuitem" autoFocus className="avatar-menu-delete"
          onClick={()=>{
            const id=avatarMenu.channel;setAvatarMenu(null);
            requestClear(id);
          }}>删除对话</button>
      </div>
    </>}
    <div className="phone-body" data-tab={tab}>
      <header>
        <button type="button" className="phone-close" aria-label="收起手机，返回别墅" onClick={onClose}><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
        <h1>{tab}</h1>
        <WeatherHeader {...weather}/>
        <button type="button" className="phone-more" aria-label="更多设置" title="更多设置"
          aria-pressed={tab==="更多"} onClick={()=>{if(tab==="更多")visit(beforeMore);else{setBeforeMore(tab);visit("更多");}}}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>
        </button>
      </header>
      <nav aria-label="手机导航">{tabs.map(t=><button type="button" key={t} aria-pressed={t===tab}
        onClick={()=>t==="聊天室"?chat(channel):visit(t)}>{t}<ChatUnreadBadge count={t==="工作台"?projects:t==="聊天室"?messages+meetings:0}/></button>)}</nav>
      {visited.has("主页") && <Activity mode={tab==="主页"?"visible":"hidden"}><div className="phone-scroll villa-sheet-content">
        <HousePreview phase={phase} weather={ambience} onOpen={onClose}/>
        {details(chat)}
      </div></Activity>}
      {visited.has("工作台") && <Activity mode={tab==="工作台"?"visible":"hidden"}>
        <div className="phone-scroll villa-sheet-content"><div className="villa-journal">
          <section className="phone-summary" aria-label="待处理事项">
            <span>项目待拍板 <strong>{query.data?projects:"—"}</strong></span>
            <button type="button" onClick={()=>chat("agenda")}>会议待决定 <strong>{query.data?meetings:"—"}</strong> ›</button>
            {(query.isError || query.data?.syncDelayed) && <button type="button" onClick={()=>void query.refetch()}>提醒暂时没同步，点此重试</button>}
            {query.data?.pendingMeetings?.map(m=><button key={m.id} type="button" onClick={()=>chat("agenda",m.id)}>会议群 · {m.question} ›</button>)}
          </section>
          <WorkbenchPanel key={registration.visit} initialDraft={registration.draft}
            onStepChat={(member,text)=>{chat(member);setStep({member,text,id:Date.now()});}}/>
        </div></div>
      </Activity>}
      {visited.has("聊天室") && <Activity mode={tab==="聊天室"?"visible":"hidden"}>
        <div className="phone-chat">
          <div className="phone-channels">
            <nav className="phone-chat-people" aria-label="聊天频道">
              {RESIDENT_IDS.map(id=>channelButton(id,<MemberHead figure={figures[id]} size={31} status="idle"/>))}
              {channelButton("group",<MemberHead figure={figures[groupSpeaker]} size={31} status="idle"/>)}
              {channelButton("agenda",<ChannelIcon kind="meeting"/>)}
              {/* 朋友圈先留着（Jade 2026-12-21 拍板）：禁用占位，不开放。 */}
              <button type="button" disabled title="暂未开放" aria-label="朋友圈，暂未开放"><ChannelIcon kind="moments"/></button>
            </nav>
          </div>
          <div className="phone-thread">
            {step && step.member===channel && <button type="button" aria-label="返回原项目" className="round-back"
              onClick={()=>visit("工作台")}>‹ 返回原项目</button>}
            {threads.map(id => <Activity key={id} mode={channel===id?"visible":"hidden"}>
              <DailyChat channel={id} seedDraft={step?.member===id?step:undefined}
                clearSignal={clearReq?.channel===id?clearReq.signal:0}
                onClearSignalConsumed={()=>setClearReq(old=>old===clearReq?undefined:old)}
                onClearClosed={restore=>{
                  const back=clearReturn.current;clearReturn.current=undefined;
                  if(restore&&back&&back!==channel)setChannel(back);
                }}/>
            </Activity>)}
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
