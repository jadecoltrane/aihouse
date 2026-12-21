// 项目角色表和工作台派活。派活必须经过确认页，明确点「确认派发」才提交。
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { PROJECT_ROLES, ROLE_MEMBERS, checkProjectRoles, memberLabel, type ProjectRoles } from "../../server/src/project-roles.mjs";
import {
DISPATCH_MEMBERS, MAX_DISPATCH_CHARS, canRetry, dispatchBrief, dispatchImpact, dispatchStateLabel, isLive,
newRequestId, stopLabel, validateDispatch, type DispatchMemberId,
} from "./workbenchDispatch";

const FIELDS = actionFields<typeof Actions>();

type ListResp = ApiResponse<typeof api, "listWorkbenchCards">;
type WorkbenchProject = NonNullable<ListResp["projects"]>[number];
type DispatchTask = ApiResponse<typeof api, "listDispatchTasks">["tasks"][number];

const errorText = (err: unknown, fallback: string) => err instanceof Error && err.message ? err.message : fallback;
const stamp = (at: number) => new Date(at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 项目角色表：负责人沿用「项目负责人」，这里管施工、架构、技术美术、复核和需求翻译。 */
export function ProjectRoles({ project }: { project: WorkbenchProject }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<ProjectRoles>(project.roles);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [unsynced, setUnsynced] = useState(false);
  const problems = checkProjectRoles(draft);
  const changed = PROJECT_ROLES.some(r => draft[r.id] !== project.roles[r.id]);
  async function save() {
    setBusy(true); setError(""); setSaved(false);
    try {
      await api.updateWorkbenchProject({ id: project.id, expectedRevision: project.revision, roles: draft });
      setSaved(true); setUnsynced(false);
    } catch (err) {
      // 同步主机失败时保留可重试状态（审计 P1 死局）：草稿
      // 已落库但主机还是旧分工，保存钮保持可点补同步。
      if (errorText(err, "").includes("还没同步到主机")) setUnsynced(true);
      setError(errorText(err, "没保存上，刷新后再试。"));
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ["workbenchCards"] });
      void qc.invalidateQueries({ queryKey: ["workbenchProjects"] });
    }
  }
  return <details className="wb-criteria wb-team">
    <summary>角色分工 · 施工 {memberLabel(project.roles.builder)} · 复核 {memberLabel(project.roles.reviewer)}</summary>
    <p className="wb-hint">负责人：{memberLabel(project.currentOwner)}（在项目「···」里改）。新开工的施工单按这张表自动填施工、复核和需求翻译；难活交给「架构」。</p>
    {PROJECT_ROLES.map(role => <label className="wb-inline-select" key={role.id}>
      <span>{role.label}<small>{role.note}</small></span>
      <select value={draft[role.id]} disabled={busy}
        onChange={e => { setSaved(false); setDraft({ ...draft, [role.id]: e.target.value as ProjectRoles[typeof role.id] }); }}>
        {ROLE_MEMBERS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
      </select>
    </label>)}
    {problems.map(p => <p className="wb-error" role="alert" key={p}>{p}</p>)}
    {error && <p className="wb-error" role="alert">{error}</p>}
    {saved && !changed && <p className="wb-hint" role="status">已保存，下一次开工生效。</p>}
    <div className="wb-row">
      <button type="button" className="wb-btn wb-btn-main" disabled={busy || (!changed && !unsynced) || problems.length > 0} onClick={() => void save()}>
        {busy ? "保存中…" : unsynced && !changed ? "补同步到主机" : "保存分工"}</button>
      {changed && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setDraft(project.roles)}>还原</button>}
    </div>
  </details>;
}

