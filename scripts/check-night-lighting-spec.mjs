import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {PHASE_LOOK} from "../client/src/houseConfig.ts";
import {NIGHT_ROOM_LIGHT,NIGHT_ROOM_RATIO,roomEmission} from "../client/src/house/roomLightBudget.ts";

// 夜景灯光规范（docs/specs/小屋夜景灯光-优化规范.md）逻辑自查，
// 对应验收四图的口径（主人定不截图，参数逻辑代替）：
// 原始夜景 = 环境光 0.80/补光 0.16/均匀填充 .065；
// 优化后 = 环境光降 ≥30%、填充降、光池按房间比例、主灯奶油暖；
// 纯月光 = awake 0 时室内光池全零，只剩月光与蓝紫环境；
// 仅客厅灯 = 客厅比例最高（100），其余房间依次收暗。
// 角色不参与：本检查不加载任何住户模型/材质。
const night=PHASE_LOOK.night;
assert(night.hemiIntensity<=0.80*0.70,"night ambient down at least 30% from the original 0.80");
assert(night.hemiIntensity>=0.40,"ambient not crushed: gentle dusk, exterior stays readable");
assert(night.fillIntensity<0.16,"northwest fill pulled back");
assert(night.exposure>=1.10,"sea/exterior exposure kept bright");
assert.equal(night.bg,"#7e7ea6","blue-purple clean gradient horizon kept, no light band");
assert(NIGHT_ROOM_LIGHT.fill<0.065,"uniform room fill reduced, pools carry the light");
assert(NIGHT_ROOM_LIGHT.poolShoulder>0.52,"lamp pools brighter at the centre");
assert.deepEqual({...NIGHT_ROOM_RATIO},
  {living:1,kitchen:.85,piano:.65,desk:.80,attic:.55,courtyard:.25},
  "room brightness ratios living100 kitchen85 piano65 desk80 attic55 courtyard25");
const pools=roomEmission();
pools.setPhase("night");
assert.equal(pools.uniforms.roomFill.value,NIGHT_ROOM_LIGHT.fill);
const tint=pools.uniforms.roomTint.value.find(c=>c.r>0);
assert(tint&&tint.r>tint.g&&tint.g>tint.b,"main lamp cream-warm tint (2700-3200K family)");
pools.setMix([0,0,0,1],0);
assert.equal(pools.uniforms.roomFill.value,0,"moon-only state: no interior fill");
assert(pools.uniforms.roomTint.value.every(c=>c.r===0&&c.g===0&&c.b===0),
  "moon-only state: all interior pools off");
console.log("Night lighting spec: ambient -35%, fill/pools/room ratios/moon-only logic OK; characters untouched.");
