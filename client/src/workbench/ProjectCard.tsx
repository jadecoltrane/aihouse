// Workbench 拆分（2026-12-21）：ProjectCard，纯搬运。主体组合在 ../Workbench.tsx。
import { SheetSkeleton } from "../SheetSkeleton";
import { api } from "../api";
import { belongsToStep, nextPlan, nextPulseExpiry, reportTime } from "../progress";
import { OWNER_OPTIONS, ownerRoute, ownerSeat } from "../workbenchOwners";
import { decisionLabel, validateSteps } from "../workbenchPolicy";
import { workbenchCardsKey } from "../workbenchQueries";
import { WorkbenchCard, groupHistoryByStep } from "./Card";
import { FIELDS, MODE_LABELS, memberLabel, projectCategoryLabel, repoUrl, stamp, titleOf, type Card, type Criteria, type Pulse, type Step, type WorkbenchProject } from "./shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MemberChatId } from "../villaInteraction";

export function StepCriteria({project,step,busy,onSave}:{project:WorkbenchProject;step:Step;busy:boolean;onSave:(item:Criteria)=>void}) {
  const saved = project.criteria.find(c=>c.stepId===step.id && c.version===project.mapVersion);
  const [editing,edit] = useState(false);
  const [value,change] = useState<Criteria>(saved ?? {stepId:step.id,version:project.mapVersion,goal:"",proof:"",check:""});
  const fields = [["goal","本步目标"],["proof","怎样证明已完成"],["check","你需要检查什么"]] as const;
  return <div className="wb-criteria">
    {fields.map(([key,label])=>editing ?
      <label key={key}>{label}<textarea rows={2} maxLength={300} value={value[key]} disabled={busy}
        onChange={e=>change({...value,[key]:e.target.value})}/></label>
      : <p key={key}><small>{label}</small>{saved?.[key] || (key==="goal" ? step.title : "待补充")}</p>)}
    {editing ? <div className="wb-row">
      <button className="wb-btn" disabled={busy} onClick={()=>edit(false)}>取消</button>
      <button className="wb-btn wb-btn-main" disabled={busy} onClick={()=>onSave(value)}>保存验收标准</button>
      </div> : <button className="wb-expand" onClick={()=>edit(true)}>{saved?"编辑":"补充"}验收标准</button>}
  </div>;
}

