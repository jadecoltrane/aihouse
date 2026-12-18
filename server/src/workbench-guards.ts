// These checks explain rejections. UPDATE also checks the same revision and
// any newly arrived waiting cards at write time.
type Project = {
  revision: number; hostManaged: boolean; archiveState: "ongoing" | "sealed";
  status: "active" | "paused" | "done"; milestonePendingApproval: boolean;
  currentStep: number; totalSteps: number;
};
type Edit = {
  expectedRevision: number; currentStep?: number; status?: Project["status"];
  archiveState?: Project["archiveState"]; steps?: unknown[]; confirmProgress?: boolean;
};

export function checkProjectEdit(project: Project, edit: Edit) {
  if (edit.expectedRevision !== project.revision) throw Error("项目已更新，请刷新后重新核对。");
  if (edit.archiveState !== undefined && project.milestonePendingApproval) {
    throw Error("先核对阶段成果，再调整归类。");
  }
  const progress = edit.currentStep !== undefined || edit.status === "done";
  const guarded = progress || edit.steps !== undefined || edit.status !== undefined;
  if (guarded && (project.hostManaged || project.archiveState === "sealed" ||
      project.status === "done" || project.milestonePendingApproval)) {
    throw Error("这个项目由仓库同步、已封存、已结束或正等确认，不能直接改进度。");
  }
  if (progress && (!edit.confirmProgress || project.status !== "active" || edit.steps ||
      (edit.currentStep !== undefined && (edit.status !== undefined ||
        edit.currentStep > project.currentStep + 1 || edit.currentStep > project.totalSteps)) ||
      (edit.status === "done" && project.currentStep !== project.totalSteps))) {
    throw Error("先核对当前成果，只能逐步登记，最后一步才能结项。");
  }
  return guarded;
}

export function checkDecision(
  row: { revision: number; status: string; seen: number },
  args: { expectedRevision: number; decision: "continue" | "redirect" | "pause" },
) {
  if (row.revision !== args.expectedRevision) throw Error("内容已经变化，请重新核对再拍板。");
  if (row.status !== "waiting") throw Error("这张卡已经拍过板了，刷新看看。");
  if (args.decision !== "pause" && row.seen !== 1) throw Error("这张卡还没看过，先打开看看再拍板。");
}
