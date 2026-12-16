import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { TEAM_POLL_MS } from "./houseConfig";
import { MemberHead, relTime, type Figure } from "./team";
import { displaySeats } from "./teamSeats";
import { SheetSkeleton } from "./SheetSkeleton";
import "./workbench.css";

const FIELDS = actionFields<typeof Actions>();

type ListResp = ApiResponse<typeof api, "listWorkbenchCards">;
type Card = ListResp["cards"][number];
type Heartbeat = NonNullable<ListResp["heartbeat"]>;

const STATUS_LABEL: Record<Card["status"], string> = {
  waiting: "停在卡点，等你拍板",
  continued: "已放行继续",
  redirected: "已按新方向",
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

const TIER_LABELS: Record<string, string> = {
  L0: "机器直通 L0",
  L1: "内审 L1",
  L2: "跨家复核 L2",
};

const MODE_LABELS: Record<string, string> = {
  "major-project": "大项目模式",
  "daily-direct": "日常直通",
};

function memberLabel(id: string): string {
  return MEMBER_LABELS[id] ?? id;
}

function figureOfMember(idOrName: string): Figure {
  const s = (idOrName || "").toLowerCase();
  if (s.includes("chii") || s.includes("小叽") || s.includes("叽")) return "chick";
  if (s.includes("gemini") || s.includes("agy")) return "gemini";
  if (s.includes("grok")) return "grok";
  if (s.includes("gpt") || s.includes("astra") || s.includes("codex")) return "codex";
  return "chick";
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
    .filter((l) => !/^(?:几轮里最好的是|这一版未通过|顺手查到|这轮动了|当前规矩文档|原定由|本次按规则走的是)/.test(l));
  const itemized = lines.filter((l) => /^(?:[1-9]\d*[.)、]|[①②③④⑤⑥⑦⑧⑨⑩]|[-·•*]|\s*第\s*\d+\s*轮)/.test(l));
  return itemized.length >= 2 ? itemized.slice(0, 12) : [];
}

