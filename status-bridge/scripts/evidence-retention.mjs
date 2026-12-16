#!/usr/bin/env node
import {pruneConsumedEvidence} from "../src/evidence-retention.mjs";
import {repoRoot,stateRoot} from "../src/pipeline-host.mjs";

if(process.argv.slice(2).some(x=>x!=="--dry-run")){
  console.error("Usage: node status-bridge/scripts/evidence-retention.mjs --dry-run");
  process.exitCode=2;
}else{
  const result=await pruneConsumedEvidence({repoRoot,stateDir:process.env.AIHOUSE_STATE_DIR||stateRoot,dryRun:true});
  console.log(JSON.stringify(result,null,2));
}
