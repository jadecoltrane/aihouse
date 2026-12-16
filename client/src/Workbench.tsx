import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { TEAM_POLL_MS } from "./houseConfig";
import { relTime } from "./team";
import { SheetSkeleton } from "./SheetSkeleton";
import "./workbench.css";

const FIELDS = actionFields<typeof Actions>();

type ListResp = ApiResponse<typeof api, "listWorkbenchCards">;
type Card = ListResp["cards"][number];
type Heartbeat = NonNullable<ListResp["heartbeat"]>;

const STATUS_LABEL: Record<Card["status"], string> = {
  waiting: "停在卡点，等你拍板",
  continued: "已继续",
  redirected: "已改方向",
  paused: "先停着",
};

const MEMBER_LABELS: Record<string, string> = {
  chii: "小叽",
  gemini: "Gemini",
  "gemini-web": "Gemini 网页",
  grok: "Grok",
  "gpt-chat": "GPT 网页",
  "gpt-astra": "GPT 命令行",
};

function memberLabel(id: string): string {
  return MEMBER_LABELS[id] ?? id;
}

function formatDurationMs(ms: number): string {
  const mins = Math.max(0, Math.floor(ms / 60000));
  if (mins < 1) return "刚开始";
  if (mins < 60) return `已耗时 ${mins} 分钟`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `已耗时 ${h} 小时 ${m} 分` : `已耗时 ${h} 小时`;
}

/** 从汇总卡正文里提取可逐条确认的条目（至少 2 条才显示勾选框，避免单条画蛇添足）。 */
export function parseSummaryItems(summary: string): string[] {
  const lines = summary
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^(?:几轮里最好的是|这一版未通过|顺手查到|这轮动了|当前规矩文档|原定由)/.test(l));
  const itemized = lines.filter((l) => /^(?:[1-9]\d*[.)、]|[①②③④⑤⑥⑦⑧⑨⑩]|[-·•*]|\s*第\s*\d+\s*轮)/.test(l));
  return itemized.length >= 2 ? itemized.slice(0, 12) : [];
}

/** 仓库版本号链接：仓库是成员干活的地方，卡只负责把人带回原版看。 */
function commitUrl(sha: string): string | null {
  return /^[0-9a-f]{7,40}$/i.test(sha)
    ? `https://github.com/jadecoltrane/aihouse/commit/${sha}`
    : null;
}

/** 项目标签：标题带 [项目名] 前缀就用它，没带默认粉色别墅。 */
function projectOf(card: Card): string {
  const m = card.title.match(/^\[([^\]]+)\]\s*/);
  return m?.[1]?.trim() || "粉色别墅";
}
function titleOf(card: Card): string {
  return card.title.replace(/^\[[^\]]+\]\s*/, "");
}

/**
 * 工作台顶部一行 GPS 坐标条（与心跳条合并为唯一一行）：
 * 有任务时一眼看清：哪个项目、第几步/共几步、当前谁在干、审级 L 几、耗时/是否超时；
 * 没任务时完全隐藏，不占空间。
 */
