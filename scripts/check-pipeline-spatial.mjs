import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPipelineLauncher } from "../status-bridge/src/pipeline-runner.mjs";

const root = mkdtempSync(join(tmpdir(), "aihouse-spatial-pipeline-"));
const at = (p) => join(root, p);
const dump = (p, value) => writeFileSync(at(p), JSON.stringify(value));
try {
  for (const p of [".aihouse/runs", "scripts", "client/src/house"]) mkdirSync(at(p), { recursive: true });
  dump(".aihouse/zone-map.json", {
    living_room: { aliases: ["客厅", "living room"], files: ["furniture.ts"] },
    coast: { aliases: ["海边", "coast"], files: ["malibu.ts"] },
  });
  dump(".aihouse/RUBRIC.json", { checks: [{ id: "preserve-existing" }] });
  writeFileSync(at(".aihouse/runs/eye.png"), "fixture");
  writeFileSync(at("client/src/house/furniture.ts"), "export const v=1;\n");
  writeFileSync(at("scripts/check-spatial-reality.mjs"), `
    import {appendFileSync, writeFileSync, existsSync} from "node:fs";
    const args = process.argv.slice(2);
    const inventory = args.includes("--inventory-only");
    appendFileSync("trace", inventory ? "inventory\\n" : "verify\\n");
    if (!inventory && !existsSync("fixed")) {
      console.error("OVERLAP: sofa/candle");
      process.exit(1);
    }
    writeFileSync(args[args.indexOf("--manifest")+1], JSON.stringify({version:1, objects:[
      {name:"sofa",room:"living_room",boundingBox:{min:[0,0,0],max:[1,1,1]}},
      {name:"lookout",room:"coast",boundingBox:{min:[4,0,4],max:[5,1,5]}}
    ]}));
  `);
  writeFileSync(at("member.mjs"), `
    import {appendFileSync, readFileSync, writeFileSync} from "node:fs";
    const p = JSON.parse(readFileSync(0,"utf8"));
    appendFileSync("packets",JSON.stringify(p)+"\\n");
    appendFileSync("trace",p.kind+"\\n");
    if (p.kind === "pipeline-build") {
      if (p.iter === 2) writeFileSync("fixed","");
      if (p.spec === "apply requested adjustment") writeFileSync("client/src/house/furniture.ts", "export const v=2;\\n");
      console.log(JSON.stringify({commitSha:p.iter===1?"first":"second",summary:"改了摆设",changedFiles:[]}));
    } else console.log(JSON.stringify({issues:[]}));
  `);
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init"); git("add", "client");
  git("-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "-m", "fixture");
  process.env.AIHOUSE_REPO_ROOT = root;
  process.env.AIHOUSE_BUN = process.execPath;
  process.env.ROUND_TABLE_CLI_BUILDER = JSON.stringify([process.execPath, at("member.mjs")]);
  process.env.ROUND_TABLE_CLI_REVIEWER = process.env.ROUND_TABLE_CLI_BUILDER;
  const launch = createPipelineLauncher({ stateDir: at("state") });
  const card = { id: "W-spatial", seen: true, decision: "continue" };
  await assert.rejects(launch({ card: { ...card, seen: false },
    context: { builder: "builder", reviewer: "reviewer", spec: "在客厅放花" } }), /not seen/);
  assert.equal(existsSync(at("trace")), false);

  const result = await launch({ card, context: { builder: "builder", reviewer: "reviewer",
    spec: "在客厅放花", spatialScreenshots: { eyeLevel: ".aihouse/runs/eye.png", overhead: "../no.png" },
  } });
  assert.deepEqual(result.history.map((entry) => entry.phase), ["verify", "review"]);
  assert.equal(readFileSync(at("trace"),"utf8"), "inventory\npipeline-build\nverify\ninventory\npipeline-build\nverify\npipeline-blind-review\n");
  const [first, second, review] = readFileSync(at("packets"),"utf8").trim().split("\n").map(JSON.parse);
  assert.deepEqual(first.spatialContext.zones.map((z) => z.id), ["living_room"]);
  assert.equal(first.spatialContext.zones[0].objects[0].name, "sofa");
  assert.deepEqual(first.spatialContext.zones[0].files, ["client/src/house/furniture.ts"]);
  assert.match(second.previousVerifyLog, /OVERLAP: sofa\/candle/);
  assert.equal(review.spatialReview.rubric.checks[0].id, "preserve-existing");
  assert.deepEqual(review.spatialReview.images, { eyeLevel: at(".aihouse/runs/eye.png") });
  assert.ok(!JSON.stringify(result.payload).includes("eye.png"));
  assert.match(result.payload.reviewText, /画面还没看全/);

  rmSync(at("fixed"));
  const caught = await launch({ card, context: { builder: "builder", reviewer: "reviewer",
    spec: "apply requested adjustment", maxIters: 1 } });
  assert.equal(caught.history[0].phase, "verify", "actual committed or tracked changes cannot bypass the gate by omitting changedFiles");
  assert.equal(caught.history[0].verifyPassed, false);
  console.log("pipeline-spatial: zone inventory, failure before review, retry diagnostics, screenshot privacy, and git change backstop passed");
} finally {
  rmSync(root, { recursive: true, force: true });
}
