import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { coastalGroundHeight } from "../client/src/house/coastalLife.ts";
import { malibuShore } from "../client/src/house/malibu.ts";

const grade=(x,z)=>coastalGroundHeight(x,z,malibuShore);
for(let i=0;i<24;i++){
  const a=i*Math.PI/12,r=malibuShore(a);
  const at=u=>grade(r*u*Math.cos(a),r*u*Math.sin(a));
  assert(Math.abs(at(.8)-.016)<1e-8,"flat lawn");
  assert(at(.91)<at(.85),"sand slopes toward water");
  assert(Math.abs(at(1)+.156)<1e-8,"shore ends below tide");
}
assert(grade(9.6,16.1)>-.106,"relocated south palm is on dry land");
assert(grade(7.8,19.62)<-.141,"former palm site was offshore");
console.log("Coastal terrain grade and south palm placement OK");