function WorkbenchGpsBar({ heartbeat }: { heartbeat: Heartbeat | null }) {
  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    refetchInterval: TEAM_POLL_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const now = Date.now();
  if (heartbeat?.active) {
    const elapsed = Math.max(0, now - heartbeat.startedAt);
    const overdue = elapsed >= (heartbeat.timeoutMs || 15 * 60000);
    const projectName =
      heartbeat.project?.trim() ||
      heartbeat.title.match(/^\[([^\]]+)\]/)?.[1]?.trim() ||
      "粉色别墅";
    const stepText =
      typeof heartbeat.stepIndex === "number" && typeof heartbeat.totalSteps === "number" && heartbeat.totalSteps > 0
        ? `第 ${heartbeat.stepIndex}/${heartbeat.totalSteps} 步`
        : `第 ${heartbeat.iter}/${heartbeat.maxIters} 轮`;
    const tierText = heartbeat.reviewTier ? `审级 ${heartbeat.reviewTier}` : null;
    return (
      <div className={"wb-heartbeat" + (overdue ? " wb-heartbeat-warn" : "")} role="status" aria-live="polite">
        <span className="wb-hb-dot" aria-hidden="true" />
        <span className="wb-hb-text">
          <span className="wb-gps-project">{projectName}</span>
          {" · "}
          {stepText}
          {" · "}
          <strong>{memberLabel(heartbeat.member)}</strong>
          {" "}
          {heartbeat.stage}
          {tierText ? ` · ${tierText}` : ""}
          {" · "}
          {formatDurationMs(elapsed)}
          {overdue ? "（已超时）" : ""}
        </span>
      </div>
    );
  }
  const working = (memberStatus.data?.members ?? []).filter((m) => m.status === "working");
  if (!working.length) return null;
  const primary = working[0]!;
  const elapsed = Math.max(0, now - new Date(primary.updated_at).getTime());
  const overdue = elapsed >= 15 * 60000;
  return (
    <div className={"wb-heartbeat" + (overdue ? " wb-heartbeat-warn" : "")} role="status" aria-live="polite">
      <span className="wb-hb-dot" aria-hidden="true" />
      <span className="wb-hb-text">
        <span className="wb-gps-project">粉色别墅</span>
        {" · "}
        <strong>{primary.name}</strong>
        {working.length > 1 ? ` 等 ${working.length} 位` : ""}
        正在干活
        {primary.task ? `（${primary.task}）` : ""}
        {" · "}
        {formatDurationMs(elapsed)}
        {overdue ? "（已超时）" : ""}
      </span>
    </div>
  );
}

