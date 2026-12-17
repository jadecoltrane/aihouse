import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { ProjectDetail, ProjectForm, ROUND_STATES } from "./RoundTable";
import { DebateDetail, DebateForm, DEBATE_LABELS } from "./DebatePanel";
import { SheetSkeleton } from "./SheetSkeleton";

/**
 * 旧会议记录的唯一展示入口（日常页签暂留）：圆桌和辩论合在同一张列表，
 * 用类型标签区分。本步只收拢入口，不重做会议流程；后续再并入工作台。
 * 已结束/已取消/测试记录折进历史，不霸屏。
 */
type View =
  | { kind: "list" }
  | { kind: "choose" }
  | { kind: "create-round" }
  | { kind: "create-debate" }
  | { kind: "round"; id: string }
  | { kind: "debate"; id: string };

export function AgendaPanel() {
  const qc = useQueryClient();
  const [view, setView] = useState<View>({ kind: "list" });
  const projects = useQuery({ queryKey: ["roundTable"], queryFn: () => api.listRoundTable({}), refetchInterval: 20000, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 30000, gcTime: 30 * 60000 });
  const debates = useQuery({ queryKey: ["debates"], queryFn: () => api.listDebates({}), refetchInterval: 20000, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 30000, gcTime: 30 * 60000 });

  if (view.kind === "round") return <ProjectDetail key={view.id} id={view.id} onBack={() => { setView({ kind: "list" }); void projects.refetch(); }} />;
  if (view.kind === "debate") return <DebateDetail key={view.id} id={view.id} onBack={() => { setView({ kind: "list" }); void debates.refetch(); }} />;
  if (view.kind === "create-round") return <><button className="round-back" onClick={() => setView({ kind: "choose" })}>‹ 返回</button><ProjectForm onCreated={(id) => setView({ kind: "round", id })} /></>;
  if (view.kind === "create-debate") return <><button className="round-back" onClick={() => setView({ kind: "choose" })}>‹ 返回</button><DebateForm onCreated={(id) => { void qc.invalidateQueries({ queryKey: ["debates"] }); setView({ kind: "debate", id }); }} /></>;
  if (view.kind === "choose") return <div className="agenda-choose">
    <button className="round-back" onClick={() => setView({ kind: "list" })}>‹ 返回会议记录</button>
    <h3>新议题类型</h3>
    <button type="button" className="agenda-choice" onClick={() => setView({ kind: "create-round" })}><strong>圆桌立项</strong><span>提一个问题，请大家给意见，最后由你拍板定方案。</span></button>
    <button type="button" className="agenda-choice" onClick={() => setView({ kind: "create-debate" })}><strong>自由辩论</strong><span>点名 2–4 人交锋几轮，看立场怎么变。</span></button>
  </div>;

  type Item = { kind: "round" | "debate"; id: string; title: string; state: string; waiting: boolean; createdAt: string };
  const items: Item[] = [
    ...(projects.data?.projects ?? []).map((p): Item => ({ kind: "round", id: p.id, title: p.question, state: p.waitingForJade ? "讨论中" : p.state === "DECISION" ? "已定下来" : (ROUND_STATES[p.state] ?? p.state), waiting: false, createdAt: p.createdAt })),
    ...(debates.data?.debates ?? []).map((d): Item => ({ kind: "debate", id: d.id, title: d.question, state: DEBATE_LABELS[d.state] ?? d.state, waiting: false, createdAt: d.createdAt })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const loading = projects.isPending && debates.isPending;
  const isHistory = (it: Item) => it.state === "已取消" || it.state === "已归档" || it.state === "已结束" || it.title.includes("联调测试");
  const active = items.filter((it) => !isHistory(it));
  const history = items.filter(isHistory);
  const row = (it: Item) => (
      <button key={it.kind + it.id} className="round-project" onClick={() => setView({ kind: it.kind, id: it.id })}>
        <span className={"agenda-tag agenda-tag-" + it.kind}>{it.kind === "round" ? "圆桌" : "辩论"}</span>
        <span><strong>{it.title}</strong><small>{it.state}</small></span>
        <span>›</span>
      </button>
  );
  return <div className="agenda" aria-label="会议记录">
    <div className="round-heading"><p className="round-muted">圆桌和辩论记录统一收在这里；本步只收拢入口，不改会议流程。</p><button className="round-primary" onClick={() => setView({ kind: "choose" })}>＋ 新议题</button></div>
    {(projects.isError || debates.isError) && <p role="alert">记录暂时打不开。<button onClick={() => { void projects.refetch(); void debates.refetch(); }}>重试</button></p>}
    {(projects.data?.publicUnavailable || debates.data?.publicUnavailable) && <p className="round-muted">记录暂时打不开。</p>}
    {loading && <SheetSkeleton />}
    {!loading && active.length === 0 && <p className="room-empty">现在没有在聊的议题。点右上「＋ 新议题」开一个。</p>}
    {active.map(row)}
    {history.length > 0 && <details className="agenda-history"><summary>历史记录（{history.length}）</summary>{history.map(row)}</details>}
  </div>;
}
