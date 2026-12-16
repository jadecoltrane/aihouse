import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {inspectAssetChanges,REPO_ASSET_LIMITS} from "./check-repo-assets.mjs";

const cwd=mkdtempSync(join(tmpdir(),"aihouse-asset-gate-"));
const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
function write(path,data){
  mkdirSync(dirname(join(cwd,path)),{recursive:true});
  writeFileSync(join(cwd,path),data);
}
try {
  git("init","-b","main");
  git("config","user.email","test@example.test");
  git("config","user.name","Test");
  write(".gitignore",".aihouse/runs/\n*.blend\n");
  write("README.md","baseline");
  // A historical file is not re-flagged and no git history is rewritten.
  write("archive/old.gif",Buffer.alloc(REPO_ASSET_LIMITS.imageBytes+1));
  git("add",".");git("commit","-m","baseline");
  const base=git("rev-parse","HEAD");
  write("public/icon.webp",Buffer.alloc(3000,1));
  git("add","public/icon.webp");
  assert.deepEqual(inspectAssetChanges({cwd,staged:true}).problems,[]);
  git("commit","-m","small runtime icon");
  write(".aihouse/runs/unit/iter-1.png","internal screenshot fixture");
  write("模型/初稿.BLEND","master fixture");
  write("docs/设计 图\n版.png",Buffer.alloc(REPO_ASSET_LIMITS.imageBytes+1,2));
  git("add","-f",".aihouse/runs/unit/iter-1.png","模型/初稿.BLEND","docs");
  let result=inspectAssetChanges({cwd,staged:true});
  assert(result.problems.some(p=>p.startsWith("LOCAL_ONLY")));
  assert(result.problems.some(p=>p.startsWith("SOURCE_ASSET")));
  assert(result.problems.some(p=>p.startsWith("IMAGE_TOO_LARGE")));
  git("commit","-m","forced add");
  git("rm","-r","-f",".aihouse/runs","模型","docs");git("commit","-m","delete later");
  result=inspectAssetChanges({cwd,base,head:git("rev-parse","HEAD")});
  assert(result.problems.some(p=>p.startsWith("LOCAL_ONLY")),"A later deletion does not erase an earlier outbound blob");
  assert(result.problems.some(p=>p.startsWith("SOURCE_ASSET")));
  for(let i=1;i<=4;i++)write("public/icon-"+i+".png",Buffer.alloc(REPO_ASSET_LIMITS.imageBytes,i+2));
  git("add","public");
  assert(inspectAssetChanges({cwd,staged:true}).problems.some(p=>p.startsWith("TOTAL_ASSETS_TOO_LARGE")));
  console.log("Asset gate fixtures passed: staged, private forced add, masters, image/total limit, and outbound history.");
}finally{rmSync(cwd,{recursive:true,force:true});}
