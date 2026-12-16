import * as THREE from "three";
import { buildVilla } from "../../client/src/house/index";
import { PHASE_LOOK, ROOM_FOCUS, type DayPhase, type RoomName } from "../../client/src/houseConfig";
import { bindTerraceGlow } from "../../client/src/house/terraceGlow";
import { singlePhase } from "../../client/src/house/continuousEnvironment";
import { FLOOR_Y, VIEW_CAMERA } from "../../client/src/house/villaConfig";

const roomFor: Record<string,RoomName> = {
  living_room:"客厅", dining:"餐厅", kitchen:"厨房", sunroom:"花房",
  tea_room:"茶室", foyer:"客厅", studio:"工作室", study:"书房", piano:"书房",
  hall_2f:"衣帽间", dressing:"衣帽间", bedroom:"衣帽间", attic:"阁楼睡房", bath:"阁楼睡房",
};
const params = new URLSearchParams(location.hash.slice(1));
const angle = params.get("angle") === "overhead" ? "overhead" : "eyeLevel";
const phase:DayPhase = params.get("phase") === "night" ? "night" : "day";
const zone = params.get("zone") ?? "";
try {
  const look = PHASE_LOOK[phase];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(look.bg);
  const sky = new THREE.HemisphereLight(look.hemiSky,look.hemiGround,look.hemiIntensity);
  const sun = new THREE.DirectionalLight(look.sunColor,look.sunIntensity);
  sun.position.set(...look.sunPos);
  const fill=new THREE.AmbientLight(look.fillColor,look.fillIntensity);
  scene.add(sky,sun,fill);
  const villa=buildVilla({ manualViewAnimation:true });
  scene.add(villa.group);
  const weights=singlePhase(phase);
  const bounce=villa.bindRoomLighting(), terrace=bindTerraceGlow(villa.group);
  villa.setPhaseMix(weights,1);bounce(weights,1);terrace(weights[3]);
  const room = Object.hasOwn(roomFor,zone) ? roomFor[zone] : undefined;
  const focus = room ? ROOM_FOCUS[room] : undefined;
  const coast = zone === "coast" || zone === "courtyard";
  const outdoor = coast || zone.startsWith("facade_");
  const view = zone === "coast" ? VIEW_CAMERA.coast : VIEW_CAMERA.show;
  const floor = focus ? FLOOR_Y[`f${focus.floor}`] : FLOOR_Y.f1;
  const pos = focus?.target ?? (zone==="courtyard" ? {x:0,y:.6,z:1.5} : view.target);
  const center = new THREE.Vector3(pos.x, pos.y,pos.z);
  // The plan uses the production cutaway, not a second assembly with altered props.
  const azimuth = focus?.azimuthDeg ?? ({facade_south:0,facade_east:90,facade_north:180,facade_west:270}[zone] ?? view.azimuthDeg);
  if (focus && room) villa.setView("focus",room);
  else if (!outdoor) villa.setView("open");
  else villa.setView("show");
  villa.setAzimuth(azimuth);
  villa.advanceView(performance.now()+1000);
  const camera = angle === "overhead"
    ? new THREE.OrthographicCamera(-(focus?3.9:coast?22:8),focus?3.9:coast?22:8,focus?2.925:coast?16.5:6, -(focus?2.925:coast?16.5:6),.05,150)
    : new THREE.PerspectiveCamera(focus?49:42,4/3,.035,150);
  if (angle === "overhead") {
    camera.up.set(0,0,-1);
    camera.position.set(center.x,center.y+23,center.z);
  } else {
    const a=azimuth*Math.PI/180, distance=focus?2.0:zone==="coast"?33:zone==="courtyard"?10:11;
    if(focus)center.y=floor+.83;
    camera.position.set(center.x+distance*Math.sin(a),focus?floor+1.23:outdoor?2.5:3.25,center.z+distance*Math.cos(a));
  }
  camera.lookAt(center);
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,logarithmicDepthBuffer:true});
  renderer.setSize(1024,768);
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=look.exposure;
  renderer.debug.onShaderError=(_gl,_program,vertex,fragment)=>{throw Error([_gl.getShaderInfoLog(vertex),_gl.getShaderInfoLog(fragment)].filter(Boolean).join("\n"));};
  renderer.render(scene,camera);
  if(renderer.info.render.triangles<100) throw Error("No villa geometry in render");
  const image=renderer.domElement.toDataURL("image/png").split(",")[1];
  if (!image) throw Error("Empty render");
  document.body.textContent="AIHOUSE_PNG:"+image;
  villa.dispose();
  renderer.dispose();
} catch (error) {
  document.body.textContent="AIHOUSE_ERROR:"+String(error);
}
