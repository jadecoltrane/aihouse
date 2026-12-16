import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseArgs} from "node:util";
import {buildVilla} from "../client/src/house/index.ts";

const metrics=["drawCalls","triangles"];
const modes=["desktop","mobile"];
export function compareVillaBudget(budget, mode, stats, strict=false) {
  const target=budget?.goal, baseline=budget?.knownOverageBaseline?.[mode];
  if(budget?.schema!==1||!modes.includes(mode)||metrics.some(k=>[target?.[k],baseline?.[k],stats?.[k]]
    .some(n=>!Number.isInteger(n)||n<0))) throw Error("Invalid villa static budget or counts");
  return metrics.map(k=>({
    metric:k, actual:stats[k], goal:target[k], baseline:baseline[k],
    // Values already below the goal must stay within the goal. Values
    // over it must not rise above the audited revision in ordinary scene work.
    limit:strict?target[k]:Math.max(target[k],baseline[k]),
  })).map(row=>({...row,overGoal:row.actual>row.goal,passed:row.actual<=row.limit}));
}

function main() {
  const {values}=parseArgs({options:{strict:{type:"boolean"}}});
  const budget=JSON.parse(readFileSync(new URL("../.aihouse/villa-static-budget.json",import.meta.url),"utf8"));
  assert(/^[a-f0-9]{40}$/.test(budget.measuredFrom),"The existing overage must point to an examined repository revision");
  const fake={...budget.knownOverageBaseline.mobile};
  fake.drawCalls=Math.max(fake.drawCalls,budget.goal.drawCalls)+1;
  assert(compareVillaBudget(budget,"mobile",fake).some(m=>!m.passed),"Gate must detect a real regression");
  const failures=[];
  for(const mode of modes){
    const mobile=mode==="mobile",villa=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
    try {
      for(const phase of ["day","night"]){
        villa.setPhase(phase);
        const result=compareVillaBudget(budget,mode,villa.stats(),values.strict);
        for(const row of result){
          const detail=`${mode}/${phase} ${row.metric}: ${row.actual} (original goal ${row.goal}, known baseline ${row.baseline})`;
          if(!row.passed) failures.push(detail);
          else if(row.overGoal) console.warn("KNOWN OVER BUDGET: "+detail);
          else console.log("IN BUDGET: "+detail);
        }
      }
    } finally {villa.dispose();}
  }
  if(failures.length){
    for(const detail of failures)console.error("VILLA STAT BUDGET FAILURE: "+detail);
    process.exitCode=1;
  }
}
if(import.meta.main)main();
