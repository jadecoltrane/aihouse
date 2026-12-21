// 工作台主体（2026-12-21 拆分）：只组合，卡片/表单/项目卡在 workbench/ 下。
import { SheetSkeleton } from "./SheetSkeleton";
import { DispatchPanel, ProjectRoles } from "./WorkbenchTeam";
import { currentPulse, projectState, recentChanges } from "./progress";
import { WorkbenchCard } from "./workbench/Card";
import { ProjectHistory, ProjectProgressCard, useProjectHistory, useReportTime } from "./workbench/ProjectCard";
import { ProjectRegisterForm } from "./workbench/ProjectForm";
import { RecentCommits } from "./workbench/RecentCommits";
import { projectOf, stamp, titleOf, type Card, type ProjectDraft, type WorkbenchProject } from "./workbench/shared";
import { useWorkbenchProgress } from "./workbenchQueries";
import "./workbench.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MemberChatId } from "./villaInteraction";

export function WorkbenchPanel({ onStepChat, initialDraft }: { initialDraft?: ProjectDraft; onStepChat?: (memberId: MemberChatId, text: string) => void } = {}) {
  const {query,refreshProgress}=useWorkbenchProgress();
  const [view, setView] = useState<"home" | "project" | "new" | "review">(initialDraft ? "new" : "home");
  const [project, setProject] = useState("");
  const [draft, setDraft] = useState<ProjectDraft | undefined>(initialDraft);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [focused,setFocused] = useState("");
  const [returnView,setReturnView] = useState<"home"|"project">("home");
  const [search,setSearch] = useState("");
  const [allPending,showAllPending] = useState(false);
  const [onlyWaiting,filterWaiting] = useState(false);
  const [sort,sortBy] = useState<"updated"|"name">("updated");
  const scroll = useRef<Record<string,number>>({});
  const root = useRef<HTMLDivElement>(null);
  const history = useProjectHistory(project,!!project && (view==="project" ||
    (view==="review" && !query.data?.cards.some(c=>c.id===focused))));
  const [since] = useState(()=>{
    try {
      const value=localStorage.getItem("ai-xiao-tuan-dui:board-visit");
      return value===null?null:Number(value);
    } catch { return null; }
  });
  const latestSeq = query.data?.changes[0]?.seq ?? 0;
  useEffect(()=>{
    if (!query.data || query.isError || query.data.syncDelayed || view!=="home") return;
    const remember = ()=>{
      if(document.visibilityState!=="visible") return;
      try {
        const key="ai-xiao-tuan-dui:board-visit";
        localStorage.setItem(key,String(Math.max(latestSeq,Number(localStorage.getItem(key))||0)));
      } catch { /* local summary is optional */ }
    };
    remember();
    document.addEventListener("visibilitychange",remember);
    return ()=>document.removeEventListener("visibilitychange",remember);
  },[latestSeq,view,query.data,query.isError]);
  const changes = recentChanges(query.data?.changes ?? [],since);
  const cards = query.data?.cards ?? [];
  const projects = query.data?.projects ?? [];
  const waiting = cards.filter(c => c.status === "waiting");
  const deliveryNotices = (query.data?.deliveries ?? []).filter(d => view === "home" || d.project === project).map(d =>
    <p className={d.delivery === "queued" ? "wb-hint" : "wb-error"} key={d.cardId}>
      {d.title} · 已记录拍板。{d.delivery === "queued" ? "等待后台接收。" :
        (d.delivery === "blocked" ? "已拦下" : d.delivery === "failed" ? "后台处理失败" : "处理结果未确认") + "，请在仓库核对，不会自动重跑。"}
      {view === "home" && <button type="button" className="room-expand" onClick={() => { openProject(d.project); setHistoryOpen(true); }}>查看项目</button>}
    </p>);
  const byProject = new Map<string,Card[]>();
  for (const card of waiting) {
    const name = projectOf(card);
    const group = byProject.get(name);
    if (group) group.push(card);
    else byProject.set(name,[card]);
  }
  const scopedWaiting = byProject.get(project) ?? [];
  const selected = projects.find(p => p.name === project);
  const unregistered = (query.data?.cardProjects ?? [...new Set(cards.map(projectOf))]).filter(name => !projects.some(p => p.name === name));
  const delayed = query.isError || !!query.data?.syncDelayed;
  const pulses = query.data?.pulses ?? [];
  const serverNow = useReportTime(query.data?.pulses, query.data?.serverTime, query.dataUpdatedAt);
  const pulseFor = (p:WorkbenchProject)=>currentPulse(p,pulses,serverNow,delayed);
  const firstLoad = useRef(true);
  const restore = useRef(false);
  useLayoutEffect(()=>{
    const pane = root.current?.closest<HTMLElement>(".villa-sheet-content");
    if (!pane || firstLoad.current) { firstLoad.current=false; return; }
    if (restore.current) pane.scrollTop=scroll.current[view] ?? 0;
    else if (view!=="project" || !selected || selected.currentStep<3 || scopedWaiting.length || delayed || selected.status!=="active") pane.scrollTop=0;
    restore.current=false;
  },[view]);
  function navigate(to:typeof view,back=false) {
    scroll.current[view]=root.current?.closest<HTMLElement>(".villa-sheet-content")?.scrollTop ?? 0;
    restore.current=back;
    setView(to);
  }
  function openProject(name: string) {
    setProject(name); setHistoryOpen(false); navigate("project");
  }
  function review(id:string) {
    const card=cards.find(c=>c.id===id);
    if (card) setProject(projectOf(card));
    setFocused(id); setReturnView(view==="project"?"project":"home"); navigate("review");
  }
  const back = <button className="round-back wb-sticky-back" onClick={() => navigate("home",true)}>‹ 返回工作台</button>;
  const error = (query.isError || query.data?.syncDelayed) && <p role="alert">{query.data ? "进度暂时没同步上，显示上次记录。" : "工作台暂时没打开。"}<button onClick={() => void refreshProgress()}>再试一次</button></p>;
  if (view === "new") return <div ref={root} className="wb-panel">{back}<ProjectRegisterForm initialDraft={draft} onCancel={() => setView("home")} onSaved={openProject}/></div>;
  if (view==="review") {
    const card=cards.find(c=>c.id===focused) ?? history.data?.cards.find(c=>c.id===focused);
    return <div ref={root} className="wb-panel">
      <button className="round-back wb-sticky-back" onClick={()=>navigate(returnView,true)}>‹ 返回{returnView==="project"?"项目":"工作台"}</button>
      {error}{deliveryNotices}
      {card ? <WorkbenchCard key={card.id} card={card} repo={selected?.repo ?? ""}/>
        : history.isPending ? <SheetSkeleton/> : <p role="status">这张卡暂时打不开，请回项目核对最新记录。</p>}
      <button className="wb-expand" onClick={()=>openProject(project)}>查看「{project}」全部步骤 ›</button>
    </div>;
  }
  if (view === "project") return <div ref={root} className="wb-panel">
    {back}{error}{deliveryNotices}
    {history.isError && <p role="alert">步骤历史暂时没有同步上。<button className="wb-expand" onClick={()=>void history.refetch()}>重试</button></p>}
    {selected ? <ProjectProgressCard key={selected.id} project={selected}
      waiting={scopedWaiting.length > 0 || delayed} onStepChat={onStepChat} pending={scopedWaiting}
      history={history.data?.cards ?? []} pulse={scopedWaiting.length ? undefined : pulseFor(selected)}
      state={projectState(selected,scopedWaiting.length,delayed,pulseFor(selected))} review={review}/> : <h3>{project}</h3>}
    {selected && <ProjectRoles key={"roles:"+selected.id} project={selected}/>}
    {selected && selected.status!=="done" && <DispatchPanel key={"dispatch:"+selected.id} projects={projects} project={selected}/>}
    {!!scopedWaiting.length && <h3 className="wb-section-heading">等你拍板 · {scopedWaiting.length}</h3>}
    {scopedWaiting.map(c=><button key={c.id} className="wb-inbox-row" onClick={()=>review(c.id)}>{titleOf(c)}<span>去核对 ›</span></button>)}
    <details className="wb-history" open={historyOpen} onToggle={e => setHistoryOpen(e.currentTarget.open)}>
      <summary className="wb-history-toggle">拍板记录与步骤历史</summary>
      {historyOpen && <ProjectHistory q={history} repo={selected?.repo ?? ""}/>}
    </details>
  </div>;

  const updated = (p:WorkbenchProject)=>Math.max(Date.parse(p.updatedAt),pulseFor(p)?.updatedAt ?? 0,
    query.data?.changes.find(c=>c.project===p.name)?.at ?? 0);
  const projectRow = (p: WorkbenchProject) => {
    const pending = byProject.get(p.name) ?? [];
    const pulse = pending.length ? undefined : pulseFor(p);
    const current = p.steps[p.currentStep-1];
    const state = projectState(p,pending.length,delayed,pulse);
    return <button key={p.id} type="button" className="wb-proj-mini wb-overview-card" onClick={() => openProject(p.name)}>
      <span className="wb-proj-mini-head"><strong>{p.pinned?"★ ":""}{p.name}</strong>
        <span className={"wb-state"+(pending.length?" waiting":pulse?" live":"")}>{state}</span>
      </span>
      <span className="wb-meter"><span className="wb-proj-bar-track">
        <span className="wb-proj-bar-fill" style={{width:100*p.completed.length/p.totalSteps+"%"}}/></span>
        {p.completed.length} / {p.totalSteps} 步完成</span>
      <strong>{p.status==="done"?"最后一步":"第 "+p.currentStep+" 步"} · {current?.title ?? "查看步骤"}</strong>
    </button>;
  };
  const word=search.trim().toLowerCase();
  const visible=projects.filter(p=>(!onlyWaiting || p.milestonePendingApproval || byProject.has(p.name)) &&
    [p.name,p.summary,...p.steps.map(s=>s.title)].some(t=>t.toLowerCase().includes(word)))
    .sort((a,b)=>Number(b.pinned)-Number(a.pinned) || (sort==="name"?a.name.localeCompare(b.name,"zh-CN"):updated(b)-updated(a)));
  const pinned = visible.filter(p=>p.pinned);
  const rest = visible.filter(p=>!p.pinned);
  const active = rest.filter(p => p.archiveState === "ongoing" && p.status==="active");
  const paused = rest.filter(p => p.archiveState==="ongoing" && p.status==="paused");
  const finished = rest.filter(p=>p.archiveState==="ongoing" && p.status==="done");
  const sealed = rest.filter(p => p.archiveState === "sealed");
  const other = unregistered.filter(name=>name.toLowerCase().includes(word) && (!onlyWaiting || byProject.has(name)));
  const milestones=projects.filter(p=>p.milestonePendingApproval && !byProject.has(p.name));
  const count=waiting.length+milestones.length;
  const inbox = [
      ...waiting.map(c=><button className="wb-inbox-row" key={c.id} onClick={()=>review(c.id)}>
        <span><small>{projectOf(c)}{!c.seen?" · 未核对":""}</small>{titleOf(c)}</span><span>去核对 ›</span></button>),
      ...milestones.map(p=><button className="wb-inbox-row" key={p.id} onClick={()=>openProject(p.name)}>{p.name} · 阶段成果待确认 ›</button>),
  ];
  const shelf=(label:string,list:WorkbenchProject[])=>list.length>0 && <details className="wb-history" key={label+Boolean(word||onlyWaiting)} open={word||onlyWaiting?true:undefined}>
    <summary className="wb-history-toggle">{label} · {list.length}</summary>
    <div className="wb-proj-overview">{list.map(projectRow)}</div>
  </details>;
  return <div ref={root} className="wb-panel">
    {error}{query.isPending && <SheetSkeleton />}
    {query.data && !delayed && <div className="wb-home-actions">
      <small role="status">上次同步 · {stamp(query.dataUpdatedAt)}</small>
      <button type="button" className="room-expand" disabled={query.isFetching}
        onClick={() => void refreshProgress()}>{query.isFetching ? "同步中…" : "刷新进度"}</button>
    </div>}
    {count>0 && <section className="wb-inbox">
      <h3>等你拍板 · {count}</h3>
      {inbox.slice(0,allPending?count:3)}
      {count>3 && <button className="wb-expand" aria-expanded={allPending} onClick={()=>showAllPending(!allPending)}>
        {allPending?"收起":"查看其余 "+(count-3)+" 件"}</button>}
    </section>}
    {deliveryNotices}
    {!!changes.length && <details className="wb-since">
      <summary>上次打开工作台后 · {changes.length===50?"最近 ":""}{changes.length} 条变化</summary>
      {changes.map(c=>{
        const card = cards.find(item=>item.id===c.cardId);
        return <button className="wb-inbox-row" key={c.seq} onClick={()=>{
          if (card) review(card.id);
          else { openProject(c.project); setHistoryOpen(true); }
        }}><span><small>{stamp(c.at)} · {c.project}</small>{c.label}{card && " · "+titleOf(card)}</span><span>›</span></button>;
      })}
    </details>}
    {query.data && <RecentCommits/>}
    {query.data && <DispatchPanel projects={projects}/>}
    <div className="wb-home-actions"><h3 className="wb-section-heading">项目</h3>
      <button type="button" className="wb-proj-add-btn" aria-label="新建项目" onClick={() => { setDraft(undefined); navigate("new"); }}>＋ 新建项目</button>
    </div>
    <div className="wb-tools">
      <input type="search" aria-label="搜索全部项目和步骤" value={search} placeholder="搜索项目或步骤" onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="项目排序" value={sort} onChange={e=>sortBy(e.target.value==="name"?"name":"updated")}>
        <option value="updated">最近更新</option><option value="name">按名称</option>
      </select>
      <button aria-pressed={onlyWaiting} onClick={()=>filterWaiting(!onlyWaiting)}>待拍板</button>
    </div>
    {!!pinned.length && <><h3 className="wb-section-heading">置顶 · {pinned.length}</h3>
      <div className="wb-proj-overview">{pinned.map(projectRow)}</div></>}
    {!!active.length && <><h3 className="wb-section-heading">正在推进 · {active.length}</h3>
      <div className="wb-proj-overview">{active.map(projectRow)}</div></>}
    {shelf("暂挂",paused)}
    {shelf("已结项",finished)}
    {shelf("已经封存",sealed)}
    {!!other.length && <details className="wb-history" open={word||onlyWaiting?true:undefined}>
      <summary className="wb-history-toggle">尚未登记的项目记录 · {other.length}</summary>
      {other.map(name=><button className="wb-inbox-row" key={name} onClick={()=>openProject(name)}>{name} ›</button>)}
    </details>}
  </div>;
}
