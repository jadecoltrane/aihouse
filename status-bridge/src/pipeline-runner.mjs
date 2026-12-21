// pipeline-runner 门面（2026-12-21 拆分）：多 AI 盲审+自动返修闭环，
// 实现按职责在 runner/ 下（metrics/payloads/loop/reporter/launcher），
// 这里 re-export 保持调用方零改动。三条护栏见 runner/loop.mjs 与 metrics.mjs。
export { assertCardGate, isBetterRound, countVerifyErrors, detectRegression, formatMetricsReport } from "./runner/metrics.mjs";
export { buildMilestoneReportPayload, buildStepChangeRequestPayload, buildHumanHandoffPayload, buildExceptionPausePayload, buildReportPayload } from "./runner/payloads.mjs";
export { runPipeline } from "./runner/loop.mjs";
export { createQueuedReporter } from "./runner/reporter.mjs";
export { createPipelineLauncher, resumeAfterAppeal } from "./runner/launcher.mjs";
