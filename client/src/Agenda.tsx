import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { ChatMessage } from "./VillaChat";
import { SheetSkeleton } from "./SheetSkeleton";

const FIELDS = actionFields<typeof Actions>();

type Meeting = ApiResponse<typeof api, "createWorkbenchMeeting">;
type ProjectDraft = ApiResponse<typeof api, "draftWorkbenchProject">;
type View = { kind: "list" } | { kind: "create" } | { kind: "meeting"; id: string };

function CreateMeeting({ onCreated }: { onCreated: (meeting: Meeting) => void }) {
  const [question, setQuestion] = useState(() => { try { return sessionStorage.getItem("aihouse:meeting-draft") ?? ""; } catch { return ""; } });
  const [id] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function create() {
    if (!question.trim() || busy) return;
    setBusy(true); setError("");
    try { const m = await api.createWorkbenchMeeting({ id, question: question.trim() });
      try { sessionStorage.removeItem("aihouse:meeting-draft"); } catch { /* 已创建 */ }
      onCreated(m); }
    catch { setError("议题暂时没存上，可以重试。"); }
    finally { setBusy(false); }
  }
  return <form className="round-form" onSubmit={e => { e.preventDefault(); void create(); }}>
    <h3>新会议</h3>
    <label>今天想讨论什么？<textarea rows={4} {...FIELDS.createWorkbenchMeeting.question} value={question} disabled={busy} onChange={e => { setQuestion(e.target.value); try { sessionStorage.setItem("aihouse:meeting-draft", e.target.value); } catch { /* 内存草稿 */ } }} /></label>
    <button className="round-primary" disabled={busy || !question.trim()}>{busy ? "正在保存…" : "保存议题"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function MeetingDetail({ meeting, onUpdate, onProjectDraft, onDelete }: { meeting: Meeting; onUpdate: (meeting: Meeting) => void; onProjectDraft: (draft: ProjectDraft) => void; onDelete: () => void }) {
  const [conclusion, setConclusion] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function perform(action: () => Promise<Meeting>) {
    if (busy) return;
    setBusy(true); setError("");
    try { onUpdate(await action()); }
    catch { setError("这次没有完成，已保存的内容不会丢，可以返回重看或再试。"); }
    finally { setBusy(false); }
  }
  return <section className="wb-meeting">
    <h3>{meeting.question}</h3>
    {!meeting.opinions.length && <button type="button" className="round-primary" disabled={busy} onClick={() => void perform(() => api.generateWorkbenchOpinions({ id: meeting.id }))}>{busy ? "正在准备完整意见…" : "听听大家的意见"}</button>}
    {meeting.opinions.length > 0 && <p className="wb-hint">以下是空间内模拟的意见，未联系真实成员。</p>}
    {meeting.opinions.map(reply => <ChatMessage key={reply.memberId} member={reply.memberId}>{reply.content}</ChatMessage>)}
    {meeting.opinions.length > 0 && !meeting.conclusion && <form className="round-form" onSubmit={e => { e.preventDefault(); if (conclusion.trim()) void perform(() => api.decideWorkbenchMeeting({ id: meeting.id, conclusion: conclusion.trim() })); }}>
      <label>Jade 拍板<textarea rows={4} {...FIELDS.decideWorkbenchMeeting.conclusion} value={conclusion} onChange={e => setConclusion(e.target.value)} disabled={busy} /></label>
      <button className="round-primary" disabled={busy || !conclusion.trim()}>确认并留下结论</button>
    </form>}
    {meeting.conclusion && <article className="room-sticky">
      <h4>Jade 的结论</h4><p className="wb-meeting-text">{meeting.conclusion}</p>
      <div className="wb-meeting-actions">
        <button type="button" className="round-primary" disabled={busy || Boolean(meeting.projectDraft)} onClick={() => void perform(() => api.draftFromWorkbenchMeeting({ id: meeting.id, kind: "project" }))}>{meeting.projectDraft ? "项目草稿已保存" : "转为项目草稿"}</button>
        <button type="button" className="round-primary" disabled={busy || Boolean(meeting.todoDraft)} onClick={() => void perform(() => api.draftFromWorkbenchMeeting({ id: meeting.id, kind: "todo" }))}>{meeting.todoDraft ? "待办草稿已保存" : "转为待办草稿"}</button>
      </div>
    </article>}
    {meeting.projectDraft && <article className="wb-proj-card">
      <strong>项目草稿：{meeting.projectDraft.name}</strong><p className="wb-meeting-text">{meeting.projectDraft.summary}</p>
      <ol>{meeting.projectDraft.steps.map((step, i) => <li key={i}>{i + 1}. {step.title}</li>)}</ol>
      <button type="button" className="round-primary" onClick={() => { if (meeting.projectDraft) onProjectDraft(meeting.projectDraft); }}>查看草稿并立项</button>
    </article>}
    {meeting.todoDraft && <article className="wb-proj-card">
      <strong>待办草稿：{meeting.todoDraft.title}</strong><p className="wb-meeting-text">{meeting.todoDraft.body}</p>
      <small>已保存，尚未安排执行。</small>
    </article>}
    {error && <p role="alert" className="round-warning">{error}</p>}
    {confirmDelete
      ? <span>确定删除这场会议？<button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => {
          void (async () => { setBusy(true);
            try { await api.deleteWorkbenchMeeting({ id: meeting.id }); onDelete(); }
            catch { setError("这场会议没删掉，再试一次。"); setBusy(false); } })();
        }}>确认删除</button>
        <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setConfirmDelete(false)}>算了</button></span>
      : <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setConfirmDelete(true)}>删除这场会议</button>}
  </section>;
}

