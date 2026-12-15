import assert from "node:assert/strict";
import {sampleShoppingWalk,SHOP_VISITS,WALK_LENGTH} from "../client/src/house/islandWalk.ts";
for(let actor=0;actor<6;actor++){
  const shop=SHOP_VISITS[actor%3];
  const direction=actor%2===0?1:-1;
  let stops=0,moving=0,previous;
  for(let t=0;t<WALK_LENGTH+35;t+=.05){
    const p=sampleShoppingWalk(t,actor,.95,direction,0);
    assert([p.x,p.y,p.z,p.yaw].every(Number.isFinite));
    if(previous)assert(Math.hypot(p.x-previous.x,p.z-previous.z)<.09,"continuous walking, no teleport");
    if(p.shopping){
      assert.equal(p.walking,false);
      assert.equal(p.x,shop.x);assert.equal(p.z,shop.z);
      assert.equal(p.yaw,0);stops++;
    }else if(p.walking)moving++;
    previous=p;
  }
  assert(stops*.05>=shop.dwell-.1&&moving>100,"visitor stops at shop and resumes walk");
}
console.log("All six visitors walk to their shops, dwell and rejoin the ring.");
