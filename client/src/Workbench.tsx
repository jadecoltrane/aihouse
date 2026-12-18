import { decisionLabel, validateSteps } from "./workbenchPolicy";
import { parseSummaryItems } from "../../server/src/workbench-items";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { MemberHead, relTime, type Figure } from "./team";
import { displayMemberName } from "./teamSeats";
import type { MemberChatId } from "./villaInteraction";
import { AgendaPanel } from "./Agenda";
import { OWNER_OPTIONS, ownerSeat, ownerRoute } from "./workbenchOwners";
import { SheetSkeleton } from "./SheetSkeleton";
import "./workbench.css";

const FIELDS = actionFields<typeof Actions>();

type ListResp = ApiResponse<typeof api, "listWorkbenchCards">;
type Card = ListResp["cards"][number];
type WorkbenchProject = NonNullable<ListResp["projects"]>[number];

const PROJECT_STATUS_LABEL: Record<WorkbenchProject["status"], string> = {
  active: "推进中",
  paused: "暂挂",
  done: "已结项",
};

/** 标题旁的归类标签只认 archiveState，与底部归类选择器共用这一处。 */
const PROJECT_CATEGORY_LABEL: Record<WorkbenchProject["archiveState"], string> = {
  ongoing: "正在推进",
  sealed: "已经封存",
};
function projectCategoryLabel(project: Pick<WorkbenchProject, "archiveState">): string {
  return PROJECT_CATEGORY_LABEL[project.archiveState];
}

function repoUrl(repo: string): string | null {
  const clean = repo.trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  if (/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(clean)) return `https://github.com/${clean}`;
  return null;
}

const MEMBER_LABELS: Record<string, string> = {
  chii: "小叽",
  gemini: "Gemini",
  "gemini-web": "Gemini",
  grok: "Grok",
  "gpt-chat": "GPT",
  "gpt-astra": "GPT",
  gpt: "GPT",
};

const MODE_LABELS: Record<string, string> = {
  "major-project": "大项目模式",
  "daily-direct": "日常直通",
};

function memberLabel(id: string): string {
  return MEMBER_LABELS[id] ?? displayMemberName(id);
}

function figureOfMember(idOrName: string): Figure {
  const s = (idOrName || "").toLowerCase();
  if (s.includes("chii") || s.includes("小叽") || s.includes("叽")) return "chick";
  if (s.includes("gemini") || s.includes("agy")) return "gemini";
  if (s.includes("grok")) return "grok";
  if (s.includes("gpt") || s.includes("astra") || s.includes("codex")) return "codex";
  return "chick";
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
function commitUrl(sha: string, repo: string): string | null {
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) return null;
  const url = repoUrl(repo);
  if (!url) return null;
  // A card for another project must never link to aihouse by default.
  const match = url.match(/^https?:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\/?$/i);
  return match?.[1] ? `https://github.com/${match[1].replace(/\.git$/, "")}/commit/${sha}` : null;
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
  if (card.status !== "waiting") {
    labels[2] = decisionLabel(card.status, card.directionNote);
    return { isAlert, activeIdx: 2, labels };
  }
  if (card.status === "waiting" && card.seen) {
    return { isAlert, activeIdx: 1, labels };
  }
  return { isAlert, activeIdx: 0, labels };
}

/**
 * 作品集收割提醒（拍板后出现，Jade 选「接上」）：
 * - 里程碑卡过关：顺口问一句设计手记，写不写都行。
 * - 带取舍的拍板：问一句留不留，留了小叽顺手收进故事板。
 * - 普通卡不自动提醒，只留一个小小的手动「留进作品集」。
 */
