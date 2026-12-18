import { decisionLabel, validateSteps } from "./workbenchPolicy";
import { parseSummaryItems } from "../../server/src/workbench-items";
import { belongsToStep, consentLabel, currentPulse, nextPlan, projectState, recentChanges } from "./progress";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  ongoing: "未封存",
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
  const [pausing, setPausing] = useState(false);
  const [pauseNote, setPauseNote] = useState("");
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
  const hasChecklist = waiting && expanded && card.seen && items.length >= 2;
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
        note: withItems ? undefined : decision === "pause" ? pauseNote.trim() || undefined : finalNote || undefined,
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
        !waiting && (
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
            <h4>同意后会怎样</h4>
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
      {waiting && pausing ? (
        <div className="wb-criteria">
          <label>先停的原因（选填）<textarea {...FIELDS.decideWorkbenchCard.note} rows={2} value={pauseNote} onChange={e=>setPauseNote(e.target.value)} placeholder="还缺什么，什么时候再看？" /></label>
          <div className="wb-row"><button className="wb-btn" disabled={busy} onClick={()=>setPausing(false)}>取消</button>
          <button className="wb-btn wb-btn-main" disabled={busy} onClick={()=>void decide("pause")}>确认先停</button></div>
          {error && <p role="alert">{error}</p>}
        </div>
      ) : waiting && (!card.seen || !expanded) ? (
        <div className="wb-actions">
          <div className="wb-row">
            <button type="button" className="wb-btn wb-btn-main" disabled={busy} onClick={() => void markSeen()}>
              展开核对
            </button>
            <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setPausing(true)}>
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
                  {consentLabel(card.effect,card.stepNumber)}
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
              <button type="button" className="wb-btn wb-btn-small" disabled={busy} onClick={() => setPausing(true)}>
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
    const label = card.stepNumber && card.stepVersion
      ? "第 " + card.stepNumber + " 步 · " + card.stepVersion : "旧记录 · " + stepGroupOf(card);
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

type Step = WorkbenchProject["steps"][number];
type Criteria = WorkbenchProject["criteria"][number];
type Pulse = ListResp["pulses"][number];
const stamp = (at:number) => new Date(at).toLocaleString("zh-CN",{
  timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",
});
function StepCriteria({project,step,busy,onSave}:{project:WorkbenchProject;step:Step;busy:boolean;onSave:(item:Criteria)=>void}) {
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
    {editing && <small>只保存在工作台，不会修改仓库任务。</small>}
  </div>;
}

function ProjectProgressCard({ project, waiting, onStepChat, pending, history, pulse, state, review }: {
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
            onChange={e=>setPause(e.target.value)} placeholder="例如，等素材整理好后再继续"/></label>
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
                <p className="wb-hint">计划步骤 · 待前序成果确认，启动情况以实际回执为准。</p>}
              {matches.map(c=><button className="wb-inbox-row" key={c.id} onClick={()=>review(c.id)}>{titleOf(c)} · 去核对 ›</button>)}
              {decisions.map(c=><DecisionRecord key={c.id} card={c} repo={project.repo}/>)}
              {done && !decisions.length && <small>没有直接关联的成果，可在项目历史中查找旧记录。</small>}
              <StepCriteria project={project} step={step} busy={busy} onSave={criteria=>void patchProject({criteria})}/>
              {step.index < project.currentStep && !locked && project.status==="active" &&
                <button className="wb-step-set" disabled={busy} onClick={()=>setConfirmStep(step.index)}>设为当前步</button>}
              {current && (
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
              )}
              {confirmStep!==null && (confirmStep===step.index || (current && (confirmStep==="done" || confirmStep>step.index))) &&
                !locked && project.status === "active" && (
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
            </div>}
          </li>;
        })}
      </ol>
    </section>
  );
}

