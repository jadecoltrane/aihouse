// workbench 拆分（2026-12-21）：sync 职责，纯搬运。
// action 薄封装在 ../workbench.ts。
import { flushPendingDecisionEvents } from "./decisions";
import { ensureAndSyncProjects } from "./projects";
import { deliveryShape, drainWorkbenchReports, heartbeatShape, receiptShape } from "./reports";
import { z } from "@hatch/space-sdk";
import { and, eq, lte } from "drizzle-orm";
import * as schema from "../schema";
import type { Ctx } from "@hatch/space-sdk";

export const syncTable=schema.workbenchSyncSnapshot;

export const SYNC_MAX_AGE=60_000;

export const SYNC_MIN_INTERVAL=8_000;

export const SYNC_LEASE_MS=120_000;

export const snapshotShape=z.object({
  pulses:z.array(heartbeatShape),
  receipts:z.array(receiptShape),
  syncDelayed:z.boolean(),
});

export async function readWorkbenchSnapshot(ctx: Ctx) {
  const [row]=await ctx.db<typeof schema>().select({
    updatedAt:syncTable.updatedAt,snapshotJson:syncTable.snapshotJson,
  }).from(syncTable).where(eq(syncTable.id,1)).limit(1);
  if(row) try {
    const snap=snapshotShape.parse(JSON.parse(row.snapshotJson));
    return {...snap,heartbeat:snap.pulses[0]??null,
      receipts:new Map(snap.receipts.map(r=>[r.cardId,r.delivery])),
      syncDelayed:snap.syncDelayed||Date.now()-row.updatedAt>=SYNC_MAX_AGE};
  } catch { /* do not present invalid/absent snapshots as fresh */ }
  return {pulses:[],heartbeat:null,receipts:new Map<string,z.infer<typeof deliveryShape>>(),syncDelayed:true};
}

export async function syncWorkbench(ctx: Ctx) {
  const db=ctx.db<typeof schema>();
  const now=Date.now();
  const token=crypto.randomUUID();
  const [claim]=await db.update(syncTable).set({leaseToken:token,leaseUntil:now+SYNC_LEASE_MS})
    .where(and(eq(syncTable.id,1),lte(syncTable.leaseUntil,now),lte(syncTable.updatedAt,now-SYNC_MIN_INTERVAL)))
    .returning({id:syncTable.id});
  if(!claim)return {ran:false,syncDelayed:(await readWorkbenchSnapshot(ctx)).syncDelayed};
  try{
    const drained=await drainWorkbenchReports(ctx);
    const sent=await flushPendingDecisionEvents(ctx).catch(()=>false);
    await ensureAndSyncProjects(ctx,drained.hostProjects);
    const syncDelayed=drained.syncDelayed||!sent;
    const [published]=await db.update(syncTable).set({
      updatedAt:Date.now(),
      snapshotJson:JSON.stringify({pulses:drained.pulses,receipts:[...drained.receipts].map(([cardId,delivery])=>({cardId,delivery})),syncDelayed}),
    }).where(and(eq(syncTable.id,1),eq(syncTable.leaseToken,token))).returning({id:syncTable.id});
    return {ran:!!published,syncDelayed:!published||syncDelayed};
  }catch{
    // Keep the previous snapshot, timestamps and original work on disk.
    return {ran:false,syncDelayed:true};
  }finally{
    await db.update(syncTable).set({leaseToken:null,leaseUntil:0})
      .where(and(eq(syncTable.id,1),eq(syncTable.leaseToken,token)));
  }
}

export const changeShape = z.object({
  seq:z.number(), at:z.number(), project:z.string(), label:z.string(), cardId:z.string().nullable(),
});

export const changes = schema.workbenchChanges;
