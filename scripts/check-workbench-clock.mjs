// node --test scripts/check-workbench-clock.mjs (Node 24)
import test from "node:test";
import assert from "node:assert/strict";
import { currentPulse, nextPulseExpiry, reportTime } from "../client/src/progress.ts";

const project = { name:"demo", status:"active", currentStep:1, steps:[{id:"s"}], mapVersion:"v1" };
const live = { active:true, project:"demo", stepIndex:1, stepId:"s", version:"v1",
  startedAt:0, updatedAt:1000, timeoutMs:180000 };

test("local clock skew and missing server time", () => {
  assert.equal(reportTime(1000,7000,9000),3000);
  assert.equal(reportTime(1000,7000,5000),1000);
  assert.equal(reportTime(undefined,7000,9000),9000);
});
test("a report stops being live at exactly 90 seconds", () => {
  assert.equal(currentPulse(project,[live],90999,false),live);
  assert.equal(nextPulseExpiry([live],90999),1);
  assert.equal(currentPulse(project,[live],91000,false),undefined);
  assert.equal(nextPulseExpiry([live],91000),null);
});
test("earlier task deadline wins, then remaining members expire", () => {
  const short = {...live,timeoutMs:5000};
  const pulses = [live,short,{...live,active:false,timeoutMs:2500}];
  assert.equal(nextPulseExpiry(pulses,2000),3000);
  assert.equal(currentPulse(project,[short],5000,false),undefined);
  assert.equal(nextPulseExpiry(pulses,5000),86000);
  assert.equal(nextPulseExpiry(pulses,200000),null);
});
test("delayed, sealed and outdated reports never appear live", () => {
  assert.equal(currentPulse(project,[live],2000,true),undefined);
  assert.equal(currentPulse({...project,archiveState:"sealed"},[live],2000,false),undefined);
  assert.equal(currentPulse(project,[{...live,version:"old"}],2000,false),undefined);
});