/** 历史记录按步骤归档：从标题或正文提取“第 N 步”，无步骤号归入日常直通/零散记录。 */
export function stepGroupOf(card: Pick<Card, "title" | "summary">): string {
  const text = `${card.title}\n${card.summary}`;
  const m = text.match(/第\s*(\d+)(?:\s*\/\s*\d+)?\s*步/);
  if (m?.[1]) return `第 ${m[1]} 步`;
  if (/里程碑/.test(card.title)) return "阶段里程碑";
  return "日常直通与零散记录";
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
 * 卡片色条三段式（色盲友好：暖色系 + 清晰文字标签，绝不刺眼红点轰炸）：
 * 常规卡：待拍板 / 核对中 / 已放行
 * 异常卡：需处理 / 核对中 / 已放行
 */
function cardStripeState(card: Card): {
  isAlert: boolean;
  activeIdx: 0 | 1 | 2;
  labels: [string, string, string];
} {
  const isAlert = card.status === "paused" || /异常暂停|硬伤|退回|申诉|拦下/.test(`${card.title} ${card.summary}`);
  const labels: [string, string, string] = isAlert
    ? ["需处理", "核对中", "已放行"]
    : ["待拍板", "核对中", "已放行"];
  if (card.status === "continued" || card.status === "redirected") {
    return { isAlert, activeIdx: 2, labels };
  }
  if (card.status === "waiting" && card.seen) {
    return { isAlert, activeIdx: 1, labels };
  }
  return { isAlert, activeIdx: 0, labels };
}

/**
 * 工作台顶部三层紧凑 GPS 坐标条：
 * - 第一层主坐标：项目 · 第几步/共几步 · 谁在干（带小头像）
 * - 第二层元信息：模式（大项目/日常直通） · 审级 · 耗时（超时变黄）
 * - 第三层提示（仅在异常/超时/里程碑提醒时显示，无则隐藏）
 * 没任务时整体隐藏，不占屏幕。
 */
function WorkbenchGpsBar({
  heartbeat,
  members,
}: {
  heartbeat: Heartbeat | null;
  members: Array<{ id: string; name: string; status: "working" | "idle"; task: string | null; updated_at: string; animal: Figure }>;
}) {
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
    const modeText = heartbeat.runMode ? MODE_LABELS[heartbeat.runMode] ?? heartbeat.runMode : "大项目模式";
    const tierText = heartbeat.reviewTier ? TIER_LABELS[heartbeat.reviewTier] ?? `审级 ${heartbeat.reviewTier}` : null;
    const tipText = overdue
      ? "这一步已超时，系统会保现场暂停，不会静默硬跑"
      : heartbeat.alertText || heartbeat.milestoneHint || null;

    return (
      <div className={"wb-gps" + (overdue || heartbeat.alertText ? " wb-gps-warn" : "")} role="status" aria-live="polite">
        <div className="wb-gps-row1">
          <span className="wb-gps-avatar-wrap">
            <MemberHead figure={figureOfMember(heartbeat.member)} status="working" size={22} />
            <span className="wb-hb-dot" aria-hidden="true" />
          </span>
          <span className="wb-gps-main">
            <span className="wb-gps-project">{projectName}</span>
            {" · "}
            <strong>{stepText}</strong>
            {" · "}
            <span>{memberLabel(heartbeat.member)} {heartbeat.stage}</span>
          </span>
        </div>
        <div className="wb-gps-row2">
          <span className="wb-gps-chip">{modeText}</span>
          {tierText && <span className="wb-gps-chip">{tierText}</span>}
          <span className="wb-gps-time">
            {formatDurationMs(elapsed)}
            {overdue ? "（已超时）" : ""}
          </span>
        </div>
        {tipText && (
          <div className="wb-gps-row3">
            <span>{tipText}</span>
          </div>
        )}
      </div>
    );
  }

  const working = members.filter((m) => m.status === "working");
  if (!working.length) return null;
  const primary = working[0]!;
  const elapsed = Math.max(0, now - new Date(primary.updated_at).getTime());
  const overdue = elapsed >= 15 * 60000;
  return (
    <div className={"wb-gps" + (overdue ? " wb-gps-warn" : "")} role="status" aria-live="polite">
      <div className="wb-gps-row1">
        <span className="wb-gps-avatar-wrap">
          <MemberHead figure={primary.animal} status="working" size={22} />
          <span className="wb-hb-dot" aria-hidden="true" />
        </span>
        <span className="wb-gps-main">
          <span className="wb-gps-project">粉色别墅</span>
          {" · "}
          <strong>{primary.name}</strong>
          {working.length > 1 ? ` 等 ${working.length} 位` : ""}
          {" 正在干活"}
          {primary.task ? `（${primary.task}）` : ""}
        </span>
      </div>
      <div className="wb-gps-row2">
        <span className="wb-gps-chip">进行中</span>
        <span className="wb-gps-time">
          {formatDurationMs(elapsed)}
          {overdue ? "（已超时）" : ""}
        </span>
      </div>
      {overdue && (
        <div className="wb-gps-row3">
          <span>耗时偏长，可留意是否需要小叽介入核对</span>
        </div>
      )}
    </div>
  );
}

/** 成员陪伴条：只读状态陪伴，谁在干有柔和呼吸光晕，休息中柔和静置；绝不恢复派活入口。 */
function CompanionStrip({
  members,
}: {
  members: Array<{ id: string; name: string; status: "working" | "idle"; animal: Figure }>;
}) {
  if (!members.length) return null;
  return (
    <div className="wb-companions" aria-label="成员陪伴状态（仅展示，不派活）">
      {members.map((m) => (
        <span
          key={m.id}
          className={"wb-companion " + (m.status === "working" ? "wb-companion-working" : "wb-companion-idle")}
          title={`${m.name} · ${m.status === "working" ? "正在干活" : "休息中"}`}
        >
          <MemberHead figure={m.animal} status={m.status} size={22} />
          <span className="wb-companion-name">{m.name}</span>
          <span className="wb-companion-state">{m.status === "working" ? "在忙" : "休息"}</span>
        </span>
      ))}
    </div>
  );
}