/** 派发任务：填写 → 确认页 → 确认派发；下面列出最近回执。 */
export function DispatchPanel({ projects, project }: { projects: WorkbenchProject[]; project?: WorkbenchProject }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<"edit" | "confirm">("edit");
  const [projectName, setProjectName] = useState(project?.name ?? "");
  const chosen = projects.find(p => p.name === projectName);
  const [memberId, setMemberId] = useState<DispatchMemberId>(project?.roles.builder ?? "chii");
  const [text, setText] = useState("");
  const [requestId, setRequestId] = useState(newRequestId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [done, setDone] = useState("");
  const tasks = useQuery({
    queryKey: ["dispatchTasks"], queryFn: () => api.listDispatchTasks({}),
    refetchOnWindowFocus: false, staleTime: 15000,
    refetchInterval: q => (q.state.data?.tasks ?? []).some(t => isLive(t.state)) ? 20000 : false,
  });
  const invalid = validateDispatch(text, memberId);
  const edit = (fn: () => void) => { fn();
    // 结果不明时改字不许静默换请求号（审计 P1 重复派发）：
    // 保留警告，提醒先核对回执；请求号仍换新防同号冲突。
    if (uncertain) setError("上一单结果还不确定：先看下面回执有没有它，没有再派，避免重复。");
    else setError("");
    setRequestId(newRequestId()); setDone(""); };

  async function submit() {
    setBusy(true); setError("");
    try {
      const task = await api.createDispatchTask({ memberId, task: text.trim(), requestId, ...(projectName ? { project: projectName } : {}) });
      setDone(`已派给 ${memberLabel(task.memberId)} · ${dispatchStateLabel(task.state)}`);
      setText(""); setRequestId(newRequestId()); setStage("edit"); setUncertain(false);
    } catch (err) {
      // 服务端明确拒绝时说原因；网络中断（fetch 抛 TypeError）时结果不明，
      // 保留同一请求号，再点也只会建一单。
      // 只有服务端业务拒绝（带明确中文原因）才算结果确定；
      // 其余失败一律按结果不明处理，保留同一请求号防重复。
      if (err instanceof Error && !(err instanceof TypeError) && /[\u4e00-\u9fff]/.test(err.message)) setError(err.message);
      else { setUncertain(true); setError("网络中断，不确定是否已派出。先看下面的回执；没有这条再点确认，同一份内容不会重复派发。"); }
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ["dispatchTasks"] });
    }
  }

  const all = (tasks.data?.tasks ?? []).filter(t => !project || t.project === project.name);
  const active=all.filter(t=>isLive(t.state));
  const history=all.filter(t=>!isLive(t.state));
  return <section className="wb-dispatch" aria-label="派发任务">
    <div className="wb-home-actions">
      <h3 className="wb-section-heading">{project ? "派给成员" : "派发任务"}</h3>
      <button type="button" className="wb-proj-add-btn" aria-expanded={open} onClick={() => { setOpen(!open); setStage("edit"); }}>
        {open ? "收起" : "＋ 派发任务"}</button>
    </div>
    {open && stage === "edit" && <div className="wb-criteria">
      {!project && <label className="wb-inline-select"><span>属于哪个项目</span>
        <select value={projectName} onChange={e => edit(() => {
          setProjectName(e.target.value);
          const p = projects.find(x => x.name === e.target.value);
          if (p) setMemberId(p.roles.builder);
        })}>
          <option value="">不属于项目</option>
          {projects.filter(p => p.status !== "done" && p.archiveState !== "sealed").map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select></label>}
      <label className="wb-inline-select"><span>交给谁</span>
        <select value={memberId} onChange={e => edit(() => setMemberId(e.target.value as DispatchMemberId))}>
          {DISPATCH_MEMBERS.map(m => <option key={m.id} value={m.id}>{m.label}{chosen?.roles.builder === m.id ? "（本项目施工）" : ""}</option>)}
        </select></label>
      <p className="wb-hint">{DISPATCH_MEMBERS.find(m => m.id === memberId)?.note}</p>
      <label>要做什么<small>{text.trim().length}/{MAX_DISPATCH_CHARS}</small>
        <textarea rows={3} value={text} {...FIELDS.createDispatchTask.task} placeholder="例如：写两条像朋友等我回家的欢迎语，每条最多 20 字，只供预览。"
          onChange={e => edit(() => setText(e.target.value))}/></label>
      {text && invalid && <p className="wb-error" role="alert">{invalid}</p>}
      <div className="wb-row">
        <button type="button" className="wb-btn wb-btn-main" disabled={!!invalid} onClick={() => setStage("confirm")}>下一步：核对</button>
        <button type="button" className="wb-btn wb-btn-small" onClick={() => setOpen(false)}>算了</button>
      </div>
    </div>}
    {open && stage === "confirm" && <div className="wb-criteria" role="group" aria-label="核对后派发">
      <p><strong>接收成员：</strong>{memberLabel(memberId)}</p>
      <p><strong>所属项目：</strong>{projectName || "不属于项目"}</p>
      <p><strong>成员收到的原文：</strong>{dispatchBrief(projectName, text)}</p>
      <p><strong>会发生什么：</strong></p>
      {dispatchImpact(memberId).map(line => <p className="wb-hint" key={line}>· {line}</p>)}
      {error && <p className="wb-error" role="alert">{error}</p>}
      <div className="wb-row">
        <button type="button" className="wb-btn wb-btn-main" disabled={busy || !!invalid} onClick={() => void submit()}>
          {busy ? "派发中…" : uncertain ? "确认派发（同一请求，不会重复）" : "确认派发"}</button>
        <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => { setStage("edit"); setError(""); }}>返回修改</button>
      </div>
    </div>}
    {done && <p className="wb-hint" role="status">{done}</p>}
    {tasks.isError && <p className="wb-error" role="alert">回执暂时没取到。<button type="button" className="wb-expand" onClick={() => void tasks.refetch()}>重试</button></p>}
    {active.map(t => <DispatchReceipt key={t.id + ":" + t.revision} task={t} showProject={!project}/>)}
    {!!history.length && <details className="wb-dispatch-history">
      <summary>历史回执 · {history.length}</summary>
      {history.map(t=><DispatchReceipt key={t.id + ":" + t.revision} task={t} showProject={!project}/>)}
    </details>}
    {tasks.isPending && <p className="wb-hint">回执加载中…</p>}
    {!tasks.isPending && !tasks.isError && !all.length && <p className="wb-hint">{project ? "这个项目还没有派过任务。" : "还没有派过任务。"}</p>}
  </section>;
}