function HarvestBox({ card }: { card: Card }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (card.status === "waiting" || card.status === "paused") return null;
  if (card.harvestState === "kept") {
    return (
      <p className="wb-harvest-kept">
        🎞️ 已留进作品集素材，小叽会顺手收进故事板。
        {card.designerNote ? `你的手记原话：「${card.designerNote}」` : ""}
      </p>
    );
  }
  if (card.harvestState === "skipped") return null;

  async function answer(kind: "keep" | "skip") {
    setBusy(true);
    setError("");
    try {
      await api.answerWorkbenchHarvest({
        id: card.id,
        answer: kind,
        designerNote: kind === "keep" && note.trim() ? note.trim().slice(0, 300) : undefined,
      });
      await qc.invalidateQueries({ queryKey: ["workbenchCards"] });
      await qc.invalidateQueries({ queryKey: ["workbenchHistory"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "没存上，刷新后再试。");
    } finally {
      setBusy(false);
    }
  }

  if (!card.harvestKind) {
    return (
      <div>
        <button
          type="button"
          className="wb-harvest-manual"
          disabled={busy}
          onClick={() => void answer("keep")}
        >
          🎞️ 留进作品集
        </button>
        {error && <p role="alert" className="wb-error">{error}</p>}
      </div>
    );
  }

  const isMilestone = card.harvestKind === "milestone";
  return (
    <div className="wb-harvest" role="group" aria-label="作品集收割提醒">
      <p className="wb-harvest-title">
        {isMilestone ? "🎞️ 这一关过了，留进作品集吗？" : "🎞️ 这次拍板值得留进作品集吗？"}
      </p>
      <p className="wb-harvest-hint">
        {isMilestone
          ? "给外人讲这一关，你最得意的一个改动、或者最纠结的取舍是什么？写一句就行，原样留作你的设计手记；不想写直接点「留这个」。"
          : "点「留这个」，小叽就顺手把这次为什么这样选收进故事板，不用你事后再写。"}
      </p>
      {isMilestone && (
        <textarea
          aria-label="设计手记，一句话就行（选填）"
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="比如：最纠结的是……最后我选了……因为……"
        />
      )}
      <div className="wb-row">
        <button type="button" className="wb-btn wb-btn-main" disabled={busy} onClick={() => void answer("keep")}>
          留这个
        </button>
        <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => void answer("skip")}>
          不用留
        </button>
      </div>
      {error && <p role="alert" className="wb-error">{error}</p>}
    </div>
  );
}

function WorkbenchCard({ card, repo }: { card: Card; repo: string }) {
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
  const url = card.commitSha ? commitUrl(card.commitSha, repo) : null;
  const hasChecklist = waiting && card.seen && items.length >= 2;
  const selectedCount = checkedItems.filter(Boolean).length;
  const isPartialSelection = hasChecklist && selectedCount > 0 && selectedCount < items.length;
  const hasAnyItemNote = hasChecklist && itemNotes.some((s) => s.trim().length > 0);
  const canRequestRollback = waiting && card.seen && (Boolean(card.commitSha) || /最好的是第/.test(card.summary));
  const stripe = cardStripeState(card);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["workbenchCards"] });
    await qc.invalidateQueries({ queryKey: ["workbenchHistory"] });
  }
  async function markSeen() {
    setExpanded(true);
    if (card.seen) return;
    try {
      await api.markWorkbenchSeen({ id: card.id, expectedRevision: card.revision });
      await refresh();
    } catch {
      setError("没能记下这次核对，请刷新后重新展开。");
      void refresh();
    }
  }
  async function decide(decision: "continue" | "redirect" | "pause", customNote?: string, withItems = false) {
    const finalNote = (customNote ?? note).trim();
    if (decision === "redirect" && !finalNote && !withItems) {
      setError("改方向要先写一句：新方向是什么。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.decideWorkbenchCard({
        id: card.id,
        decision,
        expectedRevision: card.revision,
        choices: withItems ? items.map((_, index) => ({
          index, approved: checkedItems[index] === true, note: itemNotes[index] ?? "",
        })) : undefined,
        note: decision === "pause" || withItems ? undefined : finalNote || undefined,
      });
      setRedirecting(false);
      setRollbackConfirm(false);
      setRollbackReason("");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "没拍上板，刷新后再试。");
      void refresh();
    } finally {
      setBusy(false);
    }
  }

  function submitPartialApproval() {
    void decide("redirect", undefined, true);
  }

  function submitContinue() {
    if (hasChecklist && hasAnyItemNote) {
      void decide("continue", undefined, true);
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
          <MemberHead figure={figureOfMember(card.actor)} status="idle" size={20} />
          <span>{memberLabel(card.actor)} · {relTime(card.createdAt)}</span>
        </span>
        <span className={"wb-status wb-status-" + card.status}>{decisionLabel(card.status, card.directionNote)}</span>
      </div>

      <h3 className="wb-title"><span className="wb-project">{projectOf(card)}</span>{titleOf(card)}</h3>
      {waiting && !card.seen && <p className="wb-unseen-tag">还没看过 · 没看过不会自动继续</p>}
      <p className="wb-summary">{card.summary}</p>
      {waiting && /里程碑/.test(card.title) && (
        <p className="wb-hint">🎞️ 这是里程碑卡：你拍板过关后，会顺口问你一句设计手记，不想答可以跳过。</p>
      )}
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
              <summary>改动文件和原版</summary>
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
        <>
          <p className="wb-decided">
            {card.directionNote
              ? `你的拍板说明：${card.directionNote}`
              : card.status === "continued"
                ? "已记录你的同意，下一步进展请看后续回执。"
                : "你点了先停，这条线停在这里，随时能翻回来看。"}
            {card.decidedAt ? ` · ${relTime(card.decidedAt)}` : ""}
          </p>
          <HarvestBox card={card} />
        </>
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

type ProjectDraft = ApiResponse<typeof api, "draftWorkbenchProject">;

/** 手动确认立项；会议转来的草稿同样需要确认，不会派活。 */
function ProjectRegisterForm({
  initialDraft,
  onCancel,
  onSaved,
}: {
  initialDraft?: ProjectDraft;
  onCancel: () => void;
  onSaved: (name: string) => void;
}) {
  const qc = useQueryClient();
  const [idea, setIdea] = useState("");
  const [draftReady, setDraftReady] = useState(Boolean(initialDraft));
  const [drafting, setDrafting] = useState(false);
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [repo, setRepo] = useState("");
  const [summary, setSummary] = useState(initialDraft?.summary ?? "");
  const [stepsText, setStepsText] = useState(initialDraft?.steps.map((step, i) => `${i + 1}. ${step.title}`).join("\n") ?? "");
  const { steps: parsedSteps, error: stepsError } = validateSteps(stepsText);
  const [owner, setOwner] = useState("chii");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generateDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!idea.trim() || drafting) return;
    setDrafting(true);
    setError("");
    try {
      const draft = await api.draftWorkbenchProject({ idea: idea.trim() });
      setName(draft.name);
      setSummary(draft.summary);
      setStepsText(draft.steps.map((step, i) => `${i + 1}. ${step.title}`).join("\n"));
      setDraftReady(true);
    } catch {
      setError("草案暂时没生成，保留了你的想法，可以再试一次。");
    } finally {
      setDrafting(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draftReady || busy) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError("先给项目起个名字。");
      return;
    }
    if (stepsError) { setError(stepsError); return; }
    if (parsedSteps.length === 0) {
      setError("至少写 1 个步骤，一行写一步就行。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await api.registerWorkbenchProject({
        name: cleanName,
        repo: repo.trim(),
        summary: summary.trim(),
        origin: "new",
        runMode: "major-project",
        status: "active",
        steps: parsedSteps,
        currentStep: 1,
        currentOwner: ownerRoute(owner),
        milestoneInterval: 3,
      });
      await qc.invalidateQueries({ queryKey: ["workbenchCards"] });
      await qc.invalidateQueries({ queryKey: ["workbenchHistory"] });
      await qc.invalidateQueries({ queryKey: ["workbenchProjects"] });
      onSaved(saved.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "没存上，稍后再试一次。");
    } finally {
      setBusy(false);
    }
  }

  if (!draftReady) return (
    <form className="wb-proj-form" onSubmit={(e) => void generateDraft(e)}>
      <div className="wb-proj-form-head">
        <h4>一句话立项</h4>
        <button type="button" className="wb-expand" onClick={onCancel}>收起</button>
      </div>
      <label className="wb-field">
        <span>你想做什么？</span>
        <textarea rows={3} value={idea} {...FIELDS.draftWorkbenchProject.idea} required disabled={drafting}
          onChange={(e) => setIdea(e.target.value)} placeholder="比如：做一个能记录日常灵感的小网页" />
      </label>
      <p className="wb-proj-form-hint">先写一张草案，你确认后才正式立项。</p>
      {error && <p role="alert" className="wb-error">{error}</p>}
      <div className="wb-row">
        <button className="wb-btn wb-btn-main" type="submit" disabled={drafting || !idea.trim()}>{drafting ? "正在生成…" : "生成立项草案"}</button>
        <button className="wb-btn wb-btn-small" type="button" disabled={drafting} onClick={() => { setError(""); setDraftReady(true); }}>手动填写草案</button>
      </div>
    </form>
  );

  return (
    <form className="wb-proj-form" onSubmit={(e) => void submit(e)}>
      <div className="wb-proj-form-head">
        <h4>立项草案</h4>
        <button type="button" className="wb-expand" onClick={onCancel}>收起</button>
      </div>
      <p className="wb-proj-form-hint">
        确认后从第 1 步登记项目，不会派活。
      </p>
      <label className="wb-field">
        <span>项目名称</span>
        <input
          {...FIELDS.registerWorkbenchProject.name}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="比如：作品集改版"
        />
      </label>
      <label className="wb-field">
        <span>仓库地址（选填）</span>
        <input
          {...FIELDS.registerWorkbenchProject.repo}
          type="text"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="比如：jadecoltrane/Portfolio"
        />
      </label>
      <label className="wb-field">
        <span>一句话说明（选填）</span>
        <input
          {...FIELDS.registerWorkbenchProject.summary}
          type="text"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="这个项目主要做什么、做到哪一步算完成"
        />
      </label>
      <label className="wb-field">
        <span>步骤地图（一行写一步，按顺序填，最多 30 步）</span>
        {stepsError && <span role="alert" className="wb-error">{stepsError}</span>}
        <textarea
          rows={4}
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          placeholder={"1. 第一步做什么\n2. 第二步做什么\n3. 第三步做什么"}
        />
      </label>
      <label className="wb-field">
        <span>负责人</span>
        <select value={owner} onChange={(e) => setOwner(e.target.value)}>
          {OWNER_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="wb-error">{error}</p>}
      <div className="wb-row">
        {!initialDraft && <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => { setError(""); setDraftReady(false); }}>修改一句话</button>}
        <button type="submit" className="wb-btn wb-btn-main" disabled={busy || !!stepsError}>
          {busy ? "正在保存…" : "确认立项"}
        </button>
        <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={onCancel}>
          先不填
        </button>
      </div>
    </form>
  );
}

