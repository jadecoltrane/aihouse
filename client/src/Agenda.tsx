import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { ProjectDetail, ROUND_STATES } from "./RoundTable";
import { DebateDetail, DEBATE_LABELS } from "./DebatePanel";
import { ChatMessage } from "./VillaChat";
import { SheetSkeleton } from "./SheetSkeleton";

type Meeting = ApiResponse<typeof api, "createWorkbenchMeeting">;
type ProjectDraft = ApiResponse<typeof api, "draftWorkbenchProject">;
type View = { kind: "list" } | { kind: "create" } | { kind: "meeting" | "round" | "debate"; id: string };

function LegacyMeetings({ onOpen }: { onOpen: (view: View) => void }) {
  const projects = useQuery({ queryKey: ["roundTable"], queryFn: () => api.listRoundTable({}), staleTime: 30000, refetchOnWindowFocus: false });
  const debates = useQuery({ queryKey: ["debates", "archiveOnly"], queryFn: () => api.listDebates({ archiveOnly: true }), staleTime: 30000, refetchOnWindowFocus: false });
  const items = [
    ...(projects.data?.projects ?? []).map(p => ({ kind: "round" as const, id: p.id, title: p.question, state: ROUND_STATES[p.state] ?? "旧记录", createdAt: p.createdAt })),
    ...(debates.data?.debates ?? []).map(d => ({ kind: "debate" as const, id: d.id, title: d.question, state: DEBATE_LABELS[d.state] ?? "旧记录", createdAt: d.createdAt })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <>
    {(projects.isPending || debates.isPending) && <SheetSkeleton />}
    {(projects.isError || debates.isError || projects.data?.publicUnavailable || debates.data?.publicUnavailable) && <p role="alert">部分旧记录暂时打不开。<button onClick={() => { void projects.refetch(); void debates.refetch(); }}>重试</button></p>}
    {items.map(item => <button key={item.kind + item.id} className="round-project" onClick={() => onOpen({ kind: item.kind, id: item.id })}>
      <span className={"agenda-tag agenda-tag-" + item.kind}>{item.kind === "round" ? "圆桌" : "辩论"}</span>
      <span><strong>{item.title}</strong><small>{item.state}</small></span><span>›</span>
    </button>)}
    {projects.data && debates.data && !items.length && <p className="round-muted">暂无旧会议记录。</p>}
  </>;
}

function CreateMeeting({ onCreated }: { onCreated: (meeting: Meeting) => void }) {
  const [question, setQuestion] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function create() {
    if (!question.trim() || busy) return;
    setBusy(true); setError("");
    try { onCreated(await api.createWorkbenchMeeting({ id, question: question.trim() })); }
    catch { setError("议题暂时没存上，可以重试。"); }
    finally { setBusy(false); }
  }
  return <form className="round-form" onSubmit={e => { e.preventDefault(); void create(); }}>
    <h3>新会议</h3>
    <label>今天想讨论什么？<textarea rows={4} {...FIELDS.createWorkbenchMeeting.question} value={question} disabled={busy} onChange={e => { setQuestion(e.target.value); setId(crypto.randomUUID()); }} /></label>
    <p className="round-muted">大家的文字意见由别墅里的 AI 生成，不会叫醒真实成员或安排工作。</p>
    <button className="round-primary" disabled={busy || !question.trim()}>{busy ? "正在保存…" : "保存议题"}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

function MeetingDetail({ meeting, onUpdate, onProjectDraft }: { meeting: Meeting; onUpdate: (meeting: Meeting) => void; onProjectDraft: (draft: ProjectDraft) => void }) {
  const [conclusion, setConclusion] = useState("");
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
    <p className="round-muted">以下是别墅内置 AI 模拟的四位住户意见，仅供讨论。</p>
    {!meeting.opinions.length && <button type="button" className="round-primary" disabled={busy} onClick={() => void perform(() => api.generateWorkbenchOpinions({ id: meeting.id }))}>{busy ? "正在准备完整意见…" : "听听大家的意见"}</button>}
    {meeting.opinions.map(reply => <ChatMessage key={reply.memberId} member={reply.memberId}>{reply.content}</ChatMessage>)}
    {meeting.opinions.length > 0 && !meeting.conclusion && <form className="round-form" onSubmit={e => { e.preventDefault(); if (conclusion.trim()) void perform(() => api.decideWorkbenchMeeting({ id: meeting.id, conclusion: conclusion.trim() })); }}>
      <label>Jade 拍板<textarea rows={4} {...FIELDS.decideWorkbenchMeeting.conclusion} value={conclusion} onChange={e => setConclusion(e.target.value)} disabled={busy} placeholder="听完大家的看法，你最后怎么决定？" /></label>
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
  </section>;
}

export function AgendaPanel({ onProjectDraft, initialId }: { initialId?:string; onProjectDraft: (draft: ProjectDraft) => void }) {
  const qc = useQueryClient();
  const [view, setView] = useState<View>(initialId ? {kind:"meeting",id:initialId} : { kind: "list" });
  const [legacyOpen, setLegacyOpen] = useState(false);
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
  if (view.kind === "round") return <ProjectDetail id={view.id} onBack={goList} />;
  if (view.kind === "debate") return <DebateDetail id={view.id} onBack={goList} />;
  if (view.kind === "create") return <>{back}<CreateMeeting onCreated={meeting => { saveInCache(meeting); setView({ kind: "meeting", id: meeting.id }); }}/></>;
  if (view.kind === "meeting") {
    if (query.isPending) return <>{back}<SheetSkeleton/></>;
    const meeting = query.data?.meetings.find(m => m.id === view.id);
    return <>{back}{meeting ? <MeetingDetail key={meeting.id} meeting={meeting} onUpdate={saveInCache} onProjectDraft={onProjectDraft}/> : <p role="status">会议暂时打不开，<button onClick={() => void query.refetch()}>重试</button></p>}</>;
  }
  return <section className="agenda">
    <div className="round-heading"><h3>会议</h3><button className="round-primary" onClick={() => setView({ kind: "create" })}>＋ 新会议</button></div>
    {query.isPending && <SheetSkeleton />}
    {query.isError && <p role="alert">会议暂时打不开。<button onClick={() => void query.refetch()}>重试</button></p>}
    {query.data && !query.data.meetings.length && <p className="round-muted">有想听大家意见的事，就开一场会议。</p>}
    {query.data?.meetings.some(m => m.todoDraft) && <details className="wb-history">
      <summary className="wb-history-toggle">待办草稿（{query.data.meetings.filter(m => m.todoDraft).length}）</summary>
      {query.data.meetings.map(m => m.todoDraft && <button className="round-project" key={m.id} onClick={() => setView({kind:"meeting",id:m.id})}>{m.todoDraft.title} ›</button>)}
    </details>}
    {query.data?.meetings.map(m => <button className="round-project" key={m.id} onClick={() => setView({ kind: "meeting", id: m.id })}>
      <span><strong>{m.question}</strong><small>{m.conclusion ? "已拍板" : m.opinions.length ? "等你拍板" : "等大家表态"}{m.projectDraft || m.todoDraft ? " · 有草稿" : ""}</small></span><span>›</span>
    </button>)}
    <details className="agenda-history" open={legacyOpen} onToggle={e => setLegacyOpen(e.currentTarget.open)}>
      <summary>旧圆桌和辩论记录</summary>
      {legacyOpen && <LegacyMeetings onOpen={setView}/>}
    </details>
  </section>;
}
