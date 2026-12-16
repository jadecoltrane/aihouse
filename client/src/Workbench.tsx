import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
import { relTime } from "./team";
import { SheetSkeleton } from "./SheetSkeleton";
import "./workbench.css";

type Card = ApiResponse<typeof api, "listWorkbenchCards">["cards"][number];

const STATUS_LABEL: Record<Card["status"], string> = {
  waiting: "停在卡点，等你拍板",
  continued: "已继续",
  redirected: "已改方向",
  paused: "先停着",
};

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

function WorkbenchCard({ card }: { card: Card }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const waiting = card.status === "waiting";
  const url = card.commitSha ? commitUrl(card.commitSha) : null;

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
  async function decide(decision: "continue" | "redirect" | "pause") {
    if (decision === "redirect" && !note.trim()) {
      setError("改方向要先写一句：新方向是什么。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.decideWorkbenchCard({
        id: card.id,
        decision,
        note: decision === "redirect" ? note.trim() : undefined,
      });
      setRedirecting(false);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "没拍上板，刷新后再试。");
    } finally {
      setBusy(false);
    }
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
          {redirecting ? (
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
              <button
                type="button"
                className="wb-btn wb-btn-main"
                disabled={busy}
                onClick={() => void decide("continue")}
              >
                继续
              </button>
              <button
                type="button"
                className="wb-btn"
                disabled={busy}
                onClick={() => setRedirecting(true)}
              >
                改方向
              </button>
              <button type="button" className="wb-btn" disabled={busy} onClick={() => void decide("pause")}>
                先停
              </button>
            </div>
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
  const projects = ["全部", ...Array.from(new Set(cards.map(projectOf)))];
  const scoped = project === "全部" ? cards : cards.filter((c) => projectOf(c) === project);
  const waiting = scoped.filter((c) => c.status === "waiting");
  const history = scoped.filter((c) => c.status !== "waiting");
  const unseen = waiting.filter((c) => !c.seen).length;
  return (
    <div className="wb-panel">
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
