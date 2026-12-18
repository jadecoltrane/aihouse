import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";

import {parseArgs} from "node:util";
import {checkPictureWindows} from "./check-picture-windows.mjs";

function checkWindowBalconyLayers(m,full){
  const untrimmed=buildShell(m,{windowTrim:false,balconyDecor:false});
  function paneSignature(g) {
    const panes=[];
    g.updateMatrixWorld(true);
    g.traverse(o=>{
      if(o.isMesh && o.userData.glassLayer) {
        const box=new T.Box3().setFromObject(o,true);
        panes.push(JSON.stringify([o.userData.glassLayer,o.renderOrder,box.min.toArray(),box.max.toArray()]));
      }
    });
    return panes.sort();
  }
  for(const [name,g] of Object.entries(full))
    assert.deepEqual(paneSignature(untrimmed[name]),paneSignature(g),"glazing changed in "+name);
  for(const name of ["south_balcony_slab","south_balcony_tread","south_balcony_guard_top","south_balcony_guard_base","south_balcony_guard_post"]){
    const b=g=>new T.Box3().setFromObject(g.getObjectByName(name),true);
    assert(b(full.slab_2f).equals(b(untrimmed.slab_2f)), "structural balcony part moved: "+name);
  }
  for(const name of ["south_balcony_diamonds","south_balcony_cornice","facade_fairy_beads"]){
    assert(full.slab_2f.getObjectByName(name));
    assert(!untrimmed.slab_2f.getObjectByName(name));
  }
  assert(full.wall_2f_w.getObjectByName("west_studio_shutter"));
  assert(!untrimmed.wall_2f_w.getObjectByName("west_studio_shutter"));
  assert(untrimmed.wall_2f_w.getObjectByName("west_studio_arch"));
  assert(full.wall_2f_w.getObjectByName("facade_box_w2f_w_studio"));
  assert(untrimmed.wall_2f_w.getObjectByName("facade_box_w2f_w_studio"));
  assert(full.wall_2f_e.getObjectByName("manor_fanlight"));
  assert(!untrimmed.wall_2f_e.getObjectByName("manor_fanlight"));
  for(const mobile of [false,true]){
   const original=buildVilla({mobile,manualViewAnimation:true});
   const windows=buildVilla({windowTrim:false,mobile,manualViewAnimation:true});
   const balcony=buildVilla({balconyDecor:false,mobile,manualViewAnimation:true});
   for(const v of [original,windows,balcony]) {
    v.setView("show");v.advanceView(performance.now()+950);
    assert(v.groups.slab_2f && v.groups.wall_2f_s);
   }
   assert(windows.stats().triangles<original.stats().triangles);
   assert(balcony.stats().triangles<original.stats().triangles);
   for(const v of [original,windows,balcony])v.dispose();
  }
  console.log("Window glass and balcony guard geometry stay in place when decorative layers are removed.");
}
if(import.meta.main){
  const {values}=parseArgs({options:{"with-picture-windows":{type:"boolean"}}});
  const m=createMaterials(values["with-picture-windows"]?2:undefined);
  const full=buildShell(m);
  if(values["with-picture-windows"])checkPictureWindows(m,full);
  checkWindowBalconyLayers(m,full);
}