function WorkbenchCard({ card }: { card: Card }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [rollbackConfirm, setRollbackConfirm] = useState(false);
  const [rollbackReason, setRollbackReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const items = parseSummaryItems(card.summary);
  const [checkedItems, setCheckedItems] = useState<boolean[]>(() => items.map(() => true));
  const [itemNotes, setItemNotes] = useState<string[]>(() => items.map(() => ""));
  const waiting = card.status === "waiting";
  const url = card.commitSha ? commitUrl(card.commitSha) : null;
  const hasChecklist = waiting && card.seen && items.length >= 2;
  const selectedCount = checkedItems.filter(Boolean).length;
  const isPartialSelection = hasChecklist && selectedCount > 0 && selectedCount < items.length;
  const hasAnyItemNote = hasChecklist && itemNotes.some((s) => s.trim().length > 0);
  const canRequestRollback = waiting && card.seen && (Boolean(card.commitSha) || /最好的是第/.test(card.summary));
  const stripe = cardStripeState(card);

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
        note: decision === "pause" ? undefined : (finalNote ? finalNote.slice(0, 1000) : undefined),
      });
      setRedirecting(false);
      setRollbackConfirm(false);
      setRollbackReason("");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "没拍上板，刷新后再试。");
    } finally {
      setBusy(false);
    }
  }

  function buildItemizedNote(): string {
    const keptLines: string[] = [];
    const heldLines: string[] = [];
    items.forEach((raw, i) => {
      const label = raw.slice(0, 36);
      const remark = (itemNotes[i] ?? "").trim().slice(0, 80);
      const suffix = remark ? `｜说明：${remark}` : "";
      if (checkedItems[i]) keptLines.push(`- 放行：${label}${suffix}`);
      else heldLines.push(`- 暂缓：${label}${suffix}`);
    });
    return [
      `逐条确认：同意放行 ${keptLines.length} 项，暂缓 ${heldLines.length} 项。`,
      ...keptLines,
      ...heldLines,
    ].join("\n").slice(0, 1000);
  }

  function submitPartialApproval() {
    void decide("redirect", buildItemizedNote());
  }

  function submitContinue() {
    if (hasChecklist && hasAnyItemNote) {
      void decide("continue", buildItemizedNote());
    } else {
      void decide("continue");
    }
  }

  function submitRollbackRequest() {
    const bestMatch = card.summary.match(/最好的是第\s*\d+\s*轮（版本\s*[0-9a-f]{7}）/);
    const target = bestMatch ? bestMatch[0] : "上一版或推荐的最好那一版";
    const reason = rollbackReason.trim().slice(0, 200);
    const msg = `拍板申请退回：请小叽安全退回到${target}并保留现场，不要自动强行覆盖工作区。${reason ? `｜原因：${reason}` : ""}`;
    void decide("redirect", msg);
  }

  return (
    <article className={"wb-card" + (waiting && !card.seen ? " wb-unseen" : "")}>
      <div className="wb-stripe" aria-label={`当前阶段：${stripe.labels[stripe.activeIdx]}`}>
        {stripe.labels.map((label, idx) => {
          const isCurrent = idx === stripe.activeIdx;
          const isPassed = idx < stripe.activeIdx;
          const segClass =
            "wb-stripe-seg " +
            (idx === 0
              ? (stripe.isAlert ? "wb-seg-alert" : "wb-seg-wait")
              : idx === 1
                ? "wb-seg-check"
                : "wb-seg-done") +
            (isCurrent ? " wb-seg-active" : isPassed ? " wb-seg-passed" : "");
          return (
            <span key={label} className={segClass}>
              <span className="wb-stripe-bar" aria-hidden="true" />
              <span className="wb-stripe-label">{isCurrent ? `● ${label}` : label}</span>
            </span>
          );
        })}
      </div>

      <div className="wb-meta">
        <span className="wb-actor">
          <MemberHead figure={figureOfMember(card.actor)} status={waiting ? "working" : "idle"} size={20} />
          <span>{memberLabel(card.actor)} · {relTime(card.createdAt)}</span>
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
              <h4>{card.reviewBy ? `${memberLabel(card.reviewBy)} 的评审` : "评审意见"}</h4>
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
          <p className="wb-checklist-title">逐条确认（取消勾选即可暂缓，每条可顺手写一句说明）：</p>
          {items.map((item, idx) => {
            const isChecked = checkedItems[idx] ?? true;
            return (
              <div key={idx} className={"wb-check-row" + (!isChecked ? " wb-check-row-held" : "")}>
                <label className="wb-check-item">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) =>
                      setCheckedItems((prev) => prev.map((v, i) => (i === idx ? e.target.checked : v)))
                    }
                  />
                  <span>
                    <em className="wb-check-tag">{isChecked ? "放行" : "暂缓"}</em>
                    {item}
                  </span>
                </label>
                <input
                  type="text"
                  className="wb-item-note"
                  aria-label={`第 ${idx + 1} 条的一句话说明`}
                  maxLength={80}
                  value={itemNotes[idx] ?? ""}
                  onChange={(e) =>
                    setItemNotes((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={isChecked ? "可补一句放行备注（选填）" : "写一句为什么暂缓或怎么改（选填）"}
                />
              </div>
            );
          })}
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
              <input
                type="text"
                className="wb-rollback-input"
                aria-label="申请退回旧版的原因"
                maxLength={200}
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                placeholder="写一句为什么想退回这一版（选填，小叽会按这句留档处理）"
              />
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
                  onClick={submitContinue}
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
          {card.directionNote
            ? `${card.status === "redirected" ? "你定的新方向" : "你的拍板说明"}：${card.directionNote}`
            : card.status === "continued"
              ? "你点了继续，下一步照卡上写的走。"
              : "你点了先停，这条线停在这里，随时能翻回来看。"}
          {card.decidedAt ? ` · ${relTime(card.decidedAt)}` : ""}
        </p>
      )}
    </article>
  );
}

