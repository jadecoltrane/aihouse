// workbench 拆分（2026-12-21）：reports 职责，纯搬运。
// action 薄封装在 ../workbench.ts。
import { assertPlainWords, table } from "./cards";
import { hostProjectShape } from "./projects";
import { z } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import * as schema from "../schema";
import type { Ctx } from "@hatch/space-sdk";

// Import the text-only host outbox into the actual waiting-card table.
export const queuedReportShape=z.object({
  stepId:z.string().optional(), stepNumber:z.number().int().positive().optional(),
  stepVersion:z.string().optional(), effect:z.enum(["handoff","milestone","advance","record"]).optional(),
  id:z.string().regex(/^W-[0-9a-f]{32}$/),
  actor:z.string().trim().min(1).max(40),
  title:z.string().trim().min(1).max(120),
  summary:z.string().trim().min(1).max(2000),
  changedFiles:z.array(z.string().trim().min(1).max(300)).max(60),
  reviewBy:z.string().trim().max(40).optional(),
  reviewText:z.string().trim().max(4000).optional(),
  nextStep:z.string().trim().min(1).max(500),
  commitSha:z.string().trim().max(64).optional(),
}).strict();

export const heartbeatShape = z.object({
  stepId:z.string().optional(),version:z.string().optional(),
  trail:z.array(z.object({at:z.number(),member:z.string(),stage:z.string()})).optional(),
  active: z.boolean(),
  project: z.string().optional(),
  member: z.string(),
  stage: z.string(),
  iter: z.number(),
  maxIters: z.number(),
  stepIndex: z.number().optional(),
  totalSteps: z.number().optional(),
  reviewTier: z.enum(["L0", "L1", "L2"]).optional(),
  runMode: z.enum(["major-project", "daily-direct"]).optional(),
  milestoneHint: z.string().optional(),
  alertText: z.string().optional(),
  title: z.string(),
  startedAt: z.number(),
  updatedAt: z.number(),
  timeoutMs: z.number(),
});

export type HeartbeatOut = z.infer<typeof heartbeatShape>;

export const deliveryShape = z.enum(["queued","blocked","failed","unconfirmed"]);

export const receiptShape = z.object({cardId:z.string(), delivery:deliveryShape});

export async function drainWorkbenchReports(ctx:Ctx) {
  const receipts = new Map<string, z.infer<typeof deliveryShape>>();
  const {reports}=await ctx.executePrivileged(privileged.readWorkbenchReports,{});
  const pulses: HeartbeatOut[] = [];
  const hostProjects: unknown[] = [];
  let syncDelayed = false;
  for(const raw of reports){
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "decisionReceipt"){
      const r = receiptShape.safeParse(raw);
      if(r.success) receipts.set(r.data.cardId,r.data.delivery);
      else syncDelayed = true;
      continue;
    }
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "syncDelayed"){
      syncDelayed = true;
      continue;
    }
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "heartbeat"){
      const parsedHb = heartbeatShape.safeParse(raw);
      if(parsedHb.success) pulses.push(parsedHb.data);
      else syncDelayed=true;
      continue;
    }
    if(raw && typeof raw === "object" && (raw as Record<string, unknown>).__kind === "project"){
      if (!hostProjectShape.safeParse(raw).success) syncDelayed = true;
      else hostProjects.push(raw);
      continue;
    }
    const parsed=queuedReportShape.safeParse(raw);
    if(!parsed.success){syncDelayed = true; continue;}
    const r=parsed.data;
    try{
      assertPlainWords({标题:r.title,说明:r.summary,评审:r.reviewText,下一步:r.nextStep});
      if([r.title,r.summary,r.reviewText,r.nextStep,...r.changedFiles].some(s=>s&&/(?:\.aihouse[\\/]+runs|data:image\/|screenshot(?:Path)?)/i.test(s)))continue;
      await ctx.db<typeof schema>().insert(table).values({
        stepId:r.stepId,stepNumber:r.stepNumber,stepVersion:r.stepVersion,effect:r.effect,
        id:r.id,actor:r.actor,title:r.title,summary:r.summary,changedFiles:JSON.stringify(r.changedFiles),
        reviewBy:r.reviewBy??null,reviewText:r.reviewText??null,nextStep:r.nextStep,commitSha:r.commitSha??null,
        screenshotKey:null,screenshotCaption:null,status:"waiting",seen:0,
      }).onConflictDoNothing({target:table.id});
      const ack=await ctx.executePrivileged(privileged.ackWorkbenchReport,{id:r.id});
      if(!ack.ok)syncDelayed=true;
    }catch{syncDelayed = true; /* Keep the file for retry. */}
  }
  pulses.sort((a,b)=>b.updatedAt-a.updatedAt);
  return { heartbeat:pulses[0] ?? null, pulses, hostProjects, syncDelayed, receipts };
}
