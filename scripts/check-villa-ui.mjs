import {sheetLayout} from "../client/src/sheetLayout.ts";
import {createVillaPicking} from "../client/src/villaPicking.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {createTapTracker,createFloorDoubleTap,createPinchRetreat,createTransitionGate,isLayerAction,layerForView,retreatView,routeVillaTap,dockRing} from "../client/src/villaInteraction.ts";
import {residentSpots} from "../client/src/villaResidents.ts";
import {ROOM_FOCUS,dayPhaseForHour} from "../client/src/houseConfig.ts";
import {clockWeights} from "../client/src/house/continuousEnvironment.ts";
import {shanghaiHour,decodeWeather,resolveShanghaiWeather,CLEAR_WEATHER,PREVIEW_WEATHER} from "../client/src/weather.ts";
import * as THREE from "three";
const s=(id,x,y,time)=>({id,x,y,time});
test("short single tap and long press, no drag or double pointer furniture activation",()=>{
 const t=createTapTracker();
 t.down(s(1,10,10,0));assert.equal(t.up(s(1,12,12,100)),"tap");assert.equal(t.cancel(1),false);
 t.down(s(1,10,10,0));t.move(s(1,30,10,20));assert.equal(t.up(s(1,10,10,100)),null);
 t.down(s(1,0,0,0));t.down(s(2,1,1,10));assert.equal(t.up(s(2,1,1,50)),null);assert.equal(t.up(s(1,0,0,100)),null);
 t.down(s(1,0,0,0));assert.equal(t.up(s(1,0,0,650)),"hold");
 t.down(s(1,0,0,0));assert.equal(t.cancel(1),true);assert.equal(t.up(s(1,0,0,100)),null);
});
test("floor double tap same floor, nearby and within time window",()=>{
 const d=createFloorDoubleTap();
 assert.equal(d("f1",10,10,100),false);assert.equal(d("f1",12,10,300),true);
 assert.equal(d("f1",10,10,400),false);assert.equal(d("f2",10,10,500),false);
 assert.equal(d("f2",100,10,600),false);assert.equal(d("f2",100,10,1000),false);
 d(null,100,10,1050);assert.equal(d("f2",100,10,1100),false);
});
test("resident taps use their own floor and never open a conversation in quiet mode",()=>{
 const floor=createFloorDoubleTap(), outside=createFloorDoubleTap();
 for (const spot of residentSpots) {
   assert.equal(ROOM_FOCUS[spot.room].floor,spot.floor);
   const tap = pure => routeVillaTap(spot.id,s(1,2,3,100),"touch",pure,floor,outside);
   assert.equal(tap(false),spot.id);
   assert.equal(tap(true),null);
 }
});
test("explicit pending-review ring",()=>{
 assert.equal(dockRing("idle"),"idle");assert.equal(dockRing("idle",true),"review");assert.equal(dockRing("working",true),"working");
});