/** 历史记录按步骤分组（可折叠），避免时间流水账霸屏。 */
function groupHistoryByStep(cards: Card[]): Array<{ stepLabel: string; cards: Card[] }> {
  const map = new Map<string, Card[]>();
  for (const card of cards) {
    const label = stepGroupOf(card);
    const list = map.get(label);
    if (list) list.push(card);
    else map.set(label, [card]);
  }
  return Array.from(map.entries()).map(([stepLabel, groupCards]) => ({ stepLabel, cards: groupCards }));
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
  const memberStatus = useQuery({
    queryKey: ["memberStatus"],
    queryFn: () => api.getMemberStatus({}),
    refetchInterval: TEAM_POLL_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [project, setProject] = useState("全部");
  const [showHistory, setShowHistory] = useState(false);
  const cards = query.data?.cards ?? [];
  const heartbeat = query.data?.heartbeat ?? null;
  const seats = displaySeats(memberStatus.data?.members ?? []);
  const projects = ["全部", ...Array.from(new Set(cards.map(projectOf)))];
  const scoped = project === "全部" ? cards : cards.filter((c) => projectOf(c) === project);
  const waiting = scoped.filter((c) => c.status === "waiting");
  const history = scoped.filter((c) => c.status !== "waiting");
  const historyGroups = groupHistoryByStep(history);
  const unseen = waiting.filter((c) => !c.seen).length;
  return (
    <div className="wb-panel">
      <WorkbenchGpsBar heartbeat={heartbeat} members={seats} />
      <CompanionStrip members={seats} />
      {projects.length > 2 && (
        <nav className="wb-projects" aria-label="按项目看">
          {projects.map((name) => (
            <button key={name} type="button" aria-pressed={project === name} onClick={() => setProject(name)}>{name}</button>
          ))}
        </nav>
      )}
      {scoped.length > 0 && (
        <p className="wb-count" role="status">
          {project === "全部" ? "全部项目" : project}：待你拍板 {waiting.length} 张{unseen > 0 ? `（${unseen} 张还没看）` : ""}，已归档 {history.length} 张。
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
        <p className="room-empty">现在没有等你拍板的事，大家都在安静候命。</p>
      )}
      {waiting.map((c) => (
        <WorkbenchCard key={c.id} card={c} />
      ))}
      {history.length > 0 && (
        <div className="wb-history">
          <button type="button" className="wb-history-toggle" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
            按步骤归档的历史（共 {historyGroups.length} 组 · {history.length} 张）{showHistory ? "收起" : "展开"}
          </button>
          {showHistory && (
            <div className="wb-step-groups">
              {historyGroups.map((group, idx) => (
                <details key={group.stepLabel} className="wb-step-group" open={idx === 0}>
                  <summary className="wb-step-group-head">
                    <span className="wb-step-group-title">{group.stepLabel}</span>
                    <span className="wb-step-group-meta">
                      {group.cards.length} 张 · {STATUS_LABEL[group.cards[0]!.status]}
                    </span>
                  </summary>
                  <div className="wb-step-group-body">
                    {group.cards.map((c) => (
                      <WorkbenchCard key={c.id} card={c} />
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
