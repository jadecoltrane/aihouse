import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {AnimationClip, Bone, Group, VectorKeyframeTrack} from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {captureVillaWalkGeometry} from "../client/src/house/villaWalkGeometry.ts";
import {createVillaNavigator} from "../client/src/house/villaWalkRoute.ts";
import {residentSpots} from "../client/src/villaResidents.ts";
import {CHII_KITCHEN_END, CHII_PILOT_PROFILE, CHII_WALK_CLIP, createChiiKitchenPilot, readChiiKitchenPilot} from "../client/src/chiiKitchenPilot.ts";

const {floor,x,z}=residentSpots[0], from={floor,x,z}, to=CHII_KITCHEN_END;
for (const mobile of [false,true]) {
  const house=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
  try {
    const nav=createVillaNavigator(captureVillaWalkGeometry(house.group,house.groups), CHII_PILOT_PROFILE);
    assert(nav.clear(from),"authored kitchen standing point");
    assert(nav.clear(to),"authored dining approach");
    assert(nav.clearSegment(from,to),"same-floor swept route clears real slabs, walls and furnishings");
    assert(!nav.clearSegment(from,{floor:1,x:-.89,z:-.71}),"do not walk through chair to claim seating");
  } finally {house.dispose();}
}

const original=globalThis.location;
globalThis.location=new URL("https://villa.test/?villaPilot=chii-kitchen-walk");
globalThis.__villaChiiKitchenPilot={assetUrl:"https://elsewhere.test/asset.glb",strideMeters:.78};
assert.equal(readChiiKitchenPilot(),undefined);
globalThis.__villaChiiKitchenPilot={assetUrl:"/private/review.glb",strideMeters:-1};
assert.equal(readChiiKitchenPilot(),undefined);
globalThis.__villaChiiKitchenPilot={assetUrl:"/private/review.glb",strideMeters:.78,phaseOffset:8/29};
const input=readChiiKitchenPilot();
assert.equal(input.assetUrl,"https://villa.test/private/review.glb");
globalThis.location=new URL("https://villa.test/");
assert.equal(readChiiKitchenPilot(),undefined,"normal load never starts a pilot");
globalThis.location=original;
delete globalThis.__villaChiiKitchenPilot;

const root=new Group(),model=new Group(),hip=new Bone();
hip.name="Hips";hip.position.set(0,.68,0);model.add(hip);root.add(model);root.position.set(from.x,.453,from.z);
const clip=new AnimationClip(CHII_WALK_CLIP,1,[new VectorKeyframeTrack("Hips.position",[0,.5,1],[0,.68,0,0,.71,0,0,.68,0])]);
assert.equal(createChiiKitchenPilot(root,model,clip,{...input,from,to:{...to,floor:2}}),undefined);
const go=createChiiKitchenPilot(root,model,clip,{...input,from,to});
assert(go);
go.tick(1,false);
assert.equal(go.phase(),"ready");assert.equal(root.position.x,from.x);
let past=from.x,animated=false;const phases=new Set();
for(let i=0;i<320;i++){
  go.tick(1/60,true);
  const phase=go.phase();phases.add(phase);
  assert.equal(root.position.y,.453,"root never dips beneath slab");
  assert(root.position.x>=past-1e-9 && root.position.x<=to.x+1e-9);
  if(phase==="turning")assert.equal(root.position.x,from.x);
  if(phase==="walking" && hip.position.y>.686)animated=true;
  past=root.position.x;
}
assert(animated);
assert.deepEqual([...phases],["ready","turning","walking","stopped"]);
assert.deepEqual(root.position.toArray(),[to.x,.453,to.z]);
assert(Math.abs(hip.position.y-.68)<1e-6,"stop restores idle, not mid-step");
go.dispose();
console.log("Chii private pilot: actual desktop/mobile 1F swept clearance, opt-in, same-origin/path, pause, live pose, standing stop.");
