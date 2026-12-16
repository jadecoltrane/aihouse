// pipeline-runner.mjs — 多 AI 盲审+自动返修闭环（2026-12-16，Gemini 方案 B 第 1 步）
//
// Build（干净会话）→ Verify（确定性校验，截图只存本地内部路径）→
// Blind Review（不同模型家族零历史会话，强制 JSON issues）→ 有 P0/P1
// 自动返修，最多 maxIters 轮 → 报一张 waiting 工作台卡后停住。
//
// 三条护栏（Jade 拍板，硬性）：
// 1. 禁止自动硬回滚：绝不 git reset --hard / 改写 HEAD。指标恶化或轮次
//    用完 → 停机报卡，保留所有 commit 与现场，推荐版本写进卡里等 Jade 拍板。
// 2. 不越卡点：assertCardGate 前置门禁——卡未被 Jade 看过（seen!==true）
//    或未拍板 continue，硬拦截；返修只在同一张卡内部跑，出卡即停，
//    绝不自动串联下一张卡，不设超时自动继续。
// 3. 截图不发验收：截图只存 .aihouse/runs/<runId>/ 本地、只传盲审会话；
//    报卡 payload 显式 delete screenshot，验收卡只有文字结论+commitSha。
import {inspectAssetChanges} from "../../scripts/check-repo-assets.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { plain, atomicJson, saveContext, runId, assertContext, syncMain, translateDirection, prepareRun, captureInternal, memberCaller, command, repoRoot, appearancePolicy, validAppearanceSweep } from "./pipeline-host.mjs";
import { join } from "node:path";

import { createSpatialHooks } from "./pipeline-spatial.mjs";

export function assertCardGate(card) {
  if (!card || typeof card !== "object") throw Error("pipeline: missing card context");
  if (card.seen !== true) throw Error("pipeline: card not seen by Jade yet; refusing to advance");
  if (!["continue","redirect"].includes(card.decision))
    throw Error("pipeline: card not approved (continue) by Jade; refusing to advance");
}

export function penaltyOf({ p0 = 0, p1 = 0, p2 = 0, verifyPassed = true }) {
  return p0 * 10 + p1 * 3 + p2 + (verifyPassed ? 0 : 5);
}

// 卡文案铁律（2026-12-16 Jade 定）：标题/说明/评审/下一步全用人话，
// 写清谁干了什么、检查结果怎样、你点什么会发生什么。禁止术语
// （pipeline/typecheck/import/commit/verify/P0/penalty/盲审/流水线…），
// 术语只留在代码和成员之间的技术文件里，不进给 Jade 看的卡。
export function formatMetricsReport(history, best) {
  const lines = history.map((h) => {
    const problems = [];
    if (h.p0) problems.push(`${h.p0} 个必须改的大问题`);
    if (h.p1) problems.push(`${h.p1} 个要改的问题`);
    if (h.p2) problems.push(`${h.p2} 个小毛病`);
    return (
      `第 ${h.iter} 轮：${h.verifyPassed ? "自动检查通过了" : "自动检查没通过"}，` +
      `评审${problems.length ? `挑出 ${problems.join("、")}` : "没挑出问题"}` +
      `${h.summary ? `。这一轮干的是：${plain(h.summary,"已按施工要求修改")}` : ""}`
    );
  });
  if (best && history.length > 1)
    lines.push(`几轮里最好的是第 ${best.iter} 轮。我没有自己退回旧版，留哪一版等你定。`);
  return lines.join("\n");
}

const severityWords = { P0: "必须改", P1: "要改", P2: "小毛病" };

// 报卡 payload：护栏 3 在这里写死——screenshot 永远不进卡。
export function buildReportPayload({ actor, title, history, best, latestSha, reviewer, issues, stopReason, changedFiles = [], visualUnverified = false, reviewSkipped = false }) {
  const payload = {
    actor,
    title: plain(title,"这一轮干完了，等你看",120),
    summary: formatMetricsReport(history, best).slice(0,2000),
    changedFiles,
    reviewBy: reviewer,
    reviewText:
      (stopReason ? `为什么停在这里：${stopReason}\n` : "") +
      (issues?.length
        ? issues
            .map((i) => `· ${severityWords[i.severity] ?? "要改"}：${plain(i.fixInstruction,"有一处需要再核对，具体细节已留给施工成员")}`)
            .join("\n").slice(0,3500)
        : reviewSkipped ? "这一轮没有送去看画面。" : "评审看过了，没有挑出要改的问题。") +
      (visualUnverified ? "\n缺少俯视、平视或改动前的对照图，画面还没看全。" : ""),
    nextStep:
      "你看完这张卡再点：点「继续」，我就按上面写的接着往下干；" +
      "点「改方向」，写一句你想改成什么样，我照新方向重来；" +
      "点「先停」，这件事就停在这里。你不点，什么都不会自己动。",
    commitSha: latestSha ?? undefined,
  };
  delete payload.screenshot;
  return payload;
}

