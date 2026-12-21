// Workbench 拆分（2026-12-21）：Card，纯搬运。主体组合在 ../Workbench.tsx。
import { parseSummaryItems } from "../../../server/src/workbench-items";
import { api } from "../api";
import { consentLabel } from "../progress";
import { MemberHead, relTime } from "../team";
import { decisionLabel } from "../workbenchPolicy";
import { workbenchCardsKey } from "../workbenchQueries";
import { FIELDS, cardStripeState, commitUrl, figureOfMember, memberLabel, projectOf, stepGroupOf, titleOf, type Card } from "./shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

/**
 * 作品集收割提醒（拍板后出现，Jade 选「接上」）：
 * - 里程碑卡过关：顺口问一句设计手记，写不写都行。
 * - 带取舍的拍板：问一句留不留，留了小叽顺手收进故事板。
 * - 普通卡不自动提醒，只留一个小小的手动「留进作品集」。
 */
export function HarvestBox({ card }: { card: Card }) {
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
      await qc.invalidateQueries({ queryKey:workbenchCardsKey });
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
      {isMilestone && (
        <textarea
          aria-label="设计手记，一句话就行（选填）"
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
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

export function WorkbenchCard({ card, repo }: { card: Card; repo: string }) {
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
    await qc.invalidateQueries({ queryKey:workbenchCardsKey });
    await qc.invalidateQueries({ queryKey: ["workbenchHistory"] });
  }
  async function markSeen() {
    setExpanded(true);
    if (card.seen || !waiting) return; // 已拍板卡只展开，不标记（审计 P1）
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
      {waiting && !card.seen && <p className="wb-unseen-tag">还没看过</p>}
      <p className="wb-summary">{card.summary}</p>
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
          <p className="wb-checklist-title">逐条确认</p>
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
                />
              </div>
            );
          })}
        </div>
      )}
      {waiting && pausing ? (
        <div className="wb-criteria">
          <label>先停的原因（选填）<textarea {...FIELDS.decideWorkbenchCard.note} rows={2} value={pauseNote} onChange={e=>setPauseNote(e.target.value)} /></label>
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
                    <input
                type="text"
                className="wb-rollback-input"
                aria-label="申请退回旧版的原因"
                maxLength={200}
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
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

/** 历史记录按步骤分组（可折叠），避免时间流水账霸屏。 */
export function groupHistoryByStep(cards: Card[]): Array<{ stepLabel: string; cards: Card[] }> {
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
