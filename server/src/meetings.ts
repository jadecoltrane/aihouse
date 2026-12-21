import { defineAction, z } from "@hatch/space-sdk";
import { conversationPrompt } from "./daily-chat-core.mjs";
import { listWorkbenchMeetings, createWorkbenchMeeting, generateWorkbenchOpinions, decideWorkbenchMeeting, draftFromWorkbenchMeeting, deleteWorkbenchMeeting } from "./meeting-store";

const memberShape = z.enum(["chii", "gemini", "grok", "gpt"]);
const opinionShape = z.object({ memberId: memberShape, content: z.string().min(1).max(600) });
const projectDraftShape = z.object({
  name: z.string(), summary: z.string(), steps: z.array(z.object({ title: z.string() })),
});
const todoDraftShape = z.object({ title: z.string(), body: z.string() });
const meetingShape = z.object({
  id: z.string(), question: z.string(), createdAt: z.number(),
  opinions: z.array(opinionShape), conclusion: z.string().nullable(),
  decidedAt: z.number().nullable(),
  projectDraft: projectDraftShape.nullable(), todoDraft: todoDraftShape.nullable(),
});

// Meetings never call the old round-table/debate dispatch, member-status,
// privileged actions, project registration, or the private decision outbox.
export const meetingActions = {
  listWorkbenchMeetings: defineAction({
    description: "Read private meetings; listing never generates opinions or advances a meeting.",
    request: z.object({ limit: z.number().int().min(1).max(100).default(50) }),
    response: z.object({ meetings: z.array(meetingShape) }),
    async handler(ctx, args) { return listWorkbenchMeetings(ctx, args.limit); },
  }),
  createWorkbenchMeeting: defineAction({
    description: "Save Jade's topic only, without contacting real members or creating work.",
    request: z.object({ id: z.string().uuid(), question: z.string().trim().min(1).max(600) }),
    response: meetingShape,
    async handler(ctx, args) {
      const meeting = await createWorkbenchMeeting(ctx, args);
      ctx.invalidateQueries(["workbenchMeetings"]);
      return meeting;
    },
  }),
  generateWorkbenchOpinions: defineAction({
    description: "On an explicit request, generate one complete set of four textual opinions with the built-in AI. No work, tools, dispatch or automatic retry.",
    request: z.object({ id: z.string().uuid() }),
    response: meetingShape,
    async handler(ctx, { id }) {
      const meeting = await generateWorkbenchOpinions(ctx, id, async question => {
        const result = await ctx.inference.complete(JSON.stringify({ question }), {
          schema: z.object({ replies: z.array(opinionShape).length(4) }),
          system: conversationPrompt("group") + "\n这是会议，不是闲聊。对 Jade 的议题，四席各自给出一段独立、完整的人话意见，说明取舍或顾虑。是空间内置 AI 模拟的观点，不声称代表真实成员已上线、调研、做事或改代码。不替 Jade 拍板，不创建项目或派活。",
          timeout_secs: 60,
        });
        return result.replies;
      });
      ctx.invalidateQueries(["workbenchMeetings"]);
      return meeting;
    },
  }),
  decideWorkbenchMeeting: defineAction({
    description: "Save only Jade's explicit meeting conclusion after opinions exist. Never dispatches work or registers a project.",
    request: z.object({ id: z.string().uuid(), conclusion: z.string().trim().min(1).max(400) }),
    response: meetingShape,
    async handler(ctx, args) {
      const meeting = await decideWorkbenchMeeting(ctx, args);
      ctx.invalidateQueries(["workbenchMeetings"]);
      return meeting;
    },
  }),
  deleteWorkbenchMeeting: defineAction({
    description: "Delete one private meeting record permanently; no other state changes.",
    request: z.object({ id: z.string().uuid() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      const result = await deleteWorkbenchMeeting(ctx, args.id);
      ctx.invalidateQueries(["workbenchMeetings"]);
      return result;
    },
  }),
  draftFromWorkbenchMeeting: defineAction({
    description: "Save a project draft or a to-do draft from Jade's recorded conclusion; idempotent, no actual work or project creation.",
    request: z.object({ id: z.string().uuid(), kind: z.enum(["project", "todo"]) }),
    response: meetingShape,
    async handler(ctx, args) {
      const meeting = await draftFromWorkbenchMeeting(ctx, args);
      ctx.invalidateQueries(["workbenchMeetings"]);
      return meeting;
    },
  }),
};
