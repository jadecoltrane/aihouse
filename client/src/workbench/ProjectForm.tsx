// Workbench 拆分（2026-12-21）：ProjectForm，纯搬运。主体组合在 ../Workbench.tsx。
import { api } from "../api";
import { OWNER_OPTIONS, ownerRoute } from "../workbenchOwners";
import { validateSteps } from "../workbenchPolicy";
import { workbenchCardsKey } from "../workbenchQueries";
import { FIELDS, type ProjectDraft } from "./shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

/** 手动确认立项；会议转来的草稿同样需要确认，不会派活。 */
export function ProjectRegisterForm({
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
      await qc.invalidateQueries({ queryKey:workbenchCardsKey });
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
          onChange={(e) => setIdea(e.target.value)} />
      </label>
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
      <label className="wb-field">
        <span>项目名称</span>
        <input
          {...FIELDS.registerWorkbenchProject.name}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="wb-field">
        <span>仓库地址（选填）</span>
        <input
          {...FIELDS.registerWorkbenchProject.repo}
          type="text"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
        />
      </label>
      <label className="wb-field">
        <span>一句话说明（选填）</span>
        <input
          {...FIELDS.registerWorkbenchProject.summary}
          type="text"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
      </label>
      <label className="wb-field">
        <span>步骤地图（一行写一步，按顺序填，最多 30 步）</span>
        {stepsError && <span role="alert" className="wb-error">{stepsError}</span>}
        <textarea
          rows={4}
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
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
