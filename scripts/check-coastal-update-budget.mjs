import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindCoastalLife} from "../client/src/house/coastalLife.ts";
import {VIEW_CAMERA} from "../client/src/house/villaConfig.ts";

const mk=()=>{
 const villa=buildVilla({mobile:true,lowCostGlass:true,manualViewAnimation:true});
 const host=villa.group.getObjectByName("malibu_coastal_life_actors");
 const state=host.userData.coastalLifeState;
 const selected=[...state.gulls,...state.boats,...state.kayaks,...state.floatSwimmers,...state.lapSwimmers];
 const counters=selected.map(({root})=>{
  const count={n:0},set=root.position.set.bind(root.position);
  root.position.set=(...args)=>{count.n++;return set(...args);};
  return count;
 });
 return {villa,host,state,selected,counters,tick:bindCoastalLife(villa.group)};
};
const base=mk(),filtered=mk();
try {
 const pair=[base,filtered];
 const day=[0,1,0,0];
 for(const {villa} of pair)villa.setPhaseMix(day,1);
 const camera=new T.PerspectiveCamera(35,390/844,.05,142);
 const frustum=new T.Frustum(), matrix=new T.Matrix4();
 const setCamera=(position,target)=>{
  camera.position.set(...position);camera.lookAt(...target);
  camera.updateWorldMatrix(true,false);
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 };
 const viewport=(mode)=>{
  const view=VIEW_CAMERA[mode],distance=mode==="coast"?33:12;
  const ang=view.azimuthDeg*Math.PI/180, target=[view.target.x,view.target.y,view.target.z];
  setCamera([target[0]+distance*Math.sin(ang),target[1]+5,target[2]+distance*Math.cos(ang)],target);
 };
 const visible=(o)=>{
  for(let p=o;p;p=p.parent)if(!p.visible)return false;
  return true;
 };
 const posesMatch=(a,b)=>{
  const pose=(root)=>{const arr=[];root.traverse(o=>arr.push([o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.visible]));return arr;};
  assert.deepEqual(pose(a.root),pose(b.root));
 };
 const testVisible=()=>{
  base.villa.group.updateMatrixWorld(true);
  let seen=0;
  for(const [i,a] of base.selected.entries()){
   let onCamera=false;
   a.root.traverse(o=>{if(o.isMesh&&visible(o)&&frustum.intersectsObject(o))onCamera=true;});
   if(onCamera){seen++;posesMatch(a,filtered.selected[i]);}
  }
  return seen;
 };
 const total=(item)=>item.counters.reduce((s,c)=>s+c.n,0);
 viewport("f1");
 for(let i=0;i<50;i++){base.tick(.05,false);filtered.tick(.05,false,camera);testVisible();}
 const baseF1=total(base)-base.selected.length, filteredF1=total(filtered)-filtered.selected.length;
 assert(filteredF1<=baseF1*.50,"default narrow villa floor view must skip at least half of offscreen route pose updates");
 let seen=0;
 // Swing the camera between near floors and the panorama while all clocks
 // continue, and test first on-screen frame at each camera/phase change.
 for(let i=0;i<220;i++){
  if(i%7===0)viewport(i%2===0?"f1":"coast");
  if(i%11===0){
   const angle=i*.47;
   setCamera([31*Math.cos(angle),12,31*Math.sin(angle)],[8,0,12]);
  }
  if(i===65||i===125||i===175){
   for(const {host} of pair){
    host.userData.setCoastalWeather(i===65?.65:0,0);
    host.userData.setCoastalPhase(i===125?"night":"day");
   }
  }
  const reduce=i>185&&i<200;
  base.tick(.069,reduce);filtered.tick(.069,reduce,camera);
  seen+=testVisible();
 }
 assert(seen>100,"moving camera/phase fixture must exercise real visible actor poses");
 // Unculling on the next painted frame must recover the exact transform and
 // retain every registered actor. The selected effects don't own visibility.
 base.tick(.05,false);filtered.tick(.05,false);
 for(const [i,a] of base.selected.entries())if(visible(a.root))posesMatch(a,filtered.selected[i]);
 console.log(JSON.stringify({baseF1,filteredF1,seen,baseTotal:total(base),filteredTotal:total(filtered)}));
} finally {base.villa.dispose();filtered.villa.dispose();}