function DispatchReceipt({ task, showProject }: { task: DispatchTask; showProject: boolean }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmRetry, setConfirmRetry] = useState(false);
  const direct = task.memberId !== "chii";
  const v2 = direct && task.id.startsWith("T-v2-");
  const legacyActive = direct && !v2 && ["ready", "starting", "running", "stopping"].includes(task.state);
  const stop = legacyActive ? null : stopLabel(task.state);
  async function control(op: "approve" | "cancel" | "retry" | "redeliver") {
    setBusy(true); setError("");
    try { await api.controlDispatchTask({ id: task.id, revision: task.revision, op }); }
    catch (err) { setError(errorText(err, "没操作成功，刷新后再试。")); }
    finally { setBusy(false); setConfirmRetry(false); void qc.invalidateQueries({ queryKey: ["dispatchTasks"] }); }
  }
  return <details className="wb-receipt">
    <summary><span><small>{stamp(task.createdAt)} · {memberLabel(task.memberId)}{showProject && task.project ? " · " + task.project : ""}</small>
      <span className="wb-receipt-preview">{task.task}</span></span><span className="wb-receipt-state" data-state={task.state}>{dispatchStateLabel(task.state)}</span></summary>
    <p className="wb-receipt-body">{task.task}</p>
    {task.state === "approval" && task.risk && <p className="wb-hint">小叽提醒的风险：{task.risk}</p>}
    {task.result && <p className="wb-decided">{task.result}</p>}
    {legacyActive && <p className="wb-hint">旧任务的停止需由小叽核对执行端。</p>}
    {error && <p className="wb-error" role="alert">{error}</p>}
    <div className="wb-row">
      {task.state === "approval" && <button type="button" className="wb-btn wb-btn-main" disabled={busy} onClick={() => void control("approve")}>同意执行</button>}
      {stop && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void control("cancel")}>{stop}</button>}
      {direct && task.state === "ready" && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void control("redeliver")}>重试送达</button>}
      {!direct && ["queued","approval","ready"].includes(task.state) && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void control("redeliver")}>补敲小叽</button>}
      {v2 && task.state === "stopping" && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void control("cancel")}>重试停止</button>}
      {canRetry(task.state) && !confirmRetry && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setConfirmRetry(true)}>再派一次</button>}
      {confirmRetry && <>
        <span className="wb-hint">会按原文重新派给 {memberLabel(task.memberId)}，确认吗？</span>
        <button type="button" className="wb-btn wb-btn-main" disabled={busy} onClick={() => void control("retry")}>确认再派</button>
        <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setConfirmRetry(false)}>算了</button>
      </>}
    </div>
  </details>;
}