function useProjectHistory(name:string, enabled:boolean) {
  return useQuery({
    enabled,
    queryKey: ["workbenchHistory", name],
    queryFn: () => api.listWorkbenchHistory({ project: name }),
    refetchOnWindowFocus: false,
  });
}
function DecisionRecord({card,repo}:{card:Card;repo:string}) {
  const [open,setOpen]=useState(false);
  return <details className="wb-log-item" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><small>{card.decidedAt && stamp(Date.parse(card.decidedAt))} · {decisionLabel(card.status,card.directionNote)}</small>{titleOf(card)}</summary>
    {open && <WorkbenchCard card={card} repo={repo}/>}
  </details>;
}
function ProjectHistory({ q, repo }: { q:ReturnType<typeof useProjectHistory>; repo: string }) {
  const groups = groupHistoryByStep(q.data?.cards ?? []);
  return <>
    {q.isPending && <SheetSkeleton />}
    {q.isError && <p role="alert">历史暂时打不开。<button onClick={() => void q.refetch()}>重试</button></p>}
    {q.data && !groups.length && !q.data.changes.length && <p className="wb-count">还没有归档记录。</p>}
    {q.data && q.data.cards.length>0 && <details className="wb-step-group">
      <summary className="wb-step-group-head">按拍板时间查看</summary>
      {[...q.data.cards].sort((a,b)=>(b.decidedAt??"").localeCompare(a.decidedAt??"")).map(c=>
        <DecisionRecord key={c.id} card={c} repo={repo}/>)}
    </details>}
    {q.data?.changes.filter(c=>!c.cardId).map(change=>
      <p className="wb-hint" key={change.seq}>{stamp(change.at)} · {change.label}</p>)}
    {groups.map(group => <details key={group.stepLabel} className="wb-step-group">
      <summary className="wb-step-group-head"><span>{group.stepLabel}</span><span>{group.cards.length} 张</span></summary>
      <div className="wb-step-group-body">{group.cards.map(c => <DecisionRecord key={c.id + ":" + c.revision} card={c} repo={repo} />)}</div>
    </details>)}
  </>;
}

