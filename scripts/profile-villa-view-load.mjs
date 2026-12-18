#!/usr/bin/env bun
import "./canvas-stub.mjs";
import {parseArgs} from "node:util";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindMobileCoastFrustum} from "../client/src/house/coastFrustum.ts";
import {bindCoastalLife} from "../client/src/house/coastalLife.ts";
import {CAMERA_CONFIG} from "../client/src/houseConfig.ts";
import {coastCamera,VIEW_CAMERA} from "../client/src/house/villaConfig.ts";

const modes=["daily","open","show","coast","f1","f2","f3","living","studio","focus"];
const {values}=parseArgs({options:{
  width:{type:"string",default:"390"},height:{type:"string",default:"844"},
  view:{type:"string",multiple:true},baseline:{type:"boolean"},phase:{type:"string",default:"day"},
}});
const width=Number(values.width),height=Number(values.height),aspect=width/height;
if(!Number.isFinite(aspect)||width<=0||height<=0)throw Error("Viewport dimensions must be positive");
const views=values.view??["coast","daily","f1","f2","f3"];
if(!views.every(view=>modes.includes(view)))throw Error("Unknown view");
if(!["morning","day","dusk","night"].includes(values.phase))throw Error("Unknown phase");

const villa=buildVilla({mobile:true,lowCostGlass:true,manualViewAnimation:true});
const actorHost=villa.group.getObjectByName("malibu_coastal_life_actors");
const land=villa.group.getObjectByName("malibu_coastal_static_batch");
const visitors=actorHost?.userData.bindVisitorInstances(!values.baseline);
const trim=land?.isMesh?bindMobileCoastFrustum(land):undefined;
try {
  const setBounce=villa.bindRoomLighting();
  villa.setPhase(values.phase);setBounce(values.phase);
  const tick=bindCoastalLife(villa.group);
  for(let i=0;i<21;i++)tick(.06,false);
  const names=new Map(Object.entries(villa.groups).map(([key,group])=>[group,key]));
  function zone(mesh){
    for(let at=mesh;at;at=at.parent){
      if(at.name==="malibu_coastal_life_actors"||at.name==="bay_observation_wheel")return at.name;
      if(names.has(at))return names.get(at);
    }
    return "other";
  }
  // Same preset distance, sign conventions, and mobile target adjustment as scene.tsx.
  function cameraFor(view){
    const wide=view==="coast"?coastCamera(aspect):null;
    const p=wide??VIEW_CAMERA[view];
    const tanHalf=Math.tan(T.MathUtils.degToRad(CAMERA_CONFIG.fov)/2);
    const fit=Math.max((CAMERA_CONFIG.fit.houseH/2+CAMERA_CONFIG.fit.margin)/tanHalf,
      (CAMERA_CONFIG.fit.houseW/2+CAMERA_CONFIG.fit.margin)/tanHalf/Math.max(aspect,.3)*CAMERA_CONFIG.fit.widthCrop);
    const d=wide?.distance??(view==="show"?fit*(aspect<.75?1.10:1.065):view==="daily"?fit:
      Math.max(CAMERA_CONFIG.floorFocus.minDistance,fit*CAMERA_CONFIG.floorFocus.distanceScale));
    const camera=new T.PerspectiveCamera(p.fov,aspect,CAMERA_CONFIG.near,wide?142:CAMERA_CONFIG.far);
    const target=new T.Vector3(p.target.x,p.target.y,p.target.z);
    if(aspect<.75&&!wide&&(view==="daily"||view==="show"))target.y+=.25;
    const e=T.MathUtils.degToRad(p.elevationDeg),a=T.MathUtils.degToRad(p.azimuthDeg),h=d*Math.cos(e);
    camera.position.set(target.x+h*Math.sin(a),target.y+d*Math.sin(e),target.z-h*Math.cos(a));
    camera.lookAt(target);camera.updateMatrixWorld(true);
    return {camera,near:d<12};
  }
  const passes=m=>m?.visible?(m.transparent&&m.side===T.DoubleSide&&!m.forceSinglePass?2:1):0;
  for(const view of views){
    const {camera,near}=cameraFor(view);
    villa.setView(view);villa.advanceView(performance.now()+3000);villa.setNearDetail(near);
    villa.group.updateMatrixWorld(true);
    visitors?.prepare(camera);
    trim?.(camera,true,!values.baseline);
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const zones=new Map();
    villa.group.traverseVisible(o=>{
      if(!o.isMesh||!camera.layers.test(o.layers)||(o.frustumCulled&&!frustum.intersectsObject(o)))return;
      const geo=o.geometry,max=geo.index?.count??geo.attributes.position.count;
      const n=o.isInstancedMesh?o.count:1;
      const start=geo.drawRange.start,end=Math.min(max,start+geo.drawRange.count);
      const key=zone(o), row=zones.get(key)??{draws:0,triangles:0};
      const groups=Array.isArray(o.material)?geo.groups:[{start:0,count:max,materialIndex:0}];
      for(const g of groups){
        const p=passes(Array.isArray(o.material)?o.material[g.materialIndex]:o.material);
        const vertices=Math.min(end,g.start+g.count)-Math.max(start,g.start);
        if(p>0&&vertices>0&&n>0){row.draws+=p;row.triangles+=vertices/3*n*p;}
      }
      if(row.draws)zones.set(key,row);
    });
    const rows=[...zones].sort(([,a],[,b])=>b.draws-a.draws);
    const total=rows.reduce((sum,[,a])=>({draws:sum.draws+a.draws,triangles:sum.triangles+a.triangles}),
      {draws:0,triangles:0});
    console.log(JSON.stringify({view,phase:values.phase,viewport:[width,height],
      profile:values.baseline?"previous mobile optimization":"candidate",
      sample:"offline visible main-pass estimate; no renderer, shadows, residents or weather particles; actors sampled after 21 ticks",
      total,zones:Object.fromEntries(rows)}));
  }
} finally {visitors?.dispose();villa.dispose();}
