// Journal service: one implementation for local bridge and space actions.
// The public room-journal branch is strictly journal-only (house_context.json,
// room.json, cursors.json, archive/YYYY-MM-DD.json); no workbench decisions,
// debates, round-table archives, timers, tasks, or lease hooks belong here.
import { Buffer } from "node:buffer";

const REPO = "jadecoltrane/aihouse";
const BRANCH = "room-journal";
const ROOT = "room/";
const MEMBERS = ["chii", "gemini", "gpt-chat", "gpt-astra", "grok"];
const PATHS = ["house_context.json", "room.json", "cursors.json"];
const HOUR = 3600000;

// Relaxed anti-spam ceilings:
// - 60 notes/day house-wide (UTC+8): plenty for 5 residents to jot a quick note
//   whenever they finish real work (~12 notes/resident/day), while still capping
//   accidental infinite-loop scripts from spamming GitHub commits.
// - 1-minute per-resident cooldown: prevents double-submit bursts from retries
//   within a few seconds without blocking normal post-task notes.
export const HOUSE_DAILY_LIMIT = 60;
export const RESIDENT_COOLDOWN_MS = 60 * 1000;

const compact = value => JSON.stringify(value);
const pretty = value => JSON.stringify(value, null, 2) + "\n";
// A UTF-8 byte ceiling is conservative for byte-based tokenizers. It is
// NOT an actual model token count; label it as an upper bound everywhere.
export const tokenUpperBound = value => Buffer.byteLength(typeof value === "string" ? value : compact(value));
const dayOf = time => new Date(time + 8 * HOUR).toISOString().slice(0, 10);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
function member(id) { if (!MEMBERS.includes(id)) fail("unknown resident"); return id; }
function line(value, max, field) {
  if (typeof value !== "string" || !value.trim() || Array.from(value.trim()).length > max) fail(field + " exceeds limit or is empty");
  return value.trim();
}
function deriveSummary(body) {
  const chars = Array.from(body.trim());
  return chars.length <= 18 ? chars.join("") : chars.slice(0, 16).join("") + "……";
}
function validateContext(value) {
  if (!value || !Array.isArray(value.rules) || !value.rules.every(x => typeof x === "string" && x.trim()) ||
      !Array.isArray(value.residents) || !Array.isArray(value.memories) || typeof value.mood !== "string") fail("invalid house context");
  if (tokenUpperBound(value) > 800) fail("house context exceeds 800-token conservative ceiling");
  return value;
}

