// Discard only old, acknowledged *generated PNG evidence*. Keep run metadata.
import { constants, closeSync, fstatSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";

const runName = /^[0-9a-f]{32}$/;
const imageName = /^iter-[0-3](?:-(?:overhead|eyeLevel))?(?:-night)?\.png$/;
const metadata = new Set(["RULES.md", "construction.json", "rubric.json"]);
const markerName = ".evidence-consumed.json";
const png = Buffer.from([137,80,78,71,13,10,26,10]);
const day = 86_400_000;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const mainPath = path => realpathSync(resolve(path)) === resolve(path);
const timestamp = value => {
  const n = typeof value === "string" ? Date.parse(value) : +value;
  if (!Number.isSafeInteger(n) || n <= 0) throw Error("invalid evidence timestamp");
  return n;
};

function directory(path) {
  try { return lstatSync(path).isDirectory() && mainPath(path); }
  catch { return false; }
}
function readPlain(path, limit) {
  const before = lstatSync(path);
  if (!before.isFile() || before.nlink !== 1 || before.size > limit) throw Error("not a bounded real file");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.nlink !== 1 || st.ino !== before.ino || st.dev !== before.dev || st.size !== before.size)
      throw Error("file changed while checking");
    const bytes = readFileSync(fd);
    if (bytes.length !== st.size) throw Error("file changed while reading");
    return {bytes,st};
  } finally { closeSync(fd); }
}
function readJSON(path, limit = 64_000) {
  const {bytes} = readPlain(path, limit);
  return {value: JSON.parse(bytes), digest: hash(bytes)};
}

function checkout(repoRoot) {
  const cwd = realpathSync(repoRoot);
  const git = (...args) => execFileSync("git", ["-C", cwd, ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 });
  if (git("rev-parse", "--show-toplevel").trim() !== cwd) throw Error("evidence needs the repository root");
  const runs = join(cwd, ".aihouse", "runs");
  if (!directory(runs)) return null;
  return {
    runs,
    isIgnored(path) {
      try { git("check-ignore", "-q", "--", relative(cwd, path)); return true; }
      catch { return false; }
    },
    hasTracked(path) {
      return git("ls-files", "-z", "--", relative(cwd, path)).length > 0;
    },
  };
}
function receipt(stateDir, receiptId) {
  const base = resolve(stateDir, "workbench-report-receipts");
  if (!directory(base)) throw Error("receipt directory unavailable");
  const report = readJSON(join(base, receiptId+".json"));
  if (report.value?.id !== receiptId) throw Error("wrong receipt");
  return report.digest;
}
function runContents(git, runId, stateDir, receiptId) {
  if (!runName.test(runId) || receiptId !== "W-"+runId) throw Error("unrecognized run or receipt");
  const path = join(git.runs, runId);
  if (!directory(path) || !git.isIgnored(path + "/") || git.hasTracked(path))
    throw Error("run not an ignored private generated directory");
  const entries = readdirSync(path, {withFileTypes:true});
  if (entries.length > 24 || entries.some(entry => !entry.isFile() ||
    (!metadata.has(entry.name) && entry.name !== markerName && !imageName.test(entry.name))))
    throw Error("unrecognized content in run");
  if ([...metadata].some(name => !entries.some(entry => entry.name===name))) throw Error("missing generated run metadata");
  for (const entry of entries) {
    const name = join(path, entry.name);
    if (!git.isIgnored(name) || lstatSync(name).nlink !== 1) throw Error("nonprivate or linked content in run");
  }
  const construction = readJSON(join(path, "construction.json"));
  if (!/^W-[a-zA-Z0-9-]{1,76}$/.test(construction.value?.cardId ?? "") ||
      !/^[0-9a-f]{40,64}$/.test(construction.value?.baseSha ?? "") ||
      typeof construction.value?.spec !== "string") throw Error("wrong construction metadata");
  return {
    path, receiptDigest:receipt(stateDir, receiptId), constructionDigest:construction.digest,
    images:entries.map(e=>e.name).filter(name=>imageName.test(name)).sort(),
  };
}
function fingerprint(path) {
  const {bytes,st} = readPlain(path,25*1024*1024);
  if (bytes.length<24 || !bytes.subarray(0,8).equals(png)) throw Error("not a generated PNG");
  return {sha256:hash(bytes),size:st.size,ino:st.ino,dev:st.dev};
}
function validatedMarker(git, stateDir, runId) {
  const receiptId="W-"+runId;
  const run = runContents(git,runId,stateDir,receiptId);
  const {value} = readJSON(join(run.path,markerName));
  if (value.version!==1 || value.receiptId!==receiptId || value.runId!==runId ||
      value.receiptDigest!==run.receiptDigest || value.constructionDigest!==run.constructionDigest ||
      !Array.isArray(value.images) || value.images.length>20) throw Error("unrecognized consumed marker");
  const images = new Map();
  for (const image of value.images) {
    if (!imageName.test(image.name) || images.has(image.name) || !/^[0-9a-f]{64}$/.test(image.sha256) ||
        !Number.isSafeInteger(image.size)||image.size<24 || !Number.isSafeInteger(image.ino) || !Number.isSafeInteger(image.dev))
      throw Error("unrecognized evidence fingerprint");
    images.set(image.name,image);
  }
  if(run.images.some(name=>!images.has(name)))throw Error("evidence was added after consumption");
  return {...run, runId, images, present:run.images, ageFrom:Math.max(timestamp(value.consumedAt),timestamp(value.markedAt))};
}