/** 当前选中项目的步骤地图与进度卡片（支持查看每一步和手动调整当前步骤）。 */
function ProjectProgressCard({ project, waiting, onStepChat }: { project: WorkbenchProject; waiting: boolean; onStepChat?: (memberId: MemberChatId, text: string) => void }) {
  const qc = useQueryClient();
  const [openMap, setOpenMap] = useState(false);
  const [editingSteps, setEditingSteps] = useState(false);
  const [stepsDraft, setStepsDraft] = useState(() =>
    project.steps.map((s) => `${s.index}. ${s.title}`).join("\n"),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const currentItem = project.steps[project.currentStep - 1];
  const doneCount = project.status === "done" ? project.totalSteps : Math.max(0, project.currentStep - 1);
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
      await qc.invalidateQueries({ queryKey: ["workbenchCards"] });
      await qc.invalidateQueries({ queryKey: ["workbenchHistory"] });
      await qc.invalidateQueries({ queryKey: ["workbenchProjects"] });
      setEditingSteps(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "没更新上，刷新后再试。");
      void qc.invalidateQueries({ queryKey: ["workbenchCards"] });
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
          <span className="wb-proj-badge">{MODE_LABELS[project.runMode] ?? "大项目模式"}</span>
        </div>
        {gitUrl && (
          <a className="wb-proj-repo" href={gitUrl} target="_blank" rel="noreferrer">
            {project.repo} ↗
          </a>
        )}
      </div>
      {project.summary && <p className="wb-proj-summary">{project.summary}</p>}
      {project.status !== "active" && <p className="wb-proj-summary">项目状态：{PROJECT_STATUS_LABEL[project.status]}</p>}
      <div className="wb-proj-step-now">
        <span>
          当前第 <strong>{project.currentStep}/{project.totalSteps}</strong> 步：{currentItem?.title ?? `第 ${project.currentStep} 步`}
        </span>
        <span className="wb-proj-pct">已完成 {doneCount}/{project.totalSteps}</span>
      </div>
      <div className="wb-proj-bar-track" aria-hidden="true">
        <span className="wb-proj-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="wb-hint">本步负责人：{memberLabel(stepOwner)}</p>
      <div className="wb-proj-step-actions">
        {project.hostManaged ? <p className="wb-hint">进度随仓库同步，请在成果卡上拍板。</p>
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
      {confirmStep !== null && !locked && project.status === "active" && (
        <div className="wb-hint" role="group" aria-label="核对进度">
          <p>{confirmStep === "done" ? "已核对最后一步，确认结项？" :
            confirmStep > project.currentStep ? "已核对这一步的成果，确认登记完成？" :
            `确认将进度调回第 ${confirmStep} 步？`} 只更新记录，不派活。</p>
          <button type="button" className="wb-btn" disabled={busy} onClick={() => setConfirmStep(null)}>取消</button>
          <button type="button" className="wb-btn wb-btn-main" disabled={busy}
            onClick={() => void patchProject(confirmStep === "done"
              ? { status: "done", confirmProgress: true }
              : { currentStep: confirmStep, confirmProgress: true })}>确认登记</button>
        </div>
      )}
      <div className="wb-proj-card-foot">
        <button
          type="button"
          className="wb-expand"
          aria-expanded={openMap}
          onClick={() => {
            setOpenMap((v) => !v);
            setStepsDraft(project.steps.map((s) => `${s.index}. ${s.title}`).join("\n"));
          }}
        >
          {openMap ? "收起步骤地图" : `查看步骤地图 / 调整当前步（共 ${project.totalSteps} 步）`}
        </button>
      </div>
      {error && <p role="alert" className="wb-error">{error}</p>}
      {openMap && (
        <div className="wb-proj-map">
          <ol className="wb-proj-steps">
            {project.steps.map((step) => {
              const isDone = project.status === "done" || step.index < project.currentStep;
              const isCurrent = project.status !== "done" && step.index === project.currentStep;
              return (
                <li
                  key={step.id}
                  className={
                    "wb-proj-step-item " +
                    (isCurrent ? "wb-step-current" : isDone ? "wb-step-done" : "wb-step-todo")
                  }
                >
                  <span className="wb-step-mark" aria-hidden="true">
                    {isDone ? "✓" : isCurrent ? "●" : "○"}
                  </span>
                  <span className="wb-step-text">
                    第 {step.index} 步：{step.title}
                  </span>
                  {step.index < project.currentStep && !locked && project.status === "active" && (
                    <button
                      type="button"
                      className="wb-step-set"
                      disabled={busy || waiting || project.milestonePendingApproval}
                      onClick={() => setConfirmStep(step.index)}
                    >
                      设为当前步
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="wb-proj-quick-controls">
            <label className="wb-inline-select">
              <span>归类</span>
              <select
                value={project.archiveState}
                disabled={busy || waiting || project.milestonePendingApproval}
                onChange={(e) => void patchProject({ archiveState: e.target.value as "ongoing" | "sealed" })}
              >
                <option value="ongoing">正在推进</option>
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
        </div>
      )}
    </section>
  );
}

function ProjectHistory({ name, repo }: { name: string; repo: string }) {
  const q = useQuery({
    queryKey: ["workbenchHistory", name],
    queryFn: () => api.listWorkbenchHistory({ project: name }),
    refetchOnWindowFocus: false,
  });
  const groups = groupHistoryByStep(q.data?.cards ?? []);
  return <>
    {q.isPending && <SheetSkeleton />}
    {q.isError && <p role="alert">历史暂时打不开。<button onClick={() => void q.refetch()}>重试</button></p>}
    {q.data && !groups.length && <p className="wb-count">还没有归档记录。</p>}
    {groups.map(group => <details key={group.stepLabel} className="wb-step-group">
      <summary className="wb-step-group-head"><span>{group.stepLabel}</span><span>{group.cards.length} 张</span></summary>
      <div className="wb-step-group-body">{group.cards.map(c => <WorkbenchCard key={c.id + ":" + c.revision} card={c} repo={repo} />)}</div>
    </details>)}
  </>;
}

export function WorkbenchPanel({ onStepChat }: { onStepChat?: (memberId: MemberChatId, text: string) => void } = {}) {
  const query = useQuery({
    queryKey: ["workbenchCards"], queryFn: () => api.listWorkbenchCards({}),
    refetchInterval: 20000, refetchOnWindowFocus: false, refetchOnReconnect: false,
    staleTime: 15000, gcTime: 30 * 60000,
  });
  const [view, setView] = useState<"home" | "project" | "meeting" | "new">("home");
  const [project, setProject] = useState("");
  const [draft, setDraft] = useState<ProjectDraft>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const cards = query.data?.cards ?? [];
  const projects = query.data?.projects ?? [];
  const waiting = cards.filter(c => c.status === "waiting");
  const deliveryNotices = (query.data?.deliveries ?? []).filter(d => view === "home" || d.project === project).map(d =>
    <p className={d.delivery === "queued" ? "wb-hint" : "wb-error"} key={d.cardId}>
      {d.title} · 已记录拍板。{d.delivery === "queued" ? "等待后台接收。" :
        (d.delivery === "blocked" ? "已拦下" : d.delivery === "failed" ? "后台处理失败" : "处理结果未确认") + "，请在仓库核对，不会自动重跑。"}
      {view === "home" && <button type="button" className="room-expand" onClick={() => { openProject(d.project); setHistoryOpen(true); }}>查看项目</button>}
    </p>);
  const scopedWaiting = waiting.filter(c => projectOf(c) === project);
  const selected = projects.find(p => p.name === project);
  const unregistered = (query.data?.cardProjects ?? [...new Set(cards.map(projectOf))]).filter(name => !projects.some(p => p.name === name));
  function openProject(name: string) {
    setProject(name); setHistoryOpen(false); setView("project");
  }
  const back = <button className="round-back" onClick={() => setView("home")}>‹ 返回工作台</button>;
  const error = (query.isError || query.data?.syncDelayed) && <p role="alert">{query.data ? "进度暂时没同步上，显示上次记录。" : "工作台暂时没打开。"}<button onClick={() => void query.refetch()}>再试一次</button></p>;
  if (view === "meeting") return <div className="wb-panel">{back}<AgendaPanel onProjectDraft={value => { setDraft(value); setView("new"); }} /></div>;
  if (view === "new") return <div className="wb-panel">{back}<ProjectRegisterForm initialDraft={draft} onCancel={() => setView("home")} onSaved={openProject}/></div>;
  if (view === "project") return <div className="wb-panel">
    {back}{error}{deliveryNotices}
    {selected ? <ProjectProgressCard key={selected.id + ":" + selected.revision} project={selected} waiting={scopedWaiting.length > 0 || !!query.data?.syncDelayed || query.isError} onStepChat={onStepChat} /> : <h3>{project}</h3>}
    <h3 className="wb-section-heading">等你拍板（{scopedWaiting.length}）</h3>
    {scopedWaiting.length ? scopedWaiting.map(c => <WorkbenchCard key={c.id + ":" + c.revision} card={c} repo={selected?.repo ?? ""}/>) : <p className="wb-count">现在没有等你拍板的事。</p>}
    <details className="wb-history" open={historyOpen} onToggle={e => setHistoryOpen(e.currentTarget.open)}>
      <summary className="wb-history-toggle">按步骤归档的历史</summary>
      {historyOpen && <ProjectHistory key={project} name={project} repo={selected?.repo ?? ""}/>}
    </details>
  </div>;

  const projectRow = (p: WorkbenchProject) => {
    const pending = waiting.filter(c => projectOf(c) === p.name);
    return <button key={p.id} type="button" className="wb-proj-mini" onClick={() => openProject(p.name)}>
      <span className="wb-proj-mini-head"><strong>{p.name}</strong><span className={"wb-proj-badge wb-proj-badge-" + p.archiveState}>{projectCategoryLabel(p)}</span></span>
      <span className="wb-proj-mini-step">第 {p.currentStep}/{p.totalSteps} 步 · {p.steps[p.currentStep - 1]?.title ?? "查看步骤"}</span>
      {p.status !== "active" && <span className="wb-proj-mini-step">项目状态：{PROJECT_STATUS_LABEL[p.status]}</span>}
      <span className="wb-proj-mini-step">项目负责人：{memberLabel(p.currentOwner)}</span>
      {pending.length > 0 ? <span className="wb-project-wait">等你拍板 {pending.length} 张{pending.some(c => !c.seen) ? " · 有新结果" : ""}</span> : p.milestonePendingApproval ? <span className="wb-project-wait">阶段成果等你确认</span> : <span className="wb-proj-mini-step">暂无待拍板事项</span>}
      {pending.slice(0, 2).map(c => <span className="wb-proj-mini-step" key={c.id}>{titleOf(c)}</span>)}
    </button>;
  };
  const active = projects.filter(p => p.archiveState === "ongoing");
  const sealed = projects.filter(p => p.archiveState === "sealed");
  return <div className="wb-panel">
    <div className="wb-home-actions">
      <button type="button" className="wb-proj-add-btn" onClick={() => { setDraft(undefined); setView("new"); }}>＋ 新建项目</button>
      <button type="button" className="wb-proj-add-btn" onClick={() => setView("meeting")}>会议{query.data?.meetingCount ? ` · ${query.data.meetingCount} 待拍板` : ""}</button>
    </div>
    {error}{deliveryNotices}{query.isPending && <SheetSkeleton />}
    <h3 className="wb-section-heading">正在推进</h3>
    {query.data && !error && !active.length && <p className="wb-count">还没有正在推进的项目。</p>}
    <div className="wb-proj-overview">{active.map(projectRow)}</div>
    {unregistered.length > 0 && <section>
      <h3 className="wb-section-heading">尚未登记的项目记录</h3>
      <div className="wb-proj-overview">{unregistered.map(name => <button key={name} className="wb-proj-mini" onClick={() => openProject(name)}><strong>{name}</strong><span className="wb-proj-mini-step">等你拍板 {waiting.filter(c => projectOf(c) === name).length} 张</span></button>)}</div>
    </section>}
    <details className="wb-history">
      <summary className="wb-history-toggle">已经封存（{sealed.length}）{sealed.some(p => waiting.some(c => projectOf(c) === p.name)) ? " · 有待拍板事项" : ""}</summary>
      <div className="wb-proj-overview">{sealed.map(projectRow)}</div>
    </details>
  </div>;
}