export function createRoomService({ token = process.env.ROOM_GITHUB_TOKEN, fetcher = fetch, now = Date.now } = {}) {
  const api = "https://api.github.com/repos/" + REPO;
  let cache = null, tail = Promise.resolve();
  async function github(path, { method = "GET", body, etag } = {}) {
    const headers = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
    if (token) headers.authorization = "Bearer " + token;
    if (etag) headers["if-none-match"] = etag;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetcher(api + path, { method, headers, body: body === undefined ? undefined : compact(body), signal: AbortSignal.timeout(15000) });
    if (res.status === 304) return { unchanged: true };
    if (!res.ok) fail("journal GitHub request failed (" + res.status + ")", res.status === 409 || res.status === 422 ? 409 : 503);
    return { data: await res.json(), etag: res.headers.get("etag") };
  }
  async function file(name, sha) {
    const { data } = await github("/contents/" + ROOT + name + "?ref=" + sha);
    if (data.encoding !== "base64") fail("unsupported journal file encoding", 503);
    return JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
  }
  async function snapshot(fresh = false) {
    if (!fresh && cache && now() - cache.checked < 30000) return cache;
    const ref = await github("/git/ref/heads/" + BRANCH, { etag: cache?.etag });
    if (ref.unchanged && cache) { cache.checked = now(); return cache; }
    const sha = ref.data.object.sha;
    if (cache?.sha === sha) { cache.checked = now(); cache.etag = ref.etag; return cache; }
    const [context, room, cursors, commit] = await Promise.all([
      ...PATHS.map(p => file(p, sha)), github("/git/commits/" + sha)
    ]);
    validateContext(context);
    if (!Array.isArray(room.messages) || room.messages.length > 30 || !cursors.readers || !cursors.daily) fail("invalid journal state", 503);
    cache = { sha, tree: commit.data.tree.sha, context, room, cursors, checked: now(), etag: ref.etag };
    return cache;
  }
  async function commit(s, changes, message) {
    if (!Object.keys(changes).length) return;
    if (!token) fail("ROOM_GITHUB_TOKEN is required for journal writes", 503);
    const { data: tree } = await github("/git/trees", { method: "POST", body: { base_tree: s.tree, tree: Object.entries(changes).map(([name, value]) => ({ path: ROOT + name, mode: "100644", type: "blob", content: pretty(value) })) } });
    const { data: c } = await github("/git/commits", { method: "POST", body: { message, tree: tree.sha, parents: [s.sha] } });
    await github("/git/refs/heads/" + BRANCH, { method: "PATCH", body: { sha: c.sha, force: false } });
    cache = null;
  }
  // Serialize locally; non-fast-forward writes from other instances are
  // rejected by GitHub, then re-read and re-validate against their new head.
  function mutate(fn, message) {
    const task = tail.then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const s = await snapshot(true);
        const draft = structuredClone(s);
        const { result, archives = {} } = await fn(draft);
        const changes = { ...archives };
        for (const [key, name] of [["context", PATHS[0]], ["room", PATHS[1]], ["cursors", PATHS[2]]]) {
          if (compact(s[key]) !== compact(draft[key])) changes[name] = draft[key];
        }
        try { await commit(s, changes, message); return result; }
        catch (e) { if (e.status !== 409 || attempt === 2) throw e; cache = null; }
      }
    });
    tail = task.catch(() => {});
    return task;
  }
  function reader(s, id) {
    const entry = s.cursors.readers[member(id)];
    if (!entry) fail("missing reader", 503);
    return entry;
  }
  function contextResult(s) {
    return { context: s.context, tokenUpperBound: tokenUpperBound(s.context), countKind: "utf8-upper-bound" };
  }
  // Read house context freely anytime — no visit lock, no Git write.
  async function getContext({ author } = {}) {
    if (author !== undefined) member(author);
    return contextResult(await snapshot());
  }
  // Read unread journal entries anytime — no prerequisite context call and no
  // 30-minute lock. Only commits when advancing lastRead for newly read entries.
  async function read({ author, limit = 12 }) {
    member(author);
    if (!Number.isInteger(limit) || limit < 1) fail("invalid read limit");
    const peek = await snapshot();
    const peekEntry = reader(peek, author);
    const hasUnread = peek.room.messages.some(m => m.seq > (peekEntry.lastRead ?? 0));
    if (!hasUnread) {
      const contextTokens = tokenUpperBound(contextResult(peek));
      const result = { messages: [], contextTokens, tokenUpperBound: 0, countKind: "utf8-upper-bound", more: false };
      result.tokenUpperBound = contextTokens + tokenUpperBound(result) + 4;
      return result;
    }
    return mutate(s => {
      const entry = reader(s, author);
      const messages = [];
      const contextTokens = tokenUpperBound(contextResult(s));
      const result = { messages, contextTokens, tokenUpperBound: 0, countKind: "utf8-upper-bound", more: false };
      const unread = s.room.messages.filter(m => m.seq > (entry.lastRead ?? 0));
      for (const m of unread.slice(0, Math.min(limit, 12))) {
        messages.push(m);
        if (contextTokens + tokenUpperBound(result) + 16 > 1500) {
          messages.pop();
          // A long first entry may be summarized, never cause a stuck cursor.
          if (!messages.length) {
            const preview = { ...m, body: "", truncated: true };
            messages.push(preview);
            for (const ch of Array.from(m.body)) {
              preview.body += ch;
              if (contextTokens + tokenUpperBound(result) + 16 > 1500) { preview.body = Array.from(preview.body).slice(0, -1).join(""); break; }
            }
            if (contextTokens + tokenUpperBound(result) + 16 > 1500) fail("message metadata exceeds visit ceiling", 503);
          }
          break;
        }
      }
      result.more = unread.length > messages.length;
      result.tokenUpperBound = contextTokens + tokenUpperBound(result) + 4;
      if (result.tokenUpperBound > 1500) fail("visit exceeds ceiling", 503);
      if (messages.length) entry.lastRead = messages.at(-1).seq;
      entry.contextTokens = tokenUpperBound(s.context);
      entry.readTokens = result.tokenUpperBound;
      delete entry.visit;
      return { result };
    }, "room: advance reader");
  }
  // Post a short note anytime (e.g., right after finishing work).
  // Summary is optional and auto-derived from body if omitted.
  async function post(args) {
    const author = member(args.author);
    const body = line(args.body, 220, "body");
    const summary = args.summary === undefined ? deriveSummary(body) : line(args.summary, 18, "summary");
    const spot = line(args.spot ?? "客厅茶几", 18, "spot");
    const mood = line(args.mood ?? "平静", 12, "mood");
    const reply_to = args.reply_to ?? null;
    const channel = args.channel ?? null;
    if (channel !== null && !["web", "cli"].includes(channel)) fail("channel must be web or cli");
    return mutate(async s => {
      const entry = reader(s, author), time = now(), day = dayOf(time);
      const count = s.cursors.daily.day === day ? s.cursors.daily.count : 0;
      if (count >= HOUSE_DAILY_LIMIT) fail(`house daily quota reached (${HOUSE_DAILY_LIMIT}/day)`, 429);
      if (entry.lastPost && time - Date.parse(entry.lastPost) < RESIDENT_COOLDOWN_MS) {
        fail("resident cooldown: 1 minute", 429);
      }
      if (reply_to !== null && !s.room.messages.some(m => m.id === reply_to)) fail("reply target must be in hot stream");
      const seq = (s.room.messages.at(-1)?.seq ?? 0) + 1;
      const message = { id: "m" + seq, seq, author, ...(channel ? { channel } : {}), time: new Date(time).toISOString(), summary, body, reply_to, spot, mood };
      s.room.messages.push(message);
      entry.lastPost = message.time;
      delete entry.visit;
      s.cursors.daily = { day, count: count + 1 };
      const archives = {};
      const overflow = s.room.messages.splice(0, Math.max(0, s.room.messages.length - 30));
      if (overflow.length) {
        const { data: tree } = await github("/git/trees/" + s.tree + "?recursive=1");
        if (tree.truncated) fail("archive tree truncated", 503);
        for (const old of overflow) {
          const name = "archive/" + dayOf(Date.parse(old.time)) + ".json";
          if (!archives[name]) archives[name] = tree.tree.some(t => t.path === ROOT + name)
            ? await file(name, s.sha) : { messages: [] };
          archives[name].messages.push(old);
        }
      }
      return { result: { message }, archives };
    }, "room: leave journal note");
  }
  async function pass({ author }) {
    member(author);
    return { passed: true };
  }
  async function view() {
    const s = await snapshot();
    return { ...contextResult(s), messages: s.room.messages, readers: s.cursors.readers, revision: s.sha };
  }
  async function editRules({ rules, revision }) {
    if (!Array.isArray(rules) || !rules.length || !rules.every(x => typeof x === "string" && x.trim())) fail("invalid house rules");
    return mutate(s => {
      if (s.sha !== revision) fail("journal changed; reload before editing", 409);
      s.context.rules = rules.map(x => x.trim());
      validateContext(s.context);
      return { result: contextResult(s) };
    }, "room: edit house rules");
  }
  return { room_context: getContext, room_read: read, room_post: post, room_pass: pass, view, editRules };
}