export function AgendaPanel({ onProjectDraft, initialId }: { initialId?:string; onProjectDraft: (draft: ProjectDraft) => void }) {
  const qc = useQueryClient();
  const [view, setView] = useState<View>(initialId ? {kind:"meeting",id:initialId} : { kind: "list" });
  const query = useQuery({ queryKey: ["workbenchMeetings"], queryFn: () => api.listWorkbenchMeetings({}), refetchOnWindowFocus: false });
  const goList = () => setView({ kind: "list" });
  function saveInCache(meeting: Meeting) {
    void qc.invalidateQueries({ queryKey: ["workbenchCards"] });
    qc.setQueryData<ApiResponse<typeof api, "listWorkbenchMeetings">>(["workbenchMeetings"], old => ({
      meetings: [meeting, ...(old?.meetings ?? []).filter(m => m.id !== meeting.id)].sort((a, b) => b.createdAt - a.createdAt),
    }));
    void qc.invalidateQueries({ queryKey: ["workbenchMeetings"] });
  }
  const back = <button type="button" className="round-back" onClick={goList}>‹ 返回会议</button>;
  if (view.kind === "create") return <>{back}<CreateMeeting onCreated={meeting => { saveInCache(meeting); setView({ kind: "meeting", id: meeting.id }); }}/></>;
  if (view.kind === "meeting") {
    if (query.isPending) return <>{back}<SheetSkeleton/></>;
    const meeting = query.data?.meetings.find(m => m.id === view.id);
    return <>{back}{meeting ? <MeetingDetail key={meeting.id} meeting={meeting} onUpdate={saveInCache} onProjectDraft={onProjectDraft}
        onDelete={() => { void qc.invalidateQueries({ queryKey: ["workbenchMeetings"] }); goList(); }}/> : <p role="status">会议暂时打不开，<button onClick={() => void query.refetch()}>重试</button></p>}</>;
  }
  return <section className="agenda">
    <div className="round-heading"><h3>会议</h3>{!query.data || query.data.meetings.length>0 ?
      <button type="button" className="round-primary" onClick={()=>setView({kind:"create"})}>＋ 新会议</button>:null}</div>
    {query.isPending && <p className="agenda-status" role="status">正在读取会议…</p>}
    {query.isError && <p role="alert">会议暂时打不开。<button onClick={() => void query.refetch()}>重试</button></p>}
      {query.data?.meetings.some(m => m.todoDraft) && <details className="wb-history">
      <summary className="wb-history-toggle">待办草稿（{query.data.meetings.filter(m => m.todoDraft).length}）</summary>
      {query.data.meetings.map(m => m.todoDraft && <button className="round-project" key={m.id} onClick={() => setView({kind:"meeting",id:m.id})}>{m.todoDraft.title} ›</button>)}
    </details>}
    {query.data && !query.data.meetings.length && <div className="agenda-empty">
      <strong>还没有会议</strong><p>新建议题后，可以听听大家的意见。</p>
      <button type="button" className="round-primary" onClick={()=>setView({kind:"create"})}>＋ 新会议</button>
    </div>}
    {query.data?.meetings.map(m => <button className="round-project" key={m.id} onClick={() => setView({ kind: "meeting", id: m.id })}>
      <span><strong>{m.question}</strong><small>{m.conclusion ? "已拍板" : m.opinions.length ? "等你拍板" : "等大家表态"}{m.projectDraft || m.todoDraft ? " · 有草稿" : ""}</small></span><span>›</span>
    </button>)}
  </section>;
}