/** Call only after the result card was seen and given a terminal decision.
 * consumedAt accepts an ISO date, a Date, or epoch milliseconds. The actual
 * marker creation time is also recorded; an old decision cannot force cleanup
 * immediately. The receipt proves the report was imported, not that it was read.
 */
export function markEvidenceConsumed({repoRoot,stateDir,runId,receiptId,consumedAt=Date.now()}) {
  try {
    const git = checkout(repoRoot);
    if (!git) return {marked:false,reason:"runs unavailable"};
    const run = runContents(git,runId,stateDir,receiptId);
    const path = join(run.path, markerName);
    try {
      lstatSync(path);
      validatedMarker(git,stateDir,runId);
      return {marked:false,reason:"already marked"};
    } catch(e) {
      if(e.code !== "ENOENT") throw e;
    }
    if(!run.images.length) return {marked:false,reason:"no images"};
    const images = run.images.map(name=>({name,...fingerprint(join(run.path,name))}));
    writeFileSync(path, JSON.stringify({version:1,runId,receiptId,consumedAt:timestamp(consumedAt),markedAt:Date.now(),
      constructionDigest:run.constructionDigest,receiptDigest:run.receiptDigest,images})+"\n", {flag:"wx",mode:0o600});
    return {marked:true,images:images.length};
  } catch { return {marked:false,reason:"run or receipt not safe to mark"}; }
}

/** Inspect first by default. Revalidate identities and remove only original
 * PNGs, never recursively delete a directory. An IO/Git error fails closed.
 */
export function pruneConsumedEvidence({repoRoot,stateDir,dryRun=true,now=Date.now(),minAgeDays=14,keepNewest=10,maxRuns=3}) {
  const n=timestamp(now);
  for (const [value,min,max] of [[minAgeDays,7,365],[keepNewest,3,500],[maxRuns,1,25]]) {
    if(!Number.isInteger(value)||value<min||value>max)throw Error("unsafe or invalid evidence retention bounds");
  }
  const result={dryRun:dryRun!==false,eligible:[],removed:[],skipped:0,bytes:0};
  let git;
  try { git=checkout(repoRoot); } catch { return result; }
  if(!git)return result;
  const candidates=[];
  for(const item of readdirSync(git.runs,{withFileTypes:true})){
    if(!item.isDirectory()||!runName.test(item.name))continue;
    try {
      const run = validatedMarker(git,stateDir,item.name);
      if(run.present.length)candidates.push(run);
    } catch { result.skipped++; }
  }
  candidates.sort((a,b)=>b.ageFrom-a.ageFrom||a.runId.localeCompare(b.runId));
  for(const entry of candidates.slice(keepNewest).filter(x=>x.ageFrom<=n-minAgeDays*day).slice(0,maxRuns)){
    try {
      const run = validatedMarker(git,stateDir,entry.runId);
      const clean = run.present.map(name=>{
        const path=join(run.path,name), expected=run.images.get(name), found=fingerprint(path);
        if(Object.keys(found).some(key=>found[key]!==expected[key]))throw Error("image changed after consumption");
        return {path,...found};
      });
      const bytes=clean.reduce((sum,file)=>sum+file.size,0);
      result.eligible.push({runId:run.runId,files:clean.length,bytes});
      if(result.dryRun)continue;
      for(const file of clean){
        if(!directory(run.path)||git.hasTracked(file.path)||!git.isIgnored(file.path))throw Error("image no longer private");
        const st=lstatSync(file.path);
        if (!st.isFile()||st.nlink!==1||st.ino!==file.ino||st.dev!==file.dev||st.size!==file.size)
          throw Error("image changed just before removal");
        unlinkSync(file.path);
        result.bytes+=file.size;
      }
      result.removed.push(run.runId);
    } catch { result.skipped++; }
  }
  return result;
}