/**
 * 跑一轮闭环。builder/reviewer/verify/reportCard 全部注入，便于测试用假实现，
 * 真实接线在文件底部 CLI（member-adapter 干净会话）。
 * builder({iter, issues}) -> {commitSha, summary, changedFiles?}
 * verify({iter, commitSha}) -> {passed, log, screenshotPath?}（截图只在本地）
 * reviewer({iter, commitSha, verifyLog, screenshotPath, spec, rubric}) -> {issues:[{severity,file,rubricId,fixInstruction}]}
 * reportCard(payload) -> 任意（报 waiting 卡）
 */
export async function runPipeline({
  card,
  actor = "pipeline",
  title,
  spec = "",
  rubric = "",
  builder,
  reviewer,
  verify,
  reportCard,
  maxIters = 3,
}) {
  assertCardGate(card);
  if (typeof builder !== "function" || typeof reviewer !== "function" || typeof verify !== "function")
    throw Error("pipeline: builder/reviewer/verify are required");
  if (!Number.isInteger(maxIters) || maxIters < 1 || maxIters > 3) throw Error("invalid maxIters");
  const history = [];
  let best = null;
  let issues = [];
  let latestSha = null;
  let changedFiles = [];
  let stopReason = null;
  let verifyLog = "";
  let visualUnverified = false;
  let reviewSkipped = false;

  for (let iter = 1; iter <= maxIters; iter++) {
    const built = await builder({ iter, issues, spec, rubric, verifyLog });
    latestSha = built?.commitSha ?? latestSha;
    if (Array.isArray(built?.changedFiles)) changedFiles = [...new Set([...changedFiles,...built.changedFiles.filter(f=>typeof f==="string"&&!f.startsWith(".aihouse/runs/"))])].slice(0,60);
    const checked = built?.setupBlocked
      ? { passed: false, blocked: true, log: built.setupBlocked }
      : await verify({ iter, commitSha: latestSha, changedFiles });
    verifyLog = checked?.log ?? "";
    // 护栏 3：screenshotPath 只进盲审入参，绝不进报卡 payload。
    const reviewed = checked?.blocked ? { issues: [{ severity: "P1", fixInstruction:
      built?.setupBlocked ? "先恢复生成房间清单所需的环境。" : checked.assetBlocked ? "发现不能进仓库的素材或内部截图，这一版没有上传。" : checked.visualUnverified ? "没拿到要对照的画面，先恢复截图再评审。" : "自动检查挡住了这版，先修好它标出的空间问题。" }] } : await reviewer({
      iter,
      commitSha: latestSha,
      verifyLog: checked?.log ?? "",
      screenshotPath: checked?.screenshotPath ?? null,
      spec,
      rubric,
    });
    visualUnverified = checked?.visualUnverified === true || reviewed?.visualUnverified === true;
    reviewSkipped = checked?.blocked === true;
    if (!Array.isArray(reviewed?.issues) || reviewed.issues.some(i=>!i || !["P0","P1","P2"].includes(i.severity) || typeof i.fixInstruction!=="string" || !i.fixInstruction.trim())) throw Error("invalid review response");
    issues = reviewed.issues.map(({severity,file,rubricId,fixInstruction})=>({severity,file,rubricId,fixInstruction:fixInstruction.replace(/[^\s]*\.aihouse[\\/]+runs[^\s]*/gi,"内部画面")}));
    const p0 = issues.filter((i) => i.severity === "P0").length;
    const p1 = issues.filter((i) => i.severity === "P1").length;
    const p2 = issues.filter((i) => i.severity === "P2").length;
    const verifyPassed = checked?.passed === true && !visualUnverified;
    const penalty = penaltyOf({ p0, p1, p2, verifyPassed });
    const entry = { iter, phase: checked?.blocked ? "verify" : "review", commitSha: latestSha, verifyPassed, p0, p1, p2, penalty, summary: plain(built?.summary,"已按施工要求修改") };
    history.push(entry);

    if (!best || penalty < best.penalty) best = entry;
    else if (iter > 1 && penalty > best.penalty) {
      // 护栏 1：恶化只停机报卡，保留现场，绝不硬回滚。
      stopReason = `第 ${iter} 轮改得比前面还差，我停下来了，改动都留着没动，等你定留哪一版`;
      break;
    }
    if (checked?.assetBlocked) {
      stopReason="发现不该进仓库的文件，改动保留在本机，等你决定怎么处理。";
      break;
    }
    if (built?.setupBlocked) {
      stopReason = "开始前没能生成房间清单，这一轮没有改动。";
      break;
    }
    if (visualUnverified && !checked?.blocked) {stopReason="缺少必要画面，不能算检查通过，先等你安排。";break;}
    if (verifyPassed && p0 === 0 && p1 === 0) break; // 干净通过，出卡停住
    if (iter === maxIters) stopReason = `来回改了 ${maxIters} 轮，还是有问题没改干净，我停下来等你定怎么办`;
  }

  const payload = buildReportPayload({
    actor,
    title: title ?? "这一轮干完了，等你看",
    history,
    best,
    latestSha,
    reviewer: reviewer.member ?? "blind-review",
    issues,
    stopReason,
    changedFiles,
    visualUnverified,
    reviewSkipped,
  });
  // 护栏 2：出卡即停。只报这一张 waiting 卡，不串联下一张、不自动继续。
  if (typeof reportCard === "function") await reportCard(payload);
  return { history, best, latestSha, stopReason, payload };
}