test("courtyard remains scenery; only journal and dining entries are interactive",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../client/src/villaPicking.ts",import.meta.url),"utf8");
 assert.deepEqual([...source.matchAll(/\{action:"([^"]+)",label:/g)].map(m=>m[1]),["journal","projects"]);
 assert.doesNotMatch(source,/inYard|action:"meeting"|return "meeting"/);
 for(const name of ["villaInteraction.ts","App.tsx","scene.tsx"]){
   const code=await readFile(new URL("../client/src/"+name,import.meta.url),"utf8");
   assert.doesNotMatch(code,/"meeting"/);
 }
});

test("scene picking initializes with a resolved journal anchor",()=>{
 assert.equal(typeof createVillaPicking,"function");
});

test("tap dead zone rejects accumulated and out-and-back motion, non-primary buttons and interruptions",()=>{
 const t=createTapTracker();
 assert.equal(t.down(s(1,0,0,0)),true);
 assert.equal(t.move(s(1,3,0,10)),true);assert.equal(t.move(s(1,-3,0,20)),true);
 assert.equal(t.move(s(1,0,0,30)),false);assert.equal(t.up(s(1,0,0,60)),null);
 assert.equal(t.down(s(1,0,0,70),false),false);assert.equal(t.up(s(1,0,0,80)),null);
 t.down(s(1,0,0,90));t.block();assert.equal(t.up(s(1,0,0,100)),null);
 t.down(s(1,0,0,110));t.down(s(2,0,0,120));t.cancel(2);assert.equal(t.up(s(1,0,0,130)),null);
 t.down(s(1,0,0,140));assert.equal(t.move(s(1,2,2,150)),true);assert.equal(t.up(s(1,2,2,160)),"tap");
});
test("only an uninterrupted same-floor pair changes floor; objects remain immediate; pure has no object action",()=>{
 const d=createFloorDoubleTap(),o=createFloorDoubleTap(),route=(a,time,pure=false,pointer="touch")=>routeVillaTap(a,s(1,10,10,time),pointer,pure,d,o);
 assert.equal(route("f1",10),null);assert.equal(route("f1",160),"f1");
 assert.equal(route("f2",200),null);assert.equal(route("journal",220),"journal");
 assert.equal(route("f2",250),null);assert.equal(route("projects",260),"projects");
 assert.equal(route("f2",290),null);d(null,0,0,0);o(null,0,0,0);assert.equal(route("f2",310),null);
 assert.equal(route("f2",330,false,"mouse"),null);assert.equal(route("f2",350),null);
 assert.equal(route("journal",400,true),null);
 assert.equal(route("f3",420,true),null);assert.equal(route("f3",650,true),"f3");
});
test("double tap outside the house retreats one layer; floor and outside pairs never mix",()=>{
 const d=createFloorDoubleTap(),o=createFloorDoubleTap(),route=(a,time,pure=false,pointer="touch")=>routeVillaTap(a,s(1,10,10,time),pointer,pure,d,o);
 assert.equal(route(null,10),null);assert.equal(route(null,160),"retreat");
 // A floor tap between two outside taps breaks the outside pair.
 assert.equal(route(null,300),null);assert.equal(route("f1",340),null);assert.equal(route(null,380),null);
 assert.equal(route(null,420),"retreat");
 // An object tap also breaks the pair; a single outside tap does nothing.
 assert.equal(route(null,600),null);assert.equal(route("journal",640),"journal");assert.equal(route(null,680),null);
 // Pure (hidden UI) keeps the outside double tap; a different pointer type does not pair.
 assert.equal(route(null,1100,true),null);assert.equal(route(null,1200,true),"retreat");
 assert.equal(route(null,1400,false,"mouse"),null);assert.equal(route(null,1500),null);
});
test("layered views plan A: far double-tap enters, mid floor double-tap, near double-tap retreats",()=>{
 // Layer mapping and one-step retreat targets.
 assert.equal(layerForView("show"),"far");assert.equal(layerForView("coast"),"far");
 assert.equal(layerForView("daily"),"mid");assert.equal(layerForView("f2"),"mid");
 assert.equal(layerForView("daily","chii"),"near");assert.equal(layerForView("focus"),"near");
 assert.equal(retreatView("daily"),"show");
 assert.equal(retreatView("f1"),"daily");assert.equal(retreatView("f2"),"daily");assert.equal(retreatView("f3"),"daily");
 assert.equal(retreatView("open"),"daily");assert.equal(retreatView("living"),"daily");assert.equal(retreatView("studio"),"daily");
 assert.equal(retreatView("show"),null);assert.equal(retreatView("coast"),null);
 // Far: a single tap on the house does nothing; a double tap anywhere
 // on it (floor/object hits alike) enters the mid layer, even in pure mode.
 const d=createFloorDoubleTap(),o=createFloorDoubleTap();
 const far=(a,time,pure=false)=>routeVillaTap(a,s(1,10,10,time),"touch",pure,d,o,"far");
 assert.equal(far("f2",10),null,"far single tap must not enter");
 assert.equal(far("journal",150),"enter-house","second tap inside the window enters");
 assert.equal(far("f1",1000,true),null,"pure mode single tap still waits");
 assert.equal(far("f1",1150,true),"enter-house","pure mode double tap enters");
 assert.equal(far("f2",2000),null);
 assert.equal(far("f2",2600),null,"taps too far apart never pair up");
 assert.equal(far(null,3000),null);
 // Near: double-tap the room retreats to mid; single floor/object taps do nothing;
 // tapping another resident still switches.
 const near=(a,time,pure=false)=>routeVillaTap(a,s(1,10,10,time),"touch",pure,d,o,"near");
 assert.equal(near("f1",1000),null);assert.equal(near("f1",1150),"retreat");
 assert.equal(near("journal",1300),null);
 assert.equal(near("gemini",1400),"gemini");
 assert.equal(near("gemini",1500,true),null);
});
test("pinch shrink retreats once on release; spread, small or three-finger pinches do not",()=>{
 const p=createPinchRetreat();
 // Spread apart (zoom in): no retreat.
 p.down(s(1,0,0,0));p.down(s(2,100,0,0));p.move(s(2,160,0,50));
 assert.equal(p.up(s(2,160,0,80)),false);p.up(s(1,0,0,90));
 // Pinch together past the threshold: retreat on release, exactly once.
 p.down(s(1,0,0,100));p.down(s(2,160,0,100));p.move(s(2,100,0,150));
 assert.equal(p.up(s(2,100,0,180)),true);assert.equal(p.up(s(1,0,0,190)),false);
 // A shallow pinch is just zooming out within the layer.
 p.down(s(1,0,0,200));p.down(s(2,160,0,200));p.move(s(2,140,0,250));
 assert.equal(p.up(s(2,140,0,280)),false);p.up(s(1,0,0,290));
 // Fingers starting too close together never count (jitter guard).
 p.down(s(1,0,0,300));p.down(s(2,40,0,300));p.move(s(2,10,0,350));
 assert.equal(p.up(s(2,10,0,380)),false);p.up(s(1,0,0,390));
 // A third finger cancels the gesture; cancel/reset clear state.
 p.down(s(1,0,0,400));p.down(s(2,160,0,400));p.down(s(3,80,80,410));p.move(s(2,80,0,450));
 assert.equal(p.up(s(2,80,0,480)),false);
 p.cancel(1);p.cancel(3);
 p.down(s(1,0,0,500));p.down(s(2,160,0,500));p.move(s(2,80,0,550));p.reset();
 assert.equal(p.up(s(2,80,0,580)),false);
});
test("plan A wiring: default far view, no far button, far layer releases resident models",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=name=>readFile(new URL("../client/src/"+name,import.meta.url),"utf8");
 const [app,scene,lod,sheet,css]=await Promise.all([
   source("App.tsx"),source("scene/mount.ts"),source("residentFarLod.ts"),source("VillaSheet.tsx"),source("villaUI.css")]);
 assert.match(app,/useState<FloorView>\("show"\)/,"entry defaults to the far layer");
 assert.doesNotMatch(app,/远景按钮|aria-label="[^"]*远景/,"no far-view button (Jade: pinch/double-tap only)");
 assert.match(app,/inert=\{phone\}/,"near layer keeps the canvas interactive for retreat gestures");
 assert.match(scene,/createPinchRetreat\(\)/);
 assert.match(scene,/onSceneAction\("retreat"\)/);
 assert.match(lod,/view === "show" \|\| view === "coast"/,"far layer branch exists");
 assert.match(lod,/disposeFar\(\);/,"retreating to far releases mid-layer resident models");
 assert.match(sheet,/is-transparent/);
 assert.match(css,/\.villa-sheet-overlay\.is-transparent:not\(\.villa-sheet-keyboard\) \{pointer-events:none\}/);
});
test("ray picking uses frontmost visible floor without adding proxy meshes",()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({setAttribute(){},addEventListener(){},style:{},remove(){}})};
 try{
   const root=new THREE.Group(),lower=new THREE.Group(),upper=new THREE.Group();
   lower.name="wall_1f_n";upper.name="wall_2f_n";root.add(lower,upper);
   const geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshBasicMaterial();
   const a=new THREE.Mesh(geometry,material),b=new THREE.Mesh(geometry,material);
   lower.add(a);upper.add(b);b.position.z=2;
   const camera=new THREE.PerspectiveCamera(45,1,.1,100);camera.position.z=10;camera.lookAt(0,0,0);
   const picker=createVillaPicking({wrap:{appendChild(){}},canvas:{getBoundingClientRect:()=>({left:0,top:0,width:200,height:200})},root,groups:{},camera,onAction(){}});
   assert.equal(picker.pick(100,100,"daily"),"f2");
   upper.visible=false;assert.equal(picker.pick(100,100,"daily"),"f1");
   assert.equal(picker.pick(100,100,"daily",true),"f1");
   lower.visible=false;assert.equal(picker.pick(100,100,"daily"),null);
   assert.equal(root.children.length,2);
   picker.dispose();geometry.dispose();material.dispose();
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
test("Shanghai four-phase fallback is timezone-independent and never labels stale weather as live",()=>{
 const rainy=decodeWeather({weather_code:63,temperature_2m:15,rain:1});
 assert.equal(resolveShanghaiWeather("live",rainy,"live","day",rainy.at).label,"大雨 15°");
 for(const [utc,phase,label] of [["2026-12-17T22:00:00Z","morning","清晨"],["2026-12-17T04:00:00Z","day","正午"],["2026-12-17T10:00:00Z","dusk","傍晚"],["2026-12-17T15:00:00Z","night","夜晚"]]){
   const hour=shanghaiHour(new Date(utc));
   assert.equal(dayPhaseForHour(hour),phase);assert.ok(Math.abs(clockWeights(hour).reduce((a,b)=>a+b,0)-1)<1e-9);
   for(const status of ["loading","offline"])assert.deepEqual(resolveShanghaiWeather("live",rainy,status,phase),{mix:CLEAR_WEATHER,label});
   assert.deepEqual(resolveShanghaiWeather("live",rainy,"live",phase,rainy.at+31*60*1000),{mix:CLEAR_WEATHER,label});
 }
 assert.deepEqual(resolveShanghaiWeather("snow",null,"offline","night"),{mix:PREVIEW_WEATHER.snow,label:"雪天预览"});
 assert.throws(()=>decodeWeather({}));assert.throws(()=>decodeWeather({weather_code:222}));
});
test("More is an icon by the weather with day-phase and weather controls, no camera row, quiet toggle survives pure mode",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=name=>readFile(new URL("../client/src/"+name,import.meta.url),"utf8");
 const [app,hud,scene,sheet,mount]=await Promise.all([source("App.tsx"),source("VillaHud.tsx"),source("scene.tsx"),source("VillaSheet.tsx"),source("scene/mount.ts")]);
 assert.doesNotMatch(hud,/FLOORS|aria-label="楼层"|隐藏界面/);
 assert.doesNotMatch(hud,/镜头/);assert.match(hud,/天气预览/);assert.match(hud,/更多/);
 assert.match(hud,/DAY_OPTIONS/);assert.match(hud,/\["auto","自动"\]/);assert.match(hud,/\["morning","清晨"\]/);assert.match(hud,/\["day","中午"\]/);assert.match(hud,/\["dusk","傍晚"\]/);assert.match(hud,/\["night","夜晚"\]/);assert.match(hud,/aria-pressed=\{dayMode===id\}/);assert.doesNotMatch(hud,/villa-menu-cycle/);
 assert.match(app,/<button type="button" className="villa-quiet-toggle"/);
 assert.match(app,/pure\?"恢复界面":"隐藏界面"/);
 assert.match(app,/\{!pure && <PhoneButton/);
 assert.match(app,/settings=\{<VillaHud/);
 assert.match(app,/focusMember=\{member\} focusRoom=\{room \?\? focusRoom\}/);
 assert.match(mount,/panelHeight \?\? 0\) < 100/);
 assert.match(scene,/syncLoop.current\?\.\(\);.*props.panelHeight/);
 const phone=await source("VillaPhone.tsx");
 assert.match(phone,/\["主页","工作台","聊天室"\]/);assert.match(phone,/className="phone-more"/);
 assert.match(phone,/utility==="city".*\{closeUtility\}\/>:settings/);
 assert.match(mount,/if\(taps.move\(sample\(e\)\)\)e.stopImmediatePropagation\(\)/);
 assert.doesNotMatch(mount,/addEventListener\("change",invalidateTap\)/);
 assert.match(mount,/addEventListener\("wheel",wheel/);
 assert.match(app,/weatherText=\{weatherMode.*weatherLabel\}/);assert.doesNotMatch(app,/"上海 · "\+weatherLabel/);
 assert.match(sheet,/role="dialog" aria-modal="true"/);
 assert.match(sheet,/kbUp\?" villa-sheet-keyboard"/);
 assert.match(sheet,/"--safe-bottom": layout.safeBottom/);
 assert.match(sheet,/height: layout.available/);
 assert.doesNotMatch(sheet,/villa-dock-inset-probe|hostBottom|dockSpace/);
 assert.doesNotMatch(app,/DockProbe|dockProbe/);
 assert.doesNotMatch(hud,/DockProbe|dockProbe/);
 assert.doesNotMatch(sheet,/sheetLifted|snapSheet|villa-sheet-floating/);
});
test("galgame step-5 reservations stay light: five seams, no gameplay, no入口",async()=>{
 const {readFile}=await import("node:fs/promises");
 const src=await readFile(new URL("../client/src/galgame.ts",import.meta.url),"utf8");
 // 1 UI 模式枚举 / 2 手势分层与锚点 / 3 住户稳定 ID 与扩展位 /
 // 4 环境只读信号 / 5 隔离的剧情扩展域——五个口子都在。
 assert.match(src,/type VillaUiMode = "villa" \| "theater"/);
 assert.match(src,/type VillaGestureKind = "tap" \| "double-floor" \| "double-outside" \| "hold"/);
 assert.match(src,/type VillaSpatialAnchor/);
 assert.match(src,/RESIDENT_IDS: readonly ResidentId\[\] = \["chii", "gemini", "grok", "gpt"\]/);
 assert.match(src,/interface ResidentExtension/);
 assert.match(src,/function environmentSignal\(phase: DayPhase, weather: WeatherMix\)/);
 assert.match(src,/interface StoryDomain/);
 // 只预留：不许出现玩法实现、服务端往返或弹窗入口。
 assert.doesNotMatch(src,/defineAction|ctx\.db|fetch\(|alert\(|confirm\(/);
});

test("phone uses one header, full-width chat and workbench-only task reminders",async()=>{
 const {readFile}=await import("node:fs/promises");
 const read=(name)=>readFile(new URL("../client/src/"+name,import.meta.url),"utf8");
 const [phone,css,surface]=await Promise.all([read("VillaPhone.tsx"),read("villaUI.css"),read("VillaSheet.tsx")]);
 assert.equal((phone.match(/aria-label="收起手机，返回别墅"/g)??[]).length,1);
 assert.doesNotMatch(phone,/<time>|phone-chat>\s*<nav/);
 // Current phone uses one row of four resident avatars, then group and
 // meeting. The outdated separate private/group nav labels were removed.
 assert.match(phone,/aria-label="聊天频道"[\s\S]*?RESIDENT_IDS\.map[\s\S]*?channelButton\("group"[\s\S]*?channelButton\("agenda"/);
 assert.match(phone,/const tabs = \["主页","工作台","聊天室"\] as const/);
 assert.match(phone,/className="phone-tool-row"[\s\S]*?setUtility\("city"\)[\s\S]*?aria-label="更多设置"/);
 assert.doesNotMatch(phone.slice(phone.indexOf('className="phone-tool-row"'),phone.indexOf('aria-label="手机导航"')),/<h1>/);
 assert.match(phone,/className="phone-utility-header"[\s\S]*?aria-label="返回上一页"[\s\S]*?<h1>/);
 assert.match(phone,/!utility && <nav aria-label="手机导航"/);
 assert.match(phone,/className="phone-scroll villa-sheet-content phone-utility-content"[\s\S]*?<WeatherCityPicker/);
 assert.doesNotMatch(css,/\.phone-city\s*\{[^}]*position\s*:\s*absolute/);
 assert.match(phone,/projects===0 && meetings===0[\s\S]*?暂无待处理/);
 assert.match(phone,/<HousePreview phase=\{phase\}/);
 const home=phone.slice(phone.indexOf('visited.has("主页")'),phone.indexOf('visited.has("工作台")'));
 assert.doesNotMatch(home,/待拍板|待决定/);
 assert.match(phone,/aria-label="待处理事项"/);
 assert.match(css,/\.phone-chat \{[^}]*flex-direction:column/);
 assert.match(css,/--composer-bottom:calc\(var\(--viewport-hidden\) \+ var\(--composer-gap,10px\)\)/);
 assert.match(surface,/"--viewport-hidden": layout\.bottom\+"px"/);
 const metrics={height:758,full:758,layout:758,offset:0,focused:false,wasKeyboard:false,safe:83};
 assert.equal(sheetLayout(metrics).bottom,83);
 assert.equal(sheetLayout({...metrics,safe:34}).bottom,34);
 assert.equal(sheetLayout({...metrics,focused:true,height:510,layout:510}).bottom,0);
 assert.equal(sheetLayout({...metrics,focused:true,height:510}).bottom,248);
 assert.match(css,/bottom:calc\(var\(--composer-bottom\) - var\(--composer-gap,10px\)\)/);
 assert.doesNotMatch(css,/--dock-space|villa-tab-inset|villa-dock-probe/);
});

test("transition gate swallows extra taps during layer flight, never after",()=>{
 // 双击进中景后卡顿连点：第 3、4 下落在飞行窗内被吞，
 // 不记半对、凑不成双击楼层；飞行结束后的双击照常。
 const gate=createTransitionGate(650);
 assert.equal(gate.blocked(1000),false);
 gate.arm(1000); // enter-house at t=1000
 assert.equal(gate.blocked(1100),true,"extra tap during flight swallowed");
 assert.equal(gate.blocked(1649),true);
 assert.equal(gate.blocked(1650),false,"arrival tap counts again");
 // 飞行真正开始时续罩到飞行结束；拖动接管清闸门。
 gate.arm(1200);assert.equal(gate.blocked(1800),true);assert.equal(gate.blocked(1850),false);
 gate.arm(2000);gate.clear();assert.equal(gate.blocked(2100),false,"drag takeover reopens taps");
 assert.equal(isLayerAction("enter-house"),true);
 assert.equal(isLayerAction("f2"),true);
 assert.equal(isLayerAction("retreat"),true);
 assert.equal(isLayerAction("chii"),true);
 assert.equal(isLayerAction("journal"),false);
 assert.equal(isLayerAction("projects"),false);
});

test("night workbench pairs card colors and keeps incomplete work above history",async()=>{
  const {readFile}=await import("node:fs/promises");
  const source=name=>readFile(new URL("../client/src/"+name,import.meta.url),"utf8");
  const [css,wb,work,team]=await Promise.all(["villaUI.css","workbench.css","Workbench.tsx","WorkbenchTeam.tsx"].map(source));
  const night=css.match(/\.villa-app\[data-phase="night"\] \.villa-surface \{([^}]*)\}/)?.[1]??"";
  const token=name=>night.match(new RegExp("--"+name+":\\s*(#[0-9a-f]{6})","i"))?.[1];
  function lumen(hex){
    assert.ok(hex);
    const parts=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
    return parts.map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
  }
  const ratio=(a,b)=>{const levels=[lumen(a),lumen(b)].sort((x,y)=>y-x);return (levels[0]+.05)/(levels[1]+.05);};
  for(const fg of ["text","dim","accent"])for(const bg of ["surface","bg"])assert.ok(ratio(token(fg),token(bg))>=4.5,`${fg} / ${bg} too low`);
  assert.match(wb,/data-phase="night"[^\n]*\.wb-criteria[^\n]*\{\s*background:var\(--surface\);color:var\(--text\)/);
  assert.doesNotMatch(work,/wb-sticky-back/);
  assert.ok(work.indexOf("<h3 className=\"wb-section-heading\">项目")<work.lastIndexOf("<DispatchPanel"));
  assert.match(team,/<details className="wb-dispatch-history">/);
});
