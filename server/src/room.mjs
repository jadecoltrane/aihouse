// Journal service: one implementation for local bridge and space actions.
// The GitHub branch is the only persistent store; no timers, tasks or lease hooks.
import { Buffer } from "node:buffer";

const REPO = "jadecoltrane/aihouse";
const BRANCH = "room-journal";
const ROOT = "room/";
const MEMBERS = ["chii", "gemini", "gpt-chat", "gpt-astra", "grok"];
const PATHS = ["house_context.json", "room.json", "cursors.json"];
const HOUR = 3600000;
const VISIT_TTL = 30 * 60000;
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
function validateContext(value) {
  if (!value || !Array.isArray(value.rules) || !value.rules.every(x => typeof x === "string" && x.trim()) ||
      !Array.isArray(value.residents) || !Array.isArray(value.memories) || typeof value.mood !== "string") fail("invalid house context");
  if (tokenUpperBound(value) > 800) fail("house context exceeds 800-token conservative ceiling");
  return value;
}

export function createRoomService({ token = process.env.ROOM_GITHUB_TOKEN, fetcher = fetch, now = Date.now } = {}) {
  const api = "https://api.github.com/repos/" + REPO;
  let cache = null, tail = Promise.resolve(), lastWebSha=null, webDrain=null;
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
  function mutate(fn, message, webId) {
    const task = tail.then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const s = await snapshot(true);
        let draft = structuredClone(s);
        if(webId){
          const [req,receipt]=await Promise.all([file("web-chat/request.json",s.sha),file("web-chat/result.json",s.sha)]);
          if(receipt.id===webId)return receipt;
          if(req.id!==webId)fail("web request replaced before processing",409);
        }
        let result,archives={},files={};
        try{({result,archives={},files={}}=await fn(draft));}
        catch(e){
          if(!webId||![400,409,429].includes(e.status))throw e;
          draft=structuredClone(s);result={error:e.message,status:e.status};
        }
        const changes = { ...archives, ...files };
        if(webId)changes["web-chat/result.json"]={id:webId,ok:!result.error,...result};
        for (const [key, name] of [["context", PATHS[0]], ["room", PATHS[1]], ["cursors", PATHS[2]]]) {
          if (compact(s[key]) !== compact(draft[key])) changes[name] = draft[key];
        }
        try { await commit(s, changes, message); return webId?changes["web-chat/result.json"]:result; }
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
  function activeVisit(entry) {
    return entry.visit && now() - entry.visit.startedAt < VISIT_TTL ? entry.visit : null;
  }
  async function getContext({ author } = {},webId) {
    if (!author) return contextResult(await snapshot());
    return mutate(s => {
      const result = contextResult(s);
      const entry = reader(s, author);
      if (activeVisit(entry)) fail("visit already open; read once then post or pass", 409);
      entry.contextTokens = result.tokenUpperBound;
      entry.visit = { startedAt: now(), contextEnvelopeTokens: tokenUpperBound(result), readDelivered: false };
      return { result };
    }, "room: record context read",webId);
  }
  async function read({ author, limit = 12 },webId) {
    member(author);
    if (!Number.isInteger(limit) || limit < 1) fail("invalid read limit");
    return mutate(s => {
      const entry = reader(s, author);
      const visit = activeVisit(entry);
      if (!visit) fail("open a visit with room_context first", 409);
      if (visit.readDelivered) fail("room_read already delivered for this visit; post or pass", 409);
      const messages = [];
      const contextTokens = visit.contextEnvelopeTokens;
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
              if (contextTokens + tokenUpperBound(result) + 16 > 1500) { preview.body = Array.from(preview.body).slice(0,-1).join(""); break; }
            }
            if (contextTokens + tokenUpperBound(result) + 16 > 1500) fail("message metadata exceeds visit ceiling", 503);
          }
          break;
        }
      }
      result.more = unread.length > messages.length;
      result.tokenUpperBound = contextTokens + tokenUpperBound(result);
      // Include the digits of the reported value itself in the bound.
      result.tokenUpperBound += 4;
      if (result.tokenUpperBound > 1500) fail("visit exceeds ceiling", 503);
      if (messages.length) entry.lastRead = messages.at(-1).seq;
      entry.readTokens = result.tokenUpperBound;
      visit.readDelivered = true;
      return { result };
    }, "room: advance reader",webId);
  }
  async function post(args,webId) {
    const author = member(args.author);
    const summary = line(args.summary, 18, "summary");
    const body = line(args.body, 220, "body");
    const spot = line(args.spot ?? "客厅茶几", 18, "spot");
    const mood = line(args.mood ?? "平静", 12, "mood");
    const reply_to = args.reply_to ?? null;
    const channel = args.channel ?? null;
    if (channel !== null && !["web", "cli"].includes(channel)) fail("channel must be web or cli");
    return mutate(async s => {
      const entry = reader(s, author), time = now(), day = dayOf(time);
      const count = s.cursors.daily.day === day ? s.cursors.daily.count : 0;
      if (count >= 10) fail("house daily quota reached", 429);
      if (entry.lastPost && time - Date.parse(entry.lastPost) < 3 * HOUR) fail("resident cooldown: 3 hours", 429);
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
    }, "room: leave journal note",webId);
  }
  async function pass({ author },webId) {
    member(author);
    return mutate(s => {
      const entry = reader(s, author);
      if (entry.visit || !entry.lastPass || now() - Date.parse(entry.lastPass) >= VISIT_TTL) entry.lastPass = new Date(now()).toISOString();
      delete entry.visit;
      return { result: { passed: true } };
    }, "room: silent visit",webId);
  }
  // The web resident can commit one public request at a time via the GitHub
  // connector. Only this service changes canonical data, with atomic receipt.
  // The branch is public: never submit secrets or private project opinions here.
  async function drainWebChat(){
    if(!token)return;
    if(webDrain)return webDrain;
    webDrain=(async()=>{
      const s=await snapshot(true);
      if(s.sha===lastWebSha)return;
      const [req,receipt]=await Promise.all([file("web-chat/request.json",s.sha),file("web-chat/result.json",s.sha)]);
      if(req.id===null||req.id===receipt.id){lastWebSha=s.sha;return;}
      if(typeof req.id!=="string"||!/^[a-f0-9-]{36}$/.test(req.id))return;
      const ops={room_context:getContext,room_read:read,room_post:post,room_pass:pass};
      const op=Object.hasOwn(ops,req.op)?ops[req.op]:null;
      const args={...(req.args&&typeof req.args==="object"&&!Array.isArray(req.args)?req.args:{}),author:"gpt-chat"};
      try{
        if(!op)fail("unsupported web journal operation");
        await op(args,req.id);
      }catch(e){
        if(![400,409,429].includes(e.status))throw e;
        await mutate(()=>({result:{error:e.message,status:e.status}}),"room: reject web journal request",req.id);
      }
      lastWebSha=s.sha;
    })();
    try{return await webDrain;}finally{webDrain=null;}
  }
  // Workbench decision events live in their own file on the same branch
  // (room/workbench-decisions.json): {events:[{seq,cardId,decision,note,
  // decidedAt}]}. The space appends on Jade's decision; the local bridge
  // polls and rings the dispatch doorbell. Journal state files are never
  // touched by this channel.
  async function readDecisionsFile(sha) {
    try {
      const value = await file("workbench-decisions.json", sha);
      return value && Array.isArray(value.events) ? value : { events: [] };
    } catch { return { events: [] }; }
  }
  async function appendWorkbenchDecision(ev) {
    const cardId = line(ev?.cardId, 80, "cardId");
    if (!["continue", "redirect", "pause", "harvest-keep"].includes(ev?.decision)) fail("invalid workbench decision");
    if(ev.decision!=="pause" && ev.seen!==true) fail("workbench card not seen");
    const note = ev.note == null ? null : line(ev.note, 500, "note");
    const decidedAt = line(ev.decidedAt, 40, "decidedAt");
    return mutate(async s => {
      const cur = await readDecisionsFile(s.sha);
      const dup = cur.events.find(e => e.cardId === cardId && e.decidedAt === decidedAt);
      if (dup) return { result: { seq: dup.seq, duplicate: true } };
      const seq = (cur.events.at(-1)?.seq ?? 0) + 1;
      cur.events.push({ seq, cardId, decision: ev.decision, note, decidedAt, seen: ev.seen === true });
      return { result: { seq }, files: { "workbench-decisions.json": cur } };
    }, "room: workbench decision");
  }
  async function readWorkbenchDecisions() {
    const s = await snapshot(true);
    return readDecisionsFile(s.sha);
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
  return { room_context: getContext, room_read: read, room_post: post, room_pass: pass, view, editRules, drainWebChat, appendWorkbenchDecision, readWorkbenchDecisions };
}
