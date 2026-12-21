// Only a fresh, matching report may describe work as happening now.
type Project = {id:string; name:string; currentStep:number; mapVersion:string; status:string;
  archiveState:string; milestonePendingApproval:boolean; steps:{id:string;title:string}[]};
type Pulse = {active:boolean; project?:string; stepIndex?:number; stepId?:string; version?:string;
  updatedAt:number; startedAt:number; timeoutMs:number; member:string; stage:string; iter:number};
type Result = {projectId:string|null;stepId:string|null;stepVersion:string|null;stepNumber:number|null};

export function belongsToStep(p:Project,index:number,c:Result) {
  return c.projectId===p.id && c.stepVersion===p.mapVersion && c.stepNumber===index &&
    !!c.stepId && c.stepId===p.steps[index-1]?.id;
}

function expiresAt(h: Pulse) {
  return Math.min(h.updatedAt + 90_000, h.startedAt + h.timeoutMs);
}

// Use the server clock at receipt plus elapsed local time, even across tab sleep.
export function reportTime(serverTime:number | undefined, receivedAt:number, now:number) {
  return serverTime == null ? now : serverTime + Math.max(0, now - receivedAt);
}

export function nextPulseExpiry(pulses:readonly Pulse[], now:number) {
  let next = Infinity;
  for (const pulse of pulses) {
    const end = expiresAt(pulse);
    if (pulse.active && pulse.updatedAt <= now && end > now) next = Math.min(next, end);
  }
  return Number.isFinite(next) ? next - now : null;
}

export function currentPulse<T extends Pulse>(p:Project, pulses:T[], now:number, delayed:boolean) {
  if (delayed || p.status!=="active" || p.archiveState==="sealed" || p.milestonePendingApproval) return;
  return pulses.filter(h=>h.active && h.project===p.name && h.stepIndex===p.currentStep &&
    h.stepId && h.stepId===p.steps[p.currentStep-1]?.id && h.version===p.mapVersion &&
    h.updatedAt<=now && now<expiresAt(h))
    .sort((a,b)=>b.updatedAt-a.updatedAt)[0];
}

export function projectState(p:Project, waiting:number, delayed:boolean, pulse?:Pulse) {
  if (delayed) return "同步延迟";
  if (waiting || p.milestonePendingApproval) return "等你拍板";
  if (p.status==="done") return "已结项";
  if (p.archiveState==="sealed") return "已封存";
  if (p.status==="paused") return "暂挂";
  return pulse?.stage ?? "暂无新动态";
}

export function nextPlan(p:Project) {
  if (p.status==="done") return "所有步骤已结束";
  const next = p.steps[p.currentStep];
  if (!next) return "最后一步 · 等待核对收尾";
  return "计划第 "+(p.currentStep+1)+" 步 · "+next.title;
}

export function consentLabel(effect:string|null, index:number|null) {
  if (effect==="handoff") return "我已完成接棒，确认";
  if (effect==="milestone") return "确认阶段成果";
  if (effect==="record") return "同意登记本步完成";
  if (effect==="advance" && index) return "同意，推进第 "+(index+1)+" 步";
  return "同意卡上方案";
}

export function recentChanges<T extends {seq:number}>(entries:T[],since:number|null) {
  return since===null ? [] : entries.filter(e=>e.seq>since);
}
