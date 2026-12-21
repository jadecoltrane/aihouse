import { spawn } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const mapPath = ".aihouse/zone-map.json";
const inventoryPath = ".aihouse/as-built-manifest.json";
const checkScript = "scripts/check-spatial-reality.mjs";
const standardsScript = "scripts/check-villa-standards.mjs";
const protectedCheck = /^(?:\.aihouse\/(?:spatial-legacy-baseline|villa-static-budget)\.json|scripts\/(?:check-spatial-reality|check-villa-standards|check-repo-assets|check-villa-static-budget|check-mobile-transparent|spatial-legacy|spatial-interactions|check-outdoor-night-balance)\.mjs)$/;
const defaultRoot = fileURLToPath(new URL("../../", import.meta.url));
const readJson = (root, file) => JSON.parse(readFileSync(resolve(root, file), "utf8"));

export function runCommand(argv, cwd, timeout = 120_000) {
  return new Promise((done) => {
    const child = spawn(argv[0], argv.slice(1), { cwd, timeout, stdio: ["ignore", "pipe", "pipe"] });
    let log = "";
    const collect = (chunk) => { log = (log + chunk).slice(-16_000); };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.once("error", (e) => done({ passed: false, log: e.message }));
    child.once("close", (code) => done({ passed: code === 0, log }));
  });
}

export function selectSpatialZones(zones, spec, explicit) {
  if (explicit !== undefined) {
    if (!Array.isArray(explicit) || !explicit.length || explicit.some((zone) => !Object.hasOwn(zones, zone)))
      throw Error("spatialZones must be a nonempty list of zone-map keys");
    return [...new Set(explicit)];
  }
  const normalized = String(spec ?? "").toLowerCase();
  return Object.entries(zones).filter(([key, zone]) =>
    [key, ...zone.aliases].some((alias) => /[^\x00-\x7f]/.test(alias)
      ? normalized.includes(alias.toLowerCase())
      : new RegExp("(?:^|[^a-z0-9_])" + alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:$|[^a-z0-9_])", "i").test(normalized)
    )).map(([key]) => key);
}

function forBuilder(root, zones, selected) {
  const { version, objects, slots, frames } = readJson(root, inventoryPath);
  if (version !== 1 || !Array.isArray(objects)) throw Error("Invalid as-built inventory schema");
  // Keep the packet bounded; also give Builder the complete on-disk inventory.
  return { inventoryPath, standardsPath: "docs/specs/villa-standards.md", zones: selected.map((id) => {
    const config = zones[id];
    const roomIds = new Set([id, ...(config.rooms ?? [])]);
    const present = objects.filter((object) => roomIds.has(object.room));
    return {
      id,
      files: config.files.map((file) => "client/src/house/" + file),
      objectCount: present.length,
      objects: present.slice(0, 35).map(({name, room, boundingBox, slotId, ownerModule}) =>
        ({name, room, boundingBox, slotId, ownerModule})),
      truncated: present.length > 35,
      occupiedSlots: Array.isArray(slots) ? slots.filter((slot) => roomIds.has(slot.room) && slot.ownerModule) : [],
      frames: Array.isArray(frames) ? frames.filter((frame) => roomIds.has(frame.room)).slice(0,20) : [],
    };
  }) };
}

const sceneFile = (file) => /^(client\/src\/(?:house\/|houseConfig\.ts$|scene\.tsx$)|\.aihouse\/zone-map\.json$|scripts\/check-spatial-reality\.mjs$)/.test(file);

export function createSpatialHooks(context, command = runCommand, checkout) {
  const explicitRoot = process.env.AIHOUSE_REPO_ROOT;
  const root = resolve(checkout ?? explicitRoot ?? defaultRoot);
  const zones = existsSync(resolve(root, mapPath)) ? readJson(root, mapPath) : {};
  if (explicitRoot && !Object.keys(zones).length) throw Error("AIHOUSE_REPO_ROOT is missing " + mapPath);
  const selected = selectSpatialZones(zones, [context.title, context.spec].join(" "), context.spatialZones);
  const checker = process.env.AIHOUSE_BUN ?? "bun";
  // Compare actual commit/working-tree entries as well as the Builder's reported files.
  let base = null;
  let expected = selected.length > 0 || context.spatial === true;
  const audit = (inventoryOnly = false) => command(
    [checker, inventoryOnly ? checkScript : standardsScript, ...(inventoryOnly ? ["--inventory-only"] : []), "--manifest", inventoryPath], root, inventoryOnly ? 120_000 : 360_000);
  return {
    zones: selected,
    cwd: Object.keys(zones).length ? root : undefined,
    async beforeBuilder() {
      if (!Object.keys(zones).length && !expected) return null;
      if (base === null) {
        const revision = await command(["git", "rev-parse", "HEAD"], root);
        if (revision.passed && /^[0-9a-f]{40,64}$/.test(revision.log.trim())) base = revision.log.trim();
      }
      if (!expected) return null;
      const result = await audit(true);
      if (!result.passed) return { failed: true, log: result.log };
      return forBuilder(root, zones, selected.length ? selected : Object.keys(zones));
    },
    async verify(files = []) {
      let reported = files;
      if (base) {
        const changes = await command(["git", "diff", "--name-only", "-z", base, "--", "client/src/", "scripts/", ".aihouse/", "status-bridge/src/", mapPath], root);
        if (!changes.passed) return { blocked: true, log: "Could not determine the scene change: " + changes.log };
        reported = [...reported, ...changes.log.split("\0")];
      }
      if (reported.some(f => protectedCheck.test(f)))
        return {blocked:true, log:"Automatic scene changes must not alter the protected geometry audit or legacy baseline. Keep the check unchanged and repair the scene instead."};
      expected ||= reported.some(sceneFile);
      if (!expected) {
        if (!reported.some(file => /^(?:status-bridge\/src\/pipeline-|\.aihouse\/RUBRIC\.json$)/.test(file)))
          return { blocked: false, required: false };
        const workflow = await command([checker, standardsScript, "--profile", "workflow"], root, 120_000);
        return { blocked: !workflow.passed, required: true, log: workflow.log };
      }
      const result = await audit();
      return { blocked: !result.passed, required: true, log: result.log };
    },
    review(screenshotPaths) {
      if (!expected) return null;
      const rubric = readJson(root, ".aihouse/RUBRIC.json");
      const runs = resolve(root, ".aihouse/runs");
      const images = {};
      for (const angle of ["overhead", "eyeLevel", "beforeOverhead", "beforeEyeLevel", "nightOverhead", "nightEyeLevel", "beforeNightOverhead", "beforeNightEyeLevel"]) {
        const candidate = screenshotPaths?.[angle];
        if (typeof candidate !== "string") continue;
        const path = resolve(root, candidate);
        if (!/\.(png|jpe?g|webp)$/i.test(path) || !existsSync(path) || !existsSync(runs)) continue;
        const image = realpathSync(path);
        const rel = relative(runs, image);
        if (rel && !rel.startsWith("..") && !isAbsolute(rel) && statSync(image).isFile()) images[angle] = image;
      }
      return { rubric, images };
    },
  };
}