// Stable receipt ID: the space imports this exact card once; the next context is
// registered BEFORE publishing the waiting card. No screenshot field ever crosses.
export function createQueuedReporter({stateDir,card,event,context}) {
  const id="W-"+runId(card.id,event.seq);
  return async payload=>{
    const dir=join(stateDir,"workbench-report-queue");
    mkdirSync(dir,{recursive:true,mode:0o700});
    const report={id,actor:payload.actor,title:plain(payload.title,"这一轮先停在这里",120),
      summary:plain(payload.summary,"这一步已经停下，具体改动请看仓库里的版本。",2000),
      reviewBy:payload.reviewBy,reviewText:plain(payload.reviewText,"这次检查没有完整结束，请先核对现有成果。",4000),
      nextStep:plain(payload.nextStep,"看完再决定接下来怎么做。",500),
      changedFiles:(payload.changedFiles??[]).filter(f=>typeof f==="string"&&!f.includes(".aihouse/runs")).slice(0,60),
      commitSha:payload.commitSha??undefined};
    // Redirect always revises this job; continue only runs a separately specified
    // next construction order. No implicit rerun or automatic next job.
    if(!context.next)report.nextStep="看完再点：继续只把决定交给成员安排下一步；改方向会按你写的新要求重新做；先停就不再动。你不点就一直停在这里。";
    saveContext(stateDir,id,{...context,checkpoint:true,next:context.next??null});
    atomicJson(join(dir,id+".json"),report);
    return id;
  };
}

