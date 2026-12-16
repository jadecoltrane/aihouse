import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { Box3, Raycaster, Vector3 } from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { ELEVATOR_SLAB_OPENING, FLOOR_Y } from "../client/src/house/villaConfig.ts";

const {x0,x1,z0,z1}=ELEVATOR_SLAB_OPENING;
for(const mobile of [false,true]){
  const villa=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
  try {
    const {groups:{elevator_shaft:shaft,elevator_car:car}}=villa;
    const fullBudget=villa.stats();
    for(const [view,floor,room] of [
      ["f3","f3"],["f2","f2"],["f1","f1"],["studio","f2"],["living","f1"],
      ["focus","f3","阁楼睡房"],["focus","f2","工作室"],["focus","f1","客厅"],
    ]){
      const carY=car.position.y;
      villa.setView(view,room);
      for(const azimuth of [35,125,215,305]){
        villa.setAzimuth(azimuth);
        villa.advanceView(performance.now()+1000);
        const cap=shaft.getObjectByName("elevator_cutaway_floor");
        if(floor==="f1")assert.equal(cap,undefined,"ground storey uses its real slab");
        else{
          assert(cap?.visible,"cutaway has an opaque floor");
          assert.equal(cap.material.transparent,false);
          assert.equal(cap.castShadow,false);
          assert.equal(cap.userData.skipVillaPicking,true);
        }
        assert.equal(car.position.y,carY,"view never teleports the real car");
        assert.equal(car.visible,FLOOR_Y[floor]===carY,"other-floor cabin hidden");
        for(const f of ["f1","f2","f3"])assert.equal(villa.groups["elevator_"+f].visible,f===floor);
        villa.group.updateMatrixWorld(true);
        if(!cap){
          const ray=new Raycaster(new Vector3((x0+x1)/2,FLOOR_Y.f1+.1,(z0+z1)/2),new Vector3(0,-1,0));
          assert(ray.intersectObject(villa.groups.slab_1f,true).length,"ground floor blocks the terrain");
          continue;
        }
        const bounds=new Box3().setFromObject(cap);
        assert(Math.abs(bounds.max.y-(FLOOR_Y[floor]-.004))<.0001);
        const a=azimuth*Math.PI/180;
        for(const x of [x0-.004,(x0+x1)/2,x1+.004])for(const z of [z0-.004,(z0+z1)/2,z1+.004]){
          const aim=new Vector3(x,bounds.max.y,z);
          const origin=aim.clone().add(new Vector3(3*Math.sin(a),3,3*Math.cos(a)));
          assert(new Raycaster(origin,aim.sub(origin).normalize()).intersectObject(cap).length,
            "no line of sight through the opening, even at the slab seam");
        }
      }
    }
    // Even if the car is parked upstairs, visibility follows its real landing.
    car.position.y=FLOOR_Y.f2;
    villa.setView("f2");assert(car.visible);
    villa.setView("f1");assert(!car.visible);
    for(const view of ["daily","open","show","coast","focus"]){
      villa.setView(view);
      assert(car.visible);
      assert.equal(shaft.getObjectByName("elevator_cutaway_floor"),undefined,"full shaft is open");
      for(const f of ["f1","f2","f3"])assert(villa.groups["elevator_"+f].visible);
      assert.deepEqual(villa.stats(),fullBudget,"no extra overview draws");
    }
  } finally {villa.dispose();}
}
console.log("Elevator cutaways: three floors, room shortcuts, four orbit directions, opaque shaft base, real car parking, and full-house restore.");