function WorkbenchCard({ card }: { card: Card }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [rollbackConfirm, setRollbackConfirm] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const items = parseSummaryItems(card.summary);
  const [checkedItems, setCheckedItems] = useState<boolean[]>(() => items.map(() => true));
  const waiting = card.status === "waiting";
  const url = card.commitSha ? commitUrl(card.commitSha) : null;
  const hasChecklist = waiting && card.seen && items.length >= 2;
  const selectedCount = checkedItems.filter(Boolean).length;
  const isPartialSelection = hasChecklist && selectedCount > 0 && selectedCount < items.length;
  const canRequestRollback = waiting && card.seen && (Boolean(card.commitSha) || /最好的是第/.test(card.summary));

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["workbenchCards"] });
  }
  async function markSeen() {
    setExpanded(true);
    if (card.seen) return;
    try {
      await api.markWorkbenchSeen({ id: card.id });
      await refresh();
    } catch {
      /* 标记没存上也不挡着看内容，下次展开会再试 */
    }
  }
  async function decide(decision: "continue" | "redirect" | "pause", customNote?: string) {
    const finalNote = (customNote ?? note).trim();
    if (decision === "redirect" && !finalNote) {
      setError("改方向要先写一句：新方向是什么。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.decideWorkbenchCard({
        id: card.id,
        decision,
        note: decision === "redirect" ? finalNote.slice(0, 500) : undefined,
      });
      setRedirecting(false);
      setRollbackConfirm(false);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "没拍上板，刷新后再试。");
    } finally {
      setBusy(false);
    }
  }
  function submitPartialApproval() {
    const kept = items.filter((_, i) => checkedItems[i]).map((s) => s.slice(0, 36));
    const held = items.filter((_, i) => !checkedItems[i]).map((s) => s.slice(0, 36));
    const msg = `逐条确认：同意放行 ${kept.length} 项（${kept.join("；")}）；暂缓 ${held.length} 项（${held.join("；")}），请先拆开处理，不要整筐一起发。`;
    void decide("redirect", msg);
  }
  function submitRollbackRequest() {
    const bestMatch = card.summary.match(/最好的是第\s*\d+\s*轮（版本\s*[0-9a-f]{7}）/);
    const target = bestMatch ? bestMatch[0] : "上一版或推荐的最好那一版";
    void decide("redirect", `拍板申请退回：请小叽安全退回到${target}并保留现场，不要自动强行覆盖工作区。`);
  }

  return (
    <article className={"wb-card" + (waiting && !card.seen ? " wb-unseen" : "")}>
      <div className="wb-meta">
        <span>
          {card.actor} · {relTime(card.createdAt)}
        </span>
        <span className={"wb-status wb-status-" + card.status}>{STATUS_LABEL[card.status]}</span>
      </div>
      <h3 className="wb-title"><span className="wb-project">{projectOf(card)}</span>{titleOf(card)}</h3>
      {waiting && !card.seen && <p className="wb-unseen-tag">还没看过 · 没看过不会自动继续</p>}
      <p className="wb-summary">{card.summary}</p>
      {card.screenshotUrl && (
        <figure className="wb-shot">
          <img src={card.screenshotUrl} alt={card.screenshotCaption ?? "这一步的画面截图"} loading="lazy" />
          {card.screenshotCaption && <figcaption>{card.screenshotCaption}</figcaption>}
        </figure>
      )}
      {!expanded ? (
        (card.seen || !waiting) && (
          <button type="button" className="wb-expand" onClick={() => void markSeen()}>
            展开看改动和评审
          </button>
        )
      ) : (
        <div className="wb-detail">
          {(card.changedFiles.length > 0 || url) && (
            <details className="wb-tech">
              <summary>技术详情</summary>
              {card.changedFiles.length > 0 && (
                <ul className="wb-files">
                  {card.changedFiles.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
              {url && (
                <a className="wb-commit" href={url} target="_blank" rel="noreferrer">
                  在仓库里看这一版（{card.commitSha!.slice(0, 7)}）↗
                </a>
              )}
            </details>
          )}
          {card.reviewText && (
            <div>
              <h4>{card.reviewBy ? `${card.reviewBy} 的评审` : "评审意见"}</h4>
              <p className="wb-review">{card.reviewText}</p>
            </div>
          )}
          <div>
            <h4>下一步想做什么</h4>
            <p>{card.nextStep}</p>
            {card.nextIfNot && <p className="wb-muted">不做会怎样：{card.nextIfNot}</p>}
          </div>
          <button type="button" className="wb-expand" onClick={() => setExpanded(false)}>
            收起
          </button>
        </div>
      )}
      {hasChecklist && (
        <div className="wb-checklist" role="group" aria-label="逐条确认放行">
          <p className="wb-checklist-title">逐条确认（不想一起发的取消勾选即可单独拦下）：</p>
          {items.map((item, idx) => (
            <label key={idx} className="wb-check-item">
              <input
                type="checkbox"
                checked={checkedItems[idx] ?? true}
                onChange={(e) =>
                  setCheckedItems((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                }
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      )}
      {waiting && !card.seen ? (
        <div className="wb-actions">
          <div className="wb-row">
            <button type="button" className="wb-btn wb-btn-main" disabled={busy} onClick={() => void markSeen()}>
              展开核对
            </button>
            <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void decide("pause")}>
              先停
            </button>
          </div>
          {error && <p role="alert" className="wb-error">{error}</p>}
        </div>
      ) : waiting ? (
        <div className="wb-actions">
          {rollbackConfirm ? (
            <div className="wb-rollback-box">
              <p className="wb-hint">不会自动删掉本地改动。点确认后会通知小叽帮你安全退回推荐版本并保留现场。</p>
              <div className="wb-row">
                <button type="button" className="wb-btn wb-btn-warn" disabled={busy} onClick={submitRollbackRequest}>
                  确认申请退回旧版
                </button>
                <button type="button" className="wb-btn" disabled={busy} onClick={() => setRollbackConfirm(false)}>
                  算了
                </button>
              </div>
            </div>
          ) : redirecting ? (
            <div className="wb-redirect">
              <textarea
                {...FIELDS.decideWorkbenchCard.note}
                aria-label="新方向，一句话说清"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="新方向是什么？写一句，成员按这个走。"
              />
              <div className="wb-row">
                <button type="button" className="wb-btn wb-btn-main" disabled={busy} onClick={() => void decide("redirect")}>
                  按新方向走
                </button>
                <button type="button" className="wb-btn" disabled={busy} onClick={() => setRedirecting(false)}>
                  先不改
                </button>
              </div>
            </div>
          ) : (
            <div className="wb-row">
              {isPartialSelection ? (
                <button
                  type="button"
                  className="wb-btn wb-btn-main"
                  disabled={busy}
                  onClick={submitPartialApproval}
                >
                  只放行勾选的（{selectedCount}/{items.length}）
                </button>
              ) : (
                <button
                  type="button"
                  className="wb-btn wb-btn-main"
                  disabled={busy || (hasChecklist && selectedCount === 0)}
                  onClick={() => void decide("continue")}
                >
                  继续
                </button>
              )}
              <button
                type="button"
                className="wb-btn"
                disabled={busy}
                onClick={() => setRedirecting(true)}
              >
                改方向
              </button>
              {canRequestRollback && (
                <button
                  type="button"
                  className="wb-btn wb-btn-small"
                  disabled={busy}
                  onClick={() => setRollbackConfirm(true)}
                >
                  退回旧版
                </button>
              )}
              <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void decide("pause")}>
                先停
              </button>
            </div>
          )}
          {hasChecklist && selectedCount === 0 && (
            <p className="wb-hint">当前一项都没勾，请至少勾选一项，或点「改方向」/「先停」。</p>
          )}
          {error && <p role="alert" className="wb-error">{error}</p>}
        </div>
      ) : (
        <p className="wb-decided">
          {card.status === "redirected" && card.directionNote
            ? `你定的新方向：${card.directionNote}`
            : card.status === "continued"
              ? "你点了继续，下一步照卡上写的走。"
              : "你点了先停，这条线停在这里，随时能翻回来看。"}
          {card.decidedAt ? ` · ${relTime(card.decidedAt)}` : ""}
        </p>
      )}
    </article>
  );
}

export function WorkbenchPanel() {
  const query = useQuery({
    queryKey: ["workbenchCards"],
    queryFn: () => api.listWorkbenchCards({}),
    refetchInterval: 20000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 15000,
    gcTime: 30 * 60000,
  });
  const [project, setProject] = useState("全部");
  const [showHistory, setShowHistory] = useState(false);
  const cards = query.data?.cards ?? [];
  const heartbeat = query.data?.heartbeat ?? null;
  const projects = ["全部", ...Array.from(new Set(cards.map(projectOf)))];
  const scoped = project === "全部" ? cards : cards.filter((c) => projectOf(c) === project);
  const waiting = scoped.filter((c) => c.status === "waiting");
  const history = scoped.filter((c) => c.status !== "waiting");
  const unseen = waiting.filter((c) => !c.seen).length;
  return (
    <div className="wb-panel">
      <WorkbenchGpsBar heartbeat={heartbeat} />
      {projects.length > 2 && (
        <nav className="wb-projects" aria-label="按项目看">
          {projects.map((name) => (
            <button key={name} type="button" aria-pressed={project === name} onClick={() => setProject(name)}>{name}</button>
          ))}
        </nav>
      )}
      {scoped.length > 0 && (
        <p className="wb-count" role="status">
          {project === "全部" ? "全部项目" : project}：待你拍板 {waiting.length} 张{unseen > 0 ? `（${unseen} 张还没看）` : ""}，已处理 {history.length} 张。
        </p>
      )}
      {query.isError && (
        <p role="alert">
          工作台暂时没打开，<button type="button" onClick={() => void query.refetch()}>再试一次</button>
        </p>
      )}
      {!query.data && !query.isError && <SheetSkeleton />}
      {query.data && cards.length === 0 && (
        <p className="room-empty">还没有工作卡。成员在仓库里做完一步、评审完，卡就会出现在这里等你拍板。</p>
      )}
      {query.data && cards.length > 0 && waiting.length === 0 && (
        <p className="room-empty">现在没有等你拍板的事。</p>
      )}
      {waiting.map((c) => (
        <WorkbenchCard key={c.id} card={c} />
      ))}
      {history.length > 0 && (
        <div className="wb-history">
          <button type="button" className="wb-history-toggle" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
            历史记录（{history.length}）{showHistory ? "收起" : "展开"}
          </button>
          {showHistory && history.map((c) => (
            <WorkbenchCard key={c.id} card={c} />
          ))}
        </div>
      )}
    </div>
  );
}