export function createPipelineLauncher({stateDir,log,cwd=repoRoot,call=memberCaller,run=command}) {
  return async ({card,context,event})=>{
    assertCardGate(card);
    const id=runId(card.id,event.seq);
    let current=context, latestSha, changedFiles=[];
    const reporter=payload=>createQueuedReporter({stateDir,card,event,context:current})(payload);
    try {
      assertContext(context);
      const baseSha=await syncMain(cwd,run);
      latestSha=baseSha;
      if(card.decision==="redirect")current=await translateDirection({context,note:event.note,id,cwd,call});
      const {dir,rubric}=prepareRun({cwd,id,context:current,card,baseSha});
      const appearance=current.visual===true?appearancePolicy(current):null;
      const spatial=createSpatialHooks(appearance?{...current,spatial:true}:current,(argv,root,timeout)=>run(argv,{cwd:root,timeout}),cwd);
      if(current.visual===true&&!current.screenshotCmd){
        // Keep the evidence local; browser CLI renders the same authored Three.js scene.
        current={...current,screenshotCmd:[process.env.AIHOUSE_BUN??"bun","scripts/render-spatial-review.mjs",
          "--output","{output}","--angle","{angle}","--phase","{phase}","--zone","{zone}"]};
      }
      const multiAngle=current.visual===true&&current.screenshotCmd?.some(x=>x.includes("{angle}"));
      if(appearance&&(!multiAngle||!current.screenshotCmd.some(x=>x.includes("{zone}"))))
        throw Error("Appearance review requires overhead/eye-level and a selectable zone");
      const zone=appearance?(spatial.zones[0]??""):(spatial.zones.length===1?spatial.zones[0]:"");
      // The coast panorama keeps the exterior upright and includes the garden;
      // the unscoped cutaway is the overview for interior material families.
      const wholeZone=spatial.zones.some(z=>z==="coast"||z==="courtyard"||z.startsWith("facade_"))?"coast":"";
      const nightRequired=multiAngle&&(current.spatialLighting===true||
        (current.spatialLighting!==false&&/夜|照明|灯光|灯具|\b(?:lighting|night)\b/i.test(current.spec)));
      if(nightRequired&&!current.screenshotCmd.some(x=>x.includes("{phase}")))throw Error("Lighting review capture must support {phase}");
      const viewPlan=[["overhead","overhead","day",appearance?wholeZone:zone],
        ...(nightRequired?[["nightOverhead","overhead","night",appearance?wholeZone:zone]]:[]),
        ["eyeLevel","eyeLevel","day",zone],...(nightRequired?[["nightEyeLevel","eyeLevel","night",zone]]:[])];
      const beforeKey=(key)=>"before"+key[0].toUpperCase()+key.slice(1);
      const buildCall=call(current.builder,cwd),reviewCall=call(current.reviewer,cwd);
      let latestSweep;
      const builder=async ({iter,issues,spec,rubric,verifyLog})=>{
        const spatialContext=await spatial.beforeBuilder();
        if(spatialContext?.failed)return {setupBlocked:spatialContext.log,commitSha:latestSha};
        const built=await buildCall({kind:"pipeline-build",iter,spec,rubric,fixIssues:issues,rulesPath:join(dir,"RULES.md"),constructionPath:join(dir,"construction.json"),...(verifyLog?{previousVerifyLog:verifyLog.slice(-8000)}:{}),...(spatialContext?{spatialContext}:{}),...(appearance?{appearancePolicy:appearance}:{}),
          instruction:"干净会话，只做施工单范围，只提交到本机当前分支，由工作台在检查通过后推送；施工成员不得自行推送。禁止硬回滚、强推、改写历史和提交 .aihouse/runs、内部日志及模型源文件。改方向时将 RUBRIC.json 新增审美标准一并提交。按施工单返回 JSON {commitSha,summary,changedFiles}；summary 用大白话。若收到 appearancePolicy，先查同类再施工，另回 appearanceSweep:{reference,sharedControl,inspected:[核对位置和结果],exceptions:[有理由的例外]}。范围外只核对，不改。"});
        latestSweep=built.appearanceSweep;
        const head=await run(["git","rev-parse","HEAD"],{cwd});
        const status=await run(["git","status","--porcelain"],{cwd});
        if(!head.passed||!status.passed||status.log.trim()||!built.commitSha||head.log.trim()!==built.commitSha)throw Error("builder did not leave a clean committed HEAD");
        latestSha=built.commitSha;
        const ancestor=await run(["git","merge-base","--is-ancestor",baseSha,latestSha],{cwd});
        if(!ancestor.passed)throw Error("history changed; stop without rollback");
        const diff=await run(["git","diff","--name-only",baseSha,latestSha],{cwd});
        if(!diff.passed)throw Error("cannot inspect changed files");
        changedFiles=diff.log.trim().split("\n").filter(Boolean);
        if(changedFiles.some(f=>f.startsWith(".aihouse/runs/")))throw Error("internal evidence staged; preserve locally and stop");
        return {...built,changedFiles};
      };
      const images={...(current.spatialScreenshots??{})};
      if(multiAngle){
        for(const [key,angle,phase,viewZone] of viewPlan){
          const shot=await captureInternal({context:current,dir,iter:0,angle,phase,zone:viewZone,cwd,run});
          if(!shot.passed)throw Error("Could not capture the pre-edit internal view");
          images[beforeKey(key)]=shot.screenshotPath;
        }
      }
      const reviewer=async ({iter,commitSha,verifyLog,screenshotPath,spec,rubric})=>{
        const diff=await run(["git","diff",baseSha,commitSha],{cwd});
        if(!diff.passed)throw Error("cannot inspect diff");
        const spatialReview=spatial.review(images);
        const reviewed=await reviewCall({kind:"pipeline-blind-review",iter,commitSha,verifyLog,screenshotPath,spec,rubric,...(spatialReview?{spatialReview}:{}),...(appearance?{appearancePolicy:appearance,appearanceSweep:latestSweep}:{}),
          diffBase:baseSha,instruction:"独立干净会话。读取真实版本差异（git diff diffBase commitSha）和内部截图（如有），不修改文件、不向任何卡上传截图。只回 JSON {issues:[{severity:P0|P1|P2,file,rubricId,fixInstruction}]}；fixInstruction 用大白话。没有真实画面不得声称看过。若收到 appearancePolicy，按 reviewOrder 先读全景前后图，找同类里新增的亮暗、色差或材质异常，再看局部；核实共用设置、刻意例外和范围外未变。只有看过真实全景、局部及共用设置才另回 appearanceReviewed:true。"});
        const viewsMissing=spatialReview!==null&&viewPlan.some(([a])=>!spatialReview.images[a]||!spatialReview.images[beforeKey(a)]);
        const appearanceMissing=appearance&&(reviewed.appearanceReviewed!==true||reviewed.visualUnverified===true||viewsMissing);
        const issues=Array.isArray(reviewed.issues)?reviewed.issues:[];
        if(appearanceMissing)issues.push({severity:"P1",rubricId:"appearance-family-sweep",
          fixInstruction:"还没按全景核对同类，再看一遍整体和局部，确认共用设置和例外。"});
        return {...reviewed,issues,visualUnverified:appearanceMissing||reviewed.visualUnverified===true||(current.spatialVisual!==false&&viewsMissing)};
      };
      reviewer.member=current.reviewer;
      const verify=async ({iter,changedFiles})=>{
        const assets=inspectAssetChanges({cwd,base:baseSha,head:latestSha});
        if(assets.problems.length)return {passed:false,blocked:true,assetBlocked:true,log:assets.problems.join("\n")};
        const spatialResult=await spatial.verify(changedFiles);
        if(spatialResult.blocked)return {passed:false,blocked:true,log:spatialResult.log};
        if(appearance&&!validAppearanceSweep(latestSweep))return {passed:false,blocked:true,
          log:"缺少同类检查：至少列出两个核对位置及结果、参考物、共用设置，以及有理由的例外（没有就留空）。"};
        const checked=await run(current.verifyCmd,{cwd});
        let shot={passed:true,screenshotPath:null};
        if(multiAngle){
          for(const [key,angle,phase,viewZone] of viewPlan){
            const captured=await captureInternal({context:current,dir,iter,angle,phase,zone:viewZone,cwd,run});
            if(captured.passed)images[key]=captured.screenshotPath;else {delete images[key];shot.passed=false;}
          }
          shot.screenshotPath=images.eyeLevel??null;
        }else shot=await captureInternal({context:current,dir,iter,cwd,run});
        if(current.visual===true&&!shot.passed)return {passed:false,blocked:true,visualUnverified:true,log:"Could not capture the required internal views"};
        return {passed:checked.passed&&shot.passed,visualUnverified:!shot.passed,log:[spatialResult.log,checked.log,shot.passed?"":"Required internal screenshot unavailable"].filter(Boolean).join("\n"),screenshotPath:shot.screenshotPath};
      };
      const result=await runPipeline({card,actor:current.builder,title:current.title,spec:current.spec,rubric,builder,reviewer,verify,
        maxIters:current.maxIters??3});
      const last=result.history.at(-1);
      if(last?.verifyPassed&&last.p0===0&&last.p1===0&&!result.stopReason){
        const verifiedTip=result.latestSha;
        const assets=inspectAssetChanges({cwd,base:baseSha,head:verifiedTip});
        if(assets.problems.length)throw Error("Asset guard refused the verified version");
        const pushed=await run(["git","push","origin",verifiedTip+":refs/heads/main"],{cwd});
        if(!pushed.passed)throw Error("push refused; preserve local commit");
      }else{
        current={...current,next:null};
        result.payload.summary+="\n这一版未通过全部检查，改动留在本机，未送到大家共用的版本。";
      }
      await reporter(result.payload);
      log?.info?.("[pipeline] checkpoint queued",card.id,result.latestSha);
      return result;
    } catch(e) {
      // Preserve the actual current HEAD and all working files. No automatic retry.
      const head=await run(["git","rev-parse","HEAD"],{cwd}).catch(()=>null);
      if(head?.passed)latestSha=head.log.trim();
      current={...current,next:null};
      await reporter({actor:current.builder,title:"这一步没做完，先停下来",summary:"这次没有完整走完，我保留了现在的成果，没有退回旧版。",
        reviewText:"还有检查没有完成，不能当作已经通过。",nextStep:"你看完再决定：点「改方向」重新安排，点「先停」就不再动。继续前请先让成员核对现场。",
        changedFiles,commitSha:latestSha});
      log?.warn?.("[pipeline] stopped without rollback",card.id,e.message);
      return {latestSha,stopReason:"execution failed"};
    }
  };
}