export function ProjectProgressCard({ project, waiting, onStepChat, pending, history, pulse, state, review }: {
  project: WorkbenchProject; waiting: boolean; onStepChat?: (memberId: MemberChatId, text: string) => void;
  pending:Card[]; history:Card[]; pulse?:Pulse; state:string; review:(id:string)=>void;
}) {
  const qc = useQueryClient();
  const [manage, setManage] = useState(false);
  const [pause, setPause] = useState("");
  const [openStep,setOpenStep] = useState<number|null>(project.currentStep);
  const here = useRef<HTMLLIElement>(null);
  useLayoutEffect(()=>{
    const row = here.current;
    const pane = row?.closest<HTMLElement>(".villa-sheet-content");
    if (!row || !pane || project.currentStep<3 || waiting || project.status==="paused") return;
    pane.scrollTop += row.getBoundingClientRect().top - pane.getBoundingClientRect().top - 62;
  },[project.id,project.currentStep]);
  const [editingSteps, setEditingSteps] = useState(false);
  const [stepsDraft, setStepsDraft] = useState(() =>
    project.steps.map((s) => `${s.index}. ${s.title}`).join("\n"),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const currentItem = project.steps[project.currentStep - 1];
  const doneCount = project.completed.length;
  const pct = Math.round((doneCount / Math.max(1, project.totalSteps)) * 100);
  const gitUrl = repoUrl(project.repo);
  const locked = waiting || project.milestonePendingApproval || project.hostManaged ||
    project.archiveState === "sealed" || project.status === "done";
  const [confirmStep, setConfirmStep] = useState<number | "done" | null>(null);
  const stepOwner = currentItem?.owner || project.currentOwner;
  const stepEdit = validateSteps(stepsDraft);
  const stepOwnerSeat = ownerSeat(stepOwner);
  const stepChatMember: MemberChatId | null = stepOwnerSeat === "chii" || stepOwnerSeat === "gemini" || stepOwnerSeat === "grok" || stepOwnerSeat === "gpt" ? stepOwnerSeat : null;
  const stepChatDraft = currentItem ? `想聊一下「${project.name}」第 ${currentItem.index} 步：${currentItem.title}。想听听你的看法，有什么容易漏掉的地方？` : "";

  async function patchProject(patch: {
    criteria?:Criteria; pinned?:boolean; pauseReason?:string;
    confirmProgress?: boolean;
    currentStep?: number;
    archiveState?: "ongoing" | "sealed";
    status?: WorkbenchProject["status"];
    currentOwner?: string;
    steps?: Array<{ title: string; owner?: string; id?: string }>;
  }) {
    setBusy(true);
    setError("");
    try {
      await api.updateWorkbenchProject({ id: project.id, expectedRevision: project.revision, ...patch });
      await qc.invalidateQueries({ queryKey:workbenchCardsKey });
      await qc.invalidateQueries({ queryKey: ["workbenchHistory"] });
      await qc.invalidateQueries({ queryKey: ["workbenchProjects"] });
      setEditingSteps(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "没更新上，刷新后再试。");
      void qc.invalidateQueries({ queryKey:workbenchCardsKey });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="wb-proj-card" aria-label={`项目 ${project.name} 的当前进度`}>
      <div className="wb-proj-card-top">
        <div className="wb-proj-card-title">
          <strong>{project.name}</strong>
          <span className={"wb-proj-badge wb-proj-badge-" + project.archiveState}>{projectCategoryLabel(project)}</span>
          <span className="wb-proj-badge">{state}</span>
        </div>
        <button className="wb-more" aria-expanded={manage} aria-label="管理项目" onClick={()=>setManage(!manage)}>···</button>
      </div>
      <div className="wb-proj-step-now">
        <span>
          {project.status === "done"?"收尾":"当前"}第 <strong>{project.currentStep}/{project.totalSteps}</strong> 步：{currentItem?.title ?? `第 ${project.currentStep} 步`}
        </span>
        <span className="wb-proj-pct">已完成 {doneCount}/{project.totalSteps}</span>
      </div>
      <div className="wb-proj-bar-track" aria-hidden="true">
        <span className="wb-proj-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="wb-hint">本步负责人：{memberLabel(stepOwner)} · {nextPlan(project)}</p>
      {project.status==="paused" && <p className="wb-hint">暂挂原因 · {project.pauseReason || "没有填写原因"}</p>}
      {project.milestonePendingApproval && <p className="wb-project-wait">阶段成果待确认，请先核对阶段汇报。</p>}
      {error && <p role="alert" className="wb-error">{error}</p>}
      {manage && <div className="wb-proj-map">
        <div className="wb-row">
          <button className="wb-btn" disabled={busy} onClick={()=>void patchProject({pinned:!project.pinned})}>{project.pinned?"取消置顶":"置顶项目"}</button>
          <span className="wb-hint">{MODE_LABELS[project.runMode]}</span>
          {gitUrl && <a className="wb-proj-repo" href={gitUrl} target="_blank" rel="noreferrer">查看仓库 ↗</a>}
        </div>
        {project.summary && <p className="wb-proj-summary">{project.summary}</p>}
        {!locked && project.status==="active" && <details className="wb-criteria">
          <summary>暂挂项目</summary>
          <label>原因和恢复条件（选填）<textarea rows={2} value={pause} {...FIELDS.updateWorkbenchProject.pauseReason}
            onChange={e=>setPause(e.target.value)}/></label>
          <button className="wb-btn" disabled={busy} onClick={()=>void patchProject({status:"paused",pauseReason:pause})}>确认暂挂</button>
        </details>}
          <div className="wb-proj-quick-controls">
            <label className="wb-inline-select">
              <span>归类</span>
              <select
                value={project.archiveState}
                disabled={busy || waiting || project.milestonePendingApproval}
                onChange={(e) => void patchProject({ archiveState: e.target.value as "ongoing" | "sealed" })}
              >
                <option value="ongoing">未封存</option>
                <option value="sealed">已经封存</option>
              </select>
            </label>
            <label className="wb-inline-select">
              <span>项目负责人</span>
              <select
                value={ownerSeat(project.currentOwner)}
                disabled={busy}
                onChange={(e) => void patchProject({ currentOwner: ownerRoute(e.target.value, project.currentOwner) })}
              >
                {!ownerSeat(project.currentOwner) && <option value="" disabled>请选择负责人</option>}
                {OWNER_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="wb-expand"
              disabled={busy || locked}
              onClick={() => setEditingSteps((v) => !v)}
            >
              {editingSteps ? "取消改步骤" : "编辑步骤列表"}
            </button>
          </div>
          {editingSteps && (
            <div className="wb-proj-steps-edit">
              {stepEdit.error && <p className="wb-error" role="alert">{stepEdit.error}</p>}
              <textarea
                rows={4}
                value={stepsDraft}
                onChange={(e) => setStepsDraft(e.target.value)}
                aria-label="编辑步骤列表"
              />
              <div className="wb-row">
                <button
                  type="button"
                  className="wb-btn wb-btn-main"
                  disabled={busy || waiting || project.milestonePendingApproval || !!stepEdit.error}
                  onClick={() => {
                    if (stepEdit.error) return;
                    const next = stepEdit.steps;
                    if (!next.length) {
                      setError("至少留 1 个步骤。");
                      return;
                    }
                    if (next.length !== project.steps.length) { setError("增减步骤请先和小叽确认；这里可以修改步骤名称。"); return; }
                    void patchProject({ steps: next.map((step, i) => ({ ...step, owner: project.steps[i]?.owner, id: project.steps[i]?.id })) });
                  }}
                >
                  保存步骤地图
                </button>
                <button type="button" className="wb-btn wb-btn-small" onClick={() => setEditingSteps(false)}>
                  算了
                </button>
              </div>
            </div>
          )}

      </div>}
      <ol className="wb-route" aria-label="项目步骤时间线">
        {project.steps.map(step=>{
          const done = project.completed.find(c=>c.index===step.index);
          const current = step.index===project.currentStep && project.status!=="done";
          const opened = openStep===step.index;
          const decisions = history.filter(c=>belongsToStep(project,step.index,c));
          const matches = pending.filter(c=>belongsToStep(project,step.index,c));
          const tag = done ? done.imported?"已登记":"已完成" : current ? state :
            step.index===project.currentStep+1 ? "下一步" : step.index < project.currentStep ? "缺少记录" : "未开始";
          return <li key={step.id+":"+step.index} ref={current ? here : undefined}
            className={current?"is-current":done?"is-done":""}>
            <button type="button" className="wb-route-head" aria-expanded={opened}
              onClick={()=>{setConfirmStep(null);setOpenStep(opened?null:step.index);}}>
              <span className="wb-node">{done?"✓":step.index}</span>
              <strong>{step.title}</strong><small>{tag}</small><span aria-hidden="true">{opened?"⌃":"⌄"}</span>
            </button>
            {opened && <div className="wb-route-body">
              <p className="wb-hint">{memberLabel(step.owner||project.currentOwner)} 负责
                {done?.at && " · "+stamp(Date.parse(done.at))+" 完成"}
                {done?.imported && " · 录入时已有进度"}
              </p>
              {current && pulse && <div className="wb-live">
                <strong>{memberLabel(pulse.member)} · {pulse.stage}{pulse.iter>1 && " · 第 "+pulse.iter+" 轮"}</strong>
                {pulse.trail?.map((t,i)=><p key={i}>{stamp(t.at)}　{memberLabel(t.member)} · {t.stage}</p>)}
                {pulse.alertText && <p>{pulse.alertText}</p>}
              </div>}
              {!current && !done && step.index>project.currentStep &&
                <p className="wb-hint">计划步骤</p>}
              {matches.map(c=><button className="wb-inbox-row" key={c.id} onClick={()=>review(c.id)}>{titleOf(c)} · 去核对 ›</button>)}
              {decisions.map(c=><DecisionRecord key={c.id} card={c} repo={project.repo}/>)}
              <StepCriteria project={project} step={step} busy={busy} onSave={criteria=>void patchProject({criteria})}/>
              {step.index < project.currentStep && !locked && project.status==="active" &&
                <button className="wb-step-set" disabled={busy} onClick={()=>setConfirmStep(step.index)}>设为当前步</button>}
              {current && (
                <div className="wb-proj-step-actions">
                  {project.hostManaged ? null
                    : project.status === "paused" ? (
                    <button type="button" className="wb-btn" disabled={busy || locked}
                      onClick={() => void patchProject({ status: "active" })}>恢复进度登记</button>
                  ) : project.status === "active" && project.archiveState === "ongoing" && (
                    <button type="button" className="wb-btn wb-btn-main" disabled={busy || locked || !currentItem}
                      onClick={() => setConfirmStep(project.currentStep < project.totalSteps ? project.currentStep + 1 : "done")}>
                      {project.currentStep < project.totalSteps ? "登记本步完成" : "登记项目完成"}
                    </button>
                  )}
                  {onStepChat && stepChatMember && currentItem && (
                    <button type="button" className="wb-btn" onClick={() => onStepChat(stepChatMember, stepChatDraft)}>
                      带着这步去聊 · {memberLabel(stepOwner)}
                    </button>
                  )}
                </div>
              )}
              {confirmStep!==null && (confirmStep===step.index || (current && (confirmStep==="done" || confirmStep>step.index))) &&
                !locked && project.status === "active" && (
                  <div className="wb-hint" role="group" aria-label="核对进度">
                    <p>{confirmStep === "done" ? "已核对最后一步，确认结项？" :
                      confirmStep > project.currentStep ? "已核对这一步的成果，确认登记完成？" :
                      `确认将进度调回第 ${confirmStep} 步？`}</p>
                    <button type="button" className="wb-btn" disabled={busy} onClick={() => setConfirmStep(null)}>取消</button>
                    <button type="button" className="wb-btn wb-btn-main" disabled={busy}
                      onClick={() => void patchProject(confirmStep === "done"
                        ? { status: "done", confirmProgress: true }
                        : { currentStep: confirmStep, confirmProgress: true })}>确认登记</button>
                  </div>
              )}
            </div>}
          </li>;
        })}
      </ol>
    </section>
  );
}

export function useProjectHistory(name:string, enabled:boolean) {
  return useQuery({
    enabled,
    queryKey: ["workbenchHistory", name],
    queryFn: () => api.listWorkbenchHistory({ project: name }),
    refetchOnWindowFocus: false,
  });
}

export function DecisionRecord({card,repo}:{card:Card;repo:string}) {
  const [open,setOpen]=useState(false);
  return <details className="wb-log-item" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><small>{card.decidedAt && stamp(Date.parse(card.decidedAt))} · {decisionLabel(card.status,card.directionNote)}</small>{titleOf(card)}</summary>
    {open && <WorkbenchCard card={card} repo={repo}/>}
  </details>;
}

export function ProjectHistory({ q, repo }: { q:ReturnType<typeof useProjectHistory>; repo: string }) {
  const groups = groupHistoryByStep(q.data?.cards ?? []);
  return <>
    {q.isPending && <SheetSkeleton />}
    {q.isError && <p role="alert">历史暂时打不开。<button onClick={() => void q.refetch()}>重试</button></p>}
    {q.data && q.data.cards.length>0 && <details className="wb-step-group">
      <summary className="wb-step-group-head">按拍板时间查看</summary>
      {[...q.data.cards].sort((a,b)=>(b.decidedAt??"").localeCompare(a.decidedAt??"")).map(c=>
        <DecisionRecord key={c.id} card={c} repo={repo}/>)}
    </details>}
    {q.data?.changes.filter(c=>!c.cardId).map(change=>
      <p className="wb-hint" key={change.seq}>{stamp(change.at)} · {change.label}</p>)}
    {groups.map(group => <details key={group.stepLabel} className="wb-step-group">
      <summary className="wb-step-group-head"><span>{group.stepLabel}</span><span>{group.cards.length} 张</span></summary>
      <div className="wb-step-group-body">{group.cards.map(c => <DecisionRecord key={c.id} card={c} repo={repo} />)}</div>
    </details>)}
  </>;
}

// Expire stale activity locally. Fetching the board also drains reports and
// retries receipts, so a clock tick must never issue a server action.

// Expire stale activity locally. Fetching the board also drains reports and
// retries receipts, so a clock tick must never issue a server action.
export function useReportTime(pulses: Pulse[] | undefined, serverTime:number | undefined, receivedAt:number) {
  const [, setTick] = useState(0);
  const now = reportTime(serverTime, receivedAt, Date.now());
  const delay = nextPulseExpiry(pulses ?? [], now);
  const deadline = delay === null ? null : now + delay;
  useEffect(() => {
    if (deadline === null) return;
    const delay = Math.max(0, deadline - reportTime(serverTime, receivedAt, Date.now()));
    const wake = () => setTick(n => n + 1);
    const timer = window.setTimeout(wake, delay);
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [deadline, serverTime, receivedAt]);
  return now;
}