export function WorkbenchPanel({ onStepChat }: { onStepChat?: (memberId: MemberChatId, text: string) => void } = {}) {
  const query = useQuery({
    queryKey: ["workbenchCards"], queryFn: () => api.listWorkbenchCards({}),
    refetchInterval: 20000, refetchOnWindowFocus: true, refetchOnReconnect: true,
    staleTime: 15000, gcTime: 30 * 60000,
  });
  const [view, setView] = useState<"home" | "project" | "meeting" | "new" | "review">("home");
  const [project, setProject] = useState("");
  const [draft, setDraft] = useState<ProjectDraft>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [meetingId,setMeetingId] = useState<string>();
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
  const scopedWaiting = waiting.filter(c => projectOf(c) === project);
  const selected = projects.find(p => p.name === project);
  const unregistered = (query.data?.cardProjects ?? [...new Set(cards.map(projectOf))]).filter(name => !projects.some(p => p.name === name));
  const delayed = query.isError || !!query.data?.syncDelayed;
  const pulses = query.data?.pulses ?? [];
  const serverNow = (query.data?.serverTime ?? Date.now()) + Math.max(0,Date.now()-query.dataUpdatedAt);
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
  const error = (query.isError || query.data?.syncDelayed) && <p role="alert">{query.data ? "进度暂时没同步上，显示上次记录。" : "工作台暂时没打开。"}<button onClick={() => void query.refetch()}>再试一次</button></p>;
  if (view === "meeting") return <div ref={root} className="wb-panel">{back}<AgendaPanel initialId={meetingId} onProjectDraft={value => { setDraft(value); setView("new"); }} /></div>;
  if (view === "new") return <div ref={root} className="wb-panel">{back}<ProjectRegisterForm initialDraft={draft} onCancel={() => setView("home")} onSaved={openProject}/></div>;
  if (view==="review") {
    const card=cards.find(c=>c.id===focused) ?? history.data?.cards.find(c=>c.id===focused);
    return <div ref={root} className="wb-panel">
      <button className="round-back wb-sticky-back" onClick={()=>navigate(returnView,true)}>‹ 返回{returnView==="project"?"项目":"工作台"}</button>
      {error}{deliveryNotices}
      {card ? <WorkbenchCard key={card.id+":"+card.revision} card={card} repo={selected?.repo ?? ""}/>
        : history.isPending ? <SheetSkeleton/> : <p role="status">这张卡暂时打不开，请回项目核对最新记录。</p>}
      <button className="wb-expand" onClick={()=>openProject(project)}>查看「{project}」全部步骤 ›</button>
    </div>;
  }
  if (view === "project") return <div ref={root} className="wb-panel">
    {back}{error}{deliveryNotices}
    {history.isError && <p role="alert">步骤历史暂时没有同步上。<button className="wb-expand" onClick={()=>void history.refetch()}>重试</button></p>}
    {selected ? <ProjectProgressCard key={selected.id + ":" + selected.revision} project={selected}
      waiting={scopedWaiting.length > 0 || delayed} onStepChat={onStepChat} pending={scopedWaiting}
      history={history.data?.cards ?? []} pulse={scopedWaiting.length ? undefined : pulseFor(selected)}
      state={projectState(selected,scopedWaiting.length,delayed,pulseFor(selected))} review={review}/> : <h3>{project}</h3>}
    {!!scopedWaiting.length && <h3 className="wb-section-heading">等你拍板 · {scopedWaiting.length}</h3>}
    {scopedWaiting.map(c=><button key={c.id} className="wb-inbox-row" onClick={()=>review(c.id)}>{titleOf(c)}<span>去核对 ›</span></button>)}
    <details className="wb-history" open={historyOpen} onToggle={e => setHistoryOpen(e.currentTarget.open)}>
      <summary className="wb-history-toggle">拍板记录与步骤历史</summary>
      {historyOpen && <ProjectHistory q={history} repo={selected?.repo ?? ""}/>}
    </details>
  </div>;

  const updated = (p:WorkbenchProject)=>Math.max(Date.parse(p.updatedAt),pulseFor(p)?.updatedAt ?? 0,
    query.data?.changes.find(c=>c.project===p.name)?.at ?? 0);
  const pendingFor = (p:WorkbenchProject)=>waiting.filter(c=>projectOf(c)===p.name);
  const projectRow = (p: WorkbenchProject) => {
    const pending = pendingFor(p);
    const pulse = pending.length ? undefined : pulseFor(p);
    const current = p.steps[p.currentStep-1];
    const state = projectState(p,pending.length,delayed,pulse);
    const note = pending[0] ? titleOf(pending[0]) : p.milestonePendingApproval ? "阶段成果待确认" :
      p.status==="paused" ? p.pauseReason || "尚未填写恢复条件" :
      pulse ? memberLabel(pulse.member)+" · "+pulse.stage+(pulse.iter>1?" · 第 "+pulse.iter+" 轮":"") :
      query.data?.changes.find(c=>c.project===p.name)?.label;
    return <button key={p.id} type="button" className="wb-proj-mini wb-overview-card" onClick={() => openProject(p.name)}>
      <span className="wb-proj-mini-head"><strong>{p.pinned?"★ ":""}{p.name}</strong>
        <span className={"wb-state"+(pending.length?" waiting":pulse?" live":"")}>{state}</span>
      </span>
      <span className="wb-meter"><span className="wb-proj-bar-track">
        <span className="wb-proj-bar-fill" style={{width:100*p.completed.length/p.totalSteps+"%"}}/></span>
        {p.completed.length} / {p.totalSteps} 步完成</span>
      <strong>{p.status==="done"?"最后一步":"第 "+p.currentStep+" 步"} · {current?.title ?? "查看步骤"}</strong>
      {note && <span className="wb-current-note">{note}</span>}
      {p.status!=="done" && <span className="wb-proj-mini-step">{nextPlan(p)}</span>}
      <span className="wb-mini-foot"><span>{memberLabel(current?.owner || p.currentOwner)} 负责 · {relTime(new Date(updated(p)).toISOString())}更新</span>
        <span>{p.archiveState==="sealed"?projectCategoryLabel(p):p.status==="paused"?PROJECT_STATUS_LABEL[p.status]:"看步骤"} ›</span></span>
    </button>;
  };
  const word=search.trim().toLowerCase();
  const visible=projects.filter(p=>(!onlyWaiting || p.milestonePendingApproval || pendingFor(p).length) &&
    [p.name,p.summary,...p.steps.map(s=>s.title)].some(t=>t.toLowerCase().includes(word)))
    .sort((a,b)=>Number(b.pinned)-Number(a.pinned) || (sort==="name"?a.name.localeCompare(b.name,"zh-CN"):updated(b)-updated(a)));
  const pinned = visible.filter(p=>p.pinned);
  const rest = visible.filter(p=>!p.pinned);
  const active = rest.filter(p => p.archiveState === "ongoing" && p.status==="active");
  const paused = rest.filter(p => p.archiveState==="ongoing" && p.status==="paused");
  const finished = rest.filter(p=>p.archiveState==="ongoing" && p.status==="done");
  const sealed = rest.filter(p => p.archiveState === "sealed");
  const other = unregistered.filter(name=>name.toLowerCase().includes(word) && (!onlyWaiting || waiting.some(c=>projectOf(c)===name)));
  const meetingCount=query.data?.meetingCount ?? 0;
  const milestones=projects.filter(p=>p.milestonePendingApproval && !pendingFor(p).length);
  const count=waiting.length+meetingCount+milestones.length;
  const inbox = [
      ...waiting.map(c=><button className="wb-inbox-row" key={c.id} onClick={()=>review(c.id)}>
        <span><small>{projectOf(c)}{!c.seen?" · 未核对":""}</small>{titleOf(c)}</span><span>去核对 ›</span></button>),
      ...milestones.map(p=><button className="wb-inbox-row" key={p.id} onClick={()=>openProject(p.name)}>{p.name} · 阶段成果待确认 ›</button>),
      ...(query.data?.pendingMeetings ?? []).map(m=><button className="wb-inbox-row" key={m.id} onClick={()=>{setMeetingId(m.id);navigate("meeting");}}>
        <span><small>会议 · 等你决定</small>{m.question}</span><span>去拍板 ›</span></button>),
  ];
  const shelf=(label:string,list:WorkbenchProject[])=>list.length>0 && <details className="wb-history" key={label+Boolean(word||onlyWaiting)} open={word||onlyWaiting?true:undefined}>
    <summary className="wb-history-toggle">{label} · {list.length}</summary>
    <div className="wb-proj-overview">{list.map(projectRow)}</div>
  </details>;
  return <div ref={root} className="wb-panel">
    {error}{query.isPending && <SheetSkeleton />}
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
    <div className="wb-home-actions">
      <button type="button" className="wb-proj-add-btn" onClick={() => { setDraft(undefined); navigate("new"); }}>＋ 新建项目</button>
      <button type="button" className="wb-proj-add-btn" onClick={() => {setMeetingId(undefined);navigate("meeting");}}>会议{meetingCount ? " · "+meetingCount+" 待拍板" : ""}</button>
    </div>
    <div className="wb-tools">
      <input type="search" aria-label="搜索全部项目和步骤" value={search} placeholder="搜索项目或步骤" onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="项目排序" value={sort} onChange={e=>sortBy(e.target.value==="name"?"name":"updated")}>
        <option value="updated">最近更新</option><option value="name">按名称</option>
      </select>
      <button aria-pressed={onlyWaiting} onClick={()=>filterWaiting(!onlyWaiting)}>待拍板</button>
    </div>
    {query.data && !visible.length && !other.length && <p className="wb-count">没有符合条件的项目。</p>}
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
