import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const base=process.argv[2] || fileURLToPath(new URL("../assets/dining-cast/v1/",import.meta.url));
const json=file=>JSON.parse(fs.readFileSync(path.join(base,file),"utf8"));
const stage=json("stage.json");
assert.equal(stage.layout,"villa-1f-round-dining");
assert.equal(stage.pullH,.09);
assert.equal(stage.tableDiameterH,.90);
const table=stage.topCenterWorldXYZ,seats=Object.entries(stage.members);
assert.equal(seats.length,4);
for(const [id,seat] of seats){
  assert(["chii","gemini","grok","gpt"].includes(id));
  assert.equal(seat.model,id+".glb");
  const [x,y,z]=seat.seatedXYZ;
  assert.equal(y,.45);
  assert(Math.abs(Math.hypot(x-table[0],z-table[2])-(Math.SQRT2*.435+.09))<1e-7);
  const file=fs.readFileSync(path.join(base,seat.model));
  assert.equal(file.toString("ascii",0,4),"glTF");
  assert.equal(file.readUInt32LE(4),2);
  assert.equal(file.readUInt32LE(8),file.length);
  const header=JSON.parse(file.toString("utf8",20,20+file.readUInt32LE(12)));
  assert(header.extensionsRequired?.includes("EXT_meshopt_compression"));
  assert(header.buffers.every(b=>b.uri==null));
  assert(header.images.every(i=>i.uri==null&&i.bufferView!==undefined));
  const expected=[seat.idleClip,seat.interactionClip];
  if(id==="gemini"){
    expected.push("GeminiArrival","GeminiDeparture");
    const exit=header.animations.find(a=>a.name==="GeminiDeparture");
    assert(exit);
    assert(Math.abs(Math.max(...exit.samplers.map(s=>header.accessors[s.input].max?.[0]??0))-14.29)<.001);
    const arrival=header.animations.find(a=>a.name==="GeminiArrival");
    assert(arrival);
    const elapsed=Math.max(...arrival.samplers.map(s=>header.accessors[s.input].max?.[0]??0));
    assert(Math.abs(elapsed-10.35)<.001);
    assert(header.nodes.some(n=>n.name==="Pull")&&header.nodes.some(n=>n.name==="Promenade"));
  }
  if(id==="grok"){
    expected.push("GrokArrival");
    const arrival=header.animations.find(a=>a.name==="GrokArrival");
    assert(arrival);
    assert(Math.abs(Math.max(...arrival.samplers.map(s=>header.accessors[s.input].max?.[0]??0))-6.67)<.001);
    assert(header.nodes.some(n=>n.name==="Pull")&&header.nodes.some(n=>n.name==="Promenade"));
  }
  assert.deepEqual(header.animations.map(a=>a.name).sort(),expected.sort());
  assert.equal(seat.idleClip,id==="grok"?"RoundSalonSeatedHem":"SalonSeated");
  if(id==="gpt"){
    assert.equal(seat.interactionClip,"SalonDiningObserve");
    assert.equal(seat.propFile,null);
    continue;
  }
  assert.equal(seat.interactionClip,"RoundSalonTeaLift");
  assert.equal(seat.propFile,id+"-tea-prop.json");
  const prop=json(seat.propFile);
  assert.equal(prop.clip,seat.interactionClip);
  assert.equal(prop.chair_pull_H,stage.pullH);
  const action=header.animations.find(a=>a.name===seat.interactionClip);
  const seconds=Math.max(...action.samplers.map(s=>header.accessors[s.input].max?.[0]??0));
  assert(Math.abs(seconds-prop.duration_seconds)<.003);
  assert.equal(prop.times.length,prop.frames.length);
  assert(prop.times.every((t,i)=>Number.isFinite(t)&&(i===0||t>prop.times[i-1])));
}
console.log("Dining assets: four fixed seat frames, embedded compressed models and three synchronized cup clocks, Gemini’s arrival and departure, and Grok’s arrival.");
