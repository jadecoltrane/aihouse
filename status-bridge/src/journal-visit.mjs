// Privacy-only gate for public journal MCP calls:
// - Normal sessions and non-private work: completely open (read or post anytime,
//   in any order — no wakeup prerequisite, no forced context->read->post lock).
// - Private round-table dispatches (S-* with a dispatch ticket): still blocked
//   from touching the public journal so private topics never leak into GitHub.
const JOURNAL_TOOLS = new Set(["room_context", "room_read", "room_post", "room_pass"]);

export function createJournalVisitGate({ ticket, projectId } = {}) {
  const isPrivateDispatch = Boolean(ticket) && /^S-[0-9a-f]{12}$/.test(projectId ?? "");
  return {
    opinionCommitted() { /* no-op: non-private sessions are always open */ },
    begin(tool) {
      if (!JOURNAL_TOOLS.has(tool)) return false;
      if (isPrivateDispatch) throw Error("public journal disabled during private round-table dispatch");
      return true;
    },
    finish() { /* no-op: no single-use visit lockout */ },
  };
}
