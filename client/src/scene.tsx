import { settledFaces } from "./house/settledFaces";
import { FLOOR_Y } from "./house/villaConfig";
import { residentSpots, type ResidentAssets } from "./villaResidents";
import { attachVillaResidentLod, type ResidentLodOptions } from "./residentFarLod";
import { FAR_RESIDENT_ASSETS } from "./residentFarLodAssets";
import { REVIEWED_CLOSE_ASSETS, configureReviewedClose } from "./residentCloseAssets";
import { CHII_KITCHEN_END, CHII_PILOT_PROFILE, readChiiKitchenPilot, type ChiiKitchenPilot } from "./chiiKitchenPilot";
import { captureVillaWalkGeometry } from "./house/villaWalkGeometry";
import { createVillaNavigator } from "./house/villaWalkRoute";
import chiiGlb from "./assets/models/chii.glb";
import geminiGlb from "./assets/models/gemini.glb";
import gptGlb from "./assets/models/gpt.glb";
import grokGlb from "./assets/models/grok.glb";
import { memo, useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { coastalHorizon } from "./houseConfig";
import { buildVilla } from "./house/index";
import { bindMobileCoastFrustum } from "./house/coastFrustum";
import { hasActiveWeatherFrame, panelFrameInterval, stableScenePixelRatio, shouldPaintScene, shouldRefreshVillaShadow } from "./sceneBudget";
import { bindPoolCaustics } from "./house/poolCaustics";
import { bindBayWheel } from "./house/bayWheel";
import { bindCoastalLife } from "./house/coastalLife";
import type { bindCoastalVisitorInstances } from "./house/coastalVisitorInstances";
import { bindBayFire } from "./house/bayLounge";
import { bindGardenWaterfall } from "./house/gardenWaterfall";
import { bindTerraceGlow } from "./house/terraceGlow";
import { bindIndoorLife } from "./house/indoorLife";
import { createMirrorReflection } from "./house/mirrorReflection";
import { phaseLook } from "./house/sunlitSky";
import { PHASES, singlePhase, clockWeights, weighted, blendColor, mixWeights, mixHours, awakeLighting, PREVIEW_HOURS, celestialDirections, type PhaseWeights, createContinuousSky } from "./house/continuousEnvironment";
import { createDayDream } from "./house/dayDream";
import { bindIslandWeather } from "./house/islandWeather";
import { createWeatherEffects, blendWeather } from "./house/weatherEffects";
import { shanghaiHour, CLEAR_WEATHER, type WeatherMix } from "./weather";
import { cameraAzimuthDeg } from "./house/views";
import { loadSavedCameraView, saveCameraView } from "./cameraView";
import { createTapTracker, createFloorDoubleTap, createPinchRetreat, createTransitionGate, isLayerAction, layerForView, routeVillaTap, type SceneAction } from "./villaInteraction";
import { createVillaPicking } from "./villaPicking";
import {
CAMERA_CONFIG,
PHASE_LOOK,
ROOM_FOCUS,
VIEW_CAMERA,
coastCamera,
type DayPhase,
type FloorView,
type RoomName,
} from "./houseConfig";

// 居民模型地址：四个轻量 GLB 随客户端打包为同源静态资源（assets/models），
// villaResidents 只接受同源 URL。原档留 Drive，不进 Git（见 docs/specs/repository-assets.md）。
(globalThis as typeof globalThis & { __villaResidentAssets?: ResidentAssets }).__villaResidentAssets ??= {
  chii: chiiGlb,
  gemini: geminiGlb,
  gpt: gptGlb,
  grok: grokGlb,
};
// 新版近景（主人 2026-12-19 点头启用）：手机点谁只加载谁的 reviewedClose，
// 远景贴图保留到近景画完一帧再替换，离开释放；加载失败回退上面的旧 GLB。
// MToon 已在 createResidentLoader 默认注册，configureReviewedClose 是启用
// 闸门的批准回调，不重复注册。回滚：删掉这段配置即恢复旧近景。
(globalThis as typeof globalThis & { __villaResidentLodOptions?: ResidentLodOptions }).__villaResidentLodOptions ??= {
  reviewedClose: REVIEWED_CLOSE_ASSETS,
  configureReviewedClose,
};

/**
 * 粉色别墅娃娃屋 3D 场景（阶段三）：houseLayout v2 房子壳 + 相机。
 * 分层视角方案 A（Jade 2026-12-21）：默认远景完整外壳（show，
 * 不加载住户模型），双击房子进中景剖面（daily）看小人活动，
 * 双击楼层只看该层，单击住户进近景；双击空白或双指捏合缩小
 * 逐层退回（近景→中景→远景），不设远景按钮。单指 360° 旋转，
 * 既有视角平滑推近＋墙体升降联动。
 * 相机防抖按 v60 原则：clampPan 在 controls.update 之后
 * 且 tween 期间跳过（先立 tween 再夹平移，不单帧瞬移）、
 * tween 前清 OrbitControls 的 _sphericalDelta/_panOffset
 * 惯量存量、阻尼按本帧真实 dt 折算到参考帧率。
 * 室内暖光由五盏点光源与材质共同表现，只有主光投影。
 */

type Props = {
  panelHeight?: number;
  dayPhase: DayPhase;
  autoTime?: boolean;
  weather?: WeatherMix;
  floorView: FloorView;
  /** 双击楼层或选镜头的信号：递增一次平滑飞到 floorView。 */
  floorViewSignal: number;
  /** 房间聚焦目标（P1-R3）：中文房间名；null 时 focus 回退全敞开。 */
  focusMember?: typeof residentSpots[number]["id"] | null;
  focusRoom?: RoomName | null;
  pure: boolean;
  onSceneAction: (action: SceneAction) => void;
};

const DEFAULT_TARGET = new THREE.Vector3(
  CAMERA_CONFIG.defaultTarget.x,
  CAMERA_CONFIG.defaultTarget.y,
  CAMERA_CONFIG.defaultTarget.z,
);

/**
 * 状态隔离：App 的状态更新（成员状态、抽屉开关等）只重渲染
 * 顶层，Scene3D 用 memo 挡住——props 不变就不重渲染，
 * 相机／渲染器常驻，不随状态刷新。
 */
export const Scene3D = memo(function Scene3D(props: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const flyRef = useRef<((view: FloorView, room?: RoomName | null) => void) | null>(null);
  const syncLoop = useRef<(() => void) | null>(null);
  useEffect(() => { syncLoop.current?.(); }, [props.panelHeight]);
  const firstSignal = useRef(true);

  useEffect(() => {
    if (firstSignal.current) {
      firstSignal.current = false;
      return;
    }
    flyRef.current?.(propsRef.current.floorView, propsRef.current.focusRoom ?? undefined);
  }, [props.floorViewSignal]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    // Retain logarithmic depth for architectural surfaces. The sky is a
    // depth-independent fullscreen triangle; custom weather honors log depth.
    const sky = createContinuousSky();
    // Jade 2026-12-21：电脑上也卡，桌面与手机用同一套逻辑——
    // 分层加载（远景图集小人/不加载 GLB、中景轻量、近景只加载
    // 被点的一人）与渲染预算（稳定像素上限、DPR 上限、1024
    // 阴影、停驻限帧、海岸裁剪、低成本玻璃、镜面小目标）全部
    // 走手机档，不再按指针/宽度分桌面全量。桌面只保留大屏
    // 布局与取景（CSS 与相机 aspect 不受此开关影响）。
    const mobileBudget = true;
    const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
    // Preserve cream and rose hues instead of rolling them toward gray.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = PHASE_LOOK.day.exposure;
    renderer.shadowMap.enabled = true;
    // 柔边阴影（PCFSoft）：细构件与屋檐的影边不再是生硬锯齿硬块。
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // 房子是静态壳：阴影图只渲一次，旋转不重算。
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";
    wrap.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const weatherFX=createWeatherEffects(mobileBudget);
    const weather:WeatherMix={...CLEAR_WEATHER};
    const fogWeather=new THREE.Color(),fogPearl=new THREE.Color(0xd2d7e6),fogDusk=new THREE.Color(0x8d88b0),fogNight=new THREE.Color(0x7e7ea6),hemiWeather=new THREE.Color(0xd9deed);
    scene.add(sky.mesh,weatherFX.group);
    // Start fog beyond the villa, not between the camera and furniture.
    const horizonFog = new THREE.Fog(PHASE_LOOK.day.bg, PHASE_LOOK.day.fogNear, PHASE_LOOK.day.fogFar);
    scene.fog = horizonFog;
    const camera = new THREE.PerspectiveCamera(
      CAMERA_CONFIG.fov, 0.5, CAMERA_CONFIG.near, CAMERA_CONFIG.far,
    );

    const day = phaseLook("day");
    const clearSkyBounce = new THREE.Color(0xd2eaff);
    const hemi = new THREE.HemisphereLight(day.hemiSky, day.hemiGround, day.hemiIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(day.sunColor, day.sunIntensity);
    sun.position.set(9, 15, 11);
    sun.castShadow = true;
    const shadowSize = mobileBudget ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.camera.left = -11;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.camera.near = 7;
    sun.shadow.camera.far = 31;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025; // P0-4：阴影重配（2048＋收紧视锥＋组合偏移），压 2F 露台北缘墙脚 acne
    sun.target.position.set(0, 4.5, 0);
    scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(day.fillColor, day.fillIntensity);
    fill.name = "villa_warm_back_fill";
    fill.position.set(-10, 10, -13);
    fill.target.position.set(0, 4.5, 0);
    fill.castShadow = false;
    scene.add(fill, fill.target);

    // P0-6：把渲染器最大各向异性传进 buildVilla→createMaterials；
    // P0-4：视角动画完成且隐藏集变化时补烘一次阴影图（views.ts 回调），autoUpdate=false 保留。
    let shadowRefreshQueued = false;
    const requestShadowRefresh = () => { shadowRefreshQueued = true; };
    const house = buildVilla({
      maxAniso: renderer.capabilities.getMaxAnisotropy(),
      mobile:mobileBudget,lowCostGlass:mobileBudget,
      manualViewAnimation:true,
      onShadowRefresh: requestShadowRefresh,
    });
    scene.add(house.group);
    // 一楼穿衣镜真反射：只中/近景渲染，远景不花性能（见 mirrorReflection）。
    const mirrorGlass=house.group.getObjectByName("dressing_mirror_glass");
    const mirror=mirrorGlass instanceof THREE.Mesh?createMirrorReflection(mirrorGlass,mobileBudget):null;
    // Enable only in a builder release with the reviewed same-origin GLBs staged.
    const residentAssets = (globalThis as typeof globalThis & { __villaResidentAssets?: ResidentAssets }).__villaResidentAssets ?? {};
    // In the opt-in review only, check the swept route against the actual
    // assembled room before the camera applies cutaways. No nav scan at normal startup.
    const pilotInput=readChiiKitchenPilot();
    let pilot:ChiiKitchenPilot|undefined;
    if (pilotInput) {
      const {floor,x,z}=residentSpots[0];
      const from={floor,x,z},to=CHII_KITCHEN_END;
      const nav=createVillaNavigator(captureVillaWalkGeometry(house.group,house.groups),CHII_PILOT_PROFILE);
      if (nav.clearSegment(from,to)) pilot={...pilotInput,from,to};
    }
    const residentLodOptions = (globalThis as typeof globalThis & { __villaResidentLodOptions?: ResidentLodOptions }).__villaResidentLodOptions;
    const residents = attachVillaResidentLod(scene, residentAssets, {far: FAR_RESIDENT_ASSETS, ...residentLodOptions}, pilot);
    // The same cloud meshes drift through all phases; local glints fade.
    const dayDream = createDayDream();
    scene.add(dayDream.group);
    const tickWaterfall = bindGardenWaterfall(house.group);
    const tickPool = bindPoolCaustics(house.group);
    const tickBayFire = bindBayFire(house.group);
    const tickBayWheel=bindBayWheel(house.group);
    const tickCoastalLife=bindCoastalLife(house.group);
    const coastalActors=house.group.getObjectByName("malibu_coastal_life_actors");
    const bindVisitors=coastalActors?.userData.bindVisitorInstances as
      (()=>ReturnType<typeof bindCoastalVisitorInstances>)|undefined;
    let visitors:ReturnType<typeof bindCoastalVisitorInstances>|undefined;
    const faces=settledFaces(scene);
    let settled=false;
    scene.onBeforeRender=(_renderer,_scene,renderCamera)=>{
      if(mobileBudget&&!visitors)visitors=bindVisitors?.();
      visitors?.prepare(renderCamera,mobileBudget);
      // The mirror renders first. Its visibility list must never replace
      // geometry for the main pass before faces.restore() runs.
      if(settled && renderCamera===camera)faces.prepare(renderCamera);
    };
    const setCoastalWeather=coastalActors?.userData.setCoastalWeather as ((rain:number,snow:number)=>void)|undefined;
    const indoorLife = bindIndoorLife(house.group);
    // One shared blend for the cutaway materials, including interrupted flights.
    const cutaway={value:propsRef.current.floorView==="daily"?1:0};
    house.group.userData.cutawayMix=cutaway;
    const setBounce = house.bindRoomLighting();
    const setTerraceGlow=bindTerraceGlow(house.group);
    const tickIslandWeather=bindIslandWeather(house.group);
    house.setView(propsRef.current.floorView, propsRef.current.focusRoom);
    renderer.shadowMap.needsUpdate = true;

    const looks=PHASES.map(phaseLook);
    const colors={
      hemiSky:looks.map(l=>new THREE.Color(l.hemiSky)),
      hemiGround:looks.map(l=>new THREE.Color(l.hemiGround)),
      sun:looks.map(l=>new THREE.Color(l.sunColor)),
      fill:looks.map(l=>new THREE.Color(l.fillColor)),
    };
    const modeKey=()=>propsRef.current.autoTime?"auto":propsRef.current.dayPhase;
    const desired=()=>{
      const {autoTime,dayPhase}=propsRef.current,now=new Date();
      const hour=autoTime?shanghaiHour(now):PREVIEW_HOURS[dayPhase];
      return {weights:autoTime?clockWeights(hour):singlePhase(dayPhase),hour,awake:autoTime?awakeLighting(hour):1};
    };
    let {weights:currentWeights,hour:currentHour,awake:currentAwake}=desired(),previousMode=modeKey();
    let transition:{from:PhaseWeights,hour:number,awake:number,start:number}|null=null;
    const coastLand=house.group.getObjectByName("malibu_coastal_static_batch");
    let trimCoast:ReturnType<typeof bindMobileCoastFrustum>;
    let coastFrustumBound=false;
    const sea=house.group.getObjectByName("malibu_sea_and_pool_batch");
    const setSeaBodies=sea?.userData.setSkyBodies as ((sun:THREE.Vector3,moon:THREE.Vector3)=>void)|undefined;
    const tickSeaBodies=sea?.userData.tickSkyBodies as ((t:number)=>void)|undefined;
    const seaWeather=sea?.userData.setWeather as ((cloud:number,rain:number)=>void)|undefined;
    let horizonView=propsRef.current.floorView;
    let lastEnvironment=-Infinity,lastShadow=-Infinity,shadowDeferred=false;
    const shadowPosition=new THREE.Vector3();
    const applyHorizon=(view:FloorView)=>{
      horizonView=view;
      const wide=view==="coast";
      const fogs=PHASES.map((phase,i)=>coastalHorizon(phase,looks[i]!.fogNear,looks[i]!.fogFar,wide,looks[i]!.bg));
      blendColor(horizonFog.color,currentWeights,fogs.map(f=>new THREE.Color(f.color)));
      horizonFog.near=weighted(currentWeights,fogs.map(f=>f.near));
      horizonFog.far=weighted(currentWeights,fogs.map(f=>f.far));
      fogWeather.copy(fogPearl).lerp(fogDusk,currentWeights[2]*.7).lerp(fogNight,currentWeights[3]);
      horizonFog.color.lerp(fogWeather,weather.cloud*.22+weather.mist*.24);
      horizonFog.near*=1-weather.mist*.42;
      horizonFog.far*=1-weather.mist*.48;
      const widePose=coastCamera(camera.aspect);
      const angle=wide?0:THREE.MathUtils.degToRad((widePose.azimuthDeg-VIEW_CAMERA[view].azimuthDeg+540)%360-180);
      sky.set(currentWeights,angle);
      const far=wide?142:CAMERA_CONFIG.far;
      if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix();}
    };
    const applyEnvironment=(w:PhaseWeights,hour:number,now:number,force=false,moving=false,awake=currentAwake)=>{
      currentWeights=w;currentHour=hour;currentAwake=awake;
      const bodies=celestialDirections(hour);
      const lightBodies=celestialDirections(hour,32);
      sky.setBodies(bodies.sun,bodies.moon);
      setSeaBodies?.(bodies.sun,bodies.moon);
      const num=(key:"exposure"|"hemiIntensity"|"sunIntensity"|"shadowIntensity"|"fillIntensity")=>weighted(w,looks.map(l=>l[key]));
      renderer.toneMappingExposure=num("exposure");
      applyHorizon(horizonView);
      blendColor(hemi.color,w,colors.hemiSky);
      blendColor(hemi.groundColor,w,colors.hemiGround);
      hemi.intensity=num("hemiIntensity");
      blendColor(sun.color,w,colors.sun);
      const daylight=THREE.MathUtils.smoothstep(lightBodies.sun.y,-.035,.12);
      hemi.color.lerp(hemiWeather,weather.cloud*.18*(1-w[3]));
      // Cool skylight and warmer directional contrast only in clear daytime.
      const clearDay=w[1]*daylight*(1-Math.max(weather.cloud,weather.mist,weather.rain,weather.snow));
      hemi.color.lerp(clearSkyBounce,.72*clearDay);
      const resting=w[3]*(1-awake);
      // Overcast daylight redistributes direct light into a soft sky fill.
      // Keep the pink roof and lawn readable without brightening night.
      const overcastDay=weather.cloud*daylight*(1-w[3]);
      hemi.intensity*=(1-weather.cloud*.12+overcastDay*.24)*(1+resting*.52);
      // A soft, cool-neutral sky bounce preserves the terrain and roof colours
      // while all local artificial lighting remains off.
      hemi.color.lerp(new THREE.Color(0xc2c8e4),resting*.36);
      hemi.groundColor.lerp(new THREE.Color(0xb8a5b5),resting*.30);
      // Moonlight carries the night direction (Jade 2026-12-21 scheme):
      // ambient/fill were pulled back in PHASE_LOOK.night, so the single
      // directional moon (0.60→0.85 at full night) splits roof slopes
      // and facades into a lit side and a shade side instead of the old
      // flat blue-grey wash over the daytime scene.
      sun.intensity=THREE.MathUtils.lerp(.30+.55*w[3],num("sunIntensity"),daylight)*(1-weather.cloud*.70)*(1+.34*clearDay);
      // Reuse the single directional shadow map for a faint moon shadow
      // that grounds the house on the lawn. Overcast attenuates it;
      // local lamp pools are independent.
      const moonShadow=.15*w[3]*(1-daylight)*(1-weather.cloud*.65)*awake;
      sun.shadow.intensity=num("shadowIntensity")*daylight*(1-weather.cloud*.68)+moonShadow+.10*clearDay;
      const casts=(daylight>.02&&w[3]<.999)||moonShadow>.008;
      const changed=casts!==sun.castShadow;
      sun.castShadow=casts;
      // Single existing shadow map; update at most every 30 seconds for the
      // clock, plus an explicit mode switch/settle. Never rebake per frame.
      const refreshLight=force||changed||shadowDeferred||now-lastShadow>=30000;
      if(refreshLight&&moving)shadowDeferred=true;
      else if(refreshLight){
        const deferred=shadowDeferred;shadowDeferred=false;
        // Preserve shadow-camera distance while moving its one existing light.
        const dir=daylight>.02?lightBodies.sun:lightBodies.moon;
        sun.position.copy(sun.target.position).addScaledVector(dir,18);
        if(changed||deferred||!shadowPosition.equals(sun.position)||force){
          if(casts||changed)renderer.shadowMap.needsUpdate=true;
          shadowPosition.copy(sun.position);
        }
        lastShadow=now;
      }
      blendColor(fill.color,w,colors.fill);
      fill.intensity=num("fillIntensity")*(1+resting*.20-.24*clearDay);
      house.setPhaseMix(w,awake);
      residents.setNight(w[3],awake);
      setBounce(w,awake);
      setTerraceGlow(w[3]*awake);
      indoorLife.setAwake(awake);
      sky.setWeather(weather.cloud,weather.mist,weather.rain,weather.snow);
      seaWeather?.(weather.cloud,weather.rain);
      dayDream.setMix(w,weather.cloud,weather.wind);
    };
    applyEnvironment(currentWeights,currentHour,performance.now(),true);
    const updateEnvironment=(now:number,reduced:boolean,weatherChanged:boolean,moving:boolean)=>{
      const key=modeKey();
      if(key!==previousMode){transition={from:currentWeights,hour:currentHour,awake:currentAwake,start:now};previousMode=key;}
      const t=transition?Math.min(1,(now-transition.start)/2400):1;
      const settle=!!transition&&(t===1||reduced);
      if(settle)transition=null;
      // While weather blends in, lighting must follow every painted frame:
      // a 100ms gate made sun/fog/exposure step at ~10Hz, which read as
      // the house flickering for the first seconds after opening in rain.
      if(!transition&&!settle&&!weatherChanged&&!(shadowDeferred&&!moving)&&now-lastEnvironment<1000)return;
      const {weights:target,hour:targetHour,awake:targetAwake}=desired();
      const eased=t*t*(3-2*t);
      const w=transition?mixWeights(transition.from,target,eased):target;
      const hour=transition?mixHours(transition.hour,targetHour,eased):targetHour;
      const awake=transition?THREE.MathUtils.lerp(transition.awake,targetAwake,eased):targetAwake;
      const changed=w.some((v,i)=>Math.abs(v-currentWeights[i]!)>1e-7)||Math.abs(hour-currentHour)>1e-7||Math.abs(awake-currentAwake)>1e-7;
      if(changed||settle||weatherChanged||shadowDeferred&&!moving)applyEnvironment(w,hour,now,settle,moving,awake);
      lastEnvironment=now;
    };

    /* ---------- 相机取景 ---------- */
    const fitDistance = (aspect: number) => {
      const fov = THREE.MathUtils.degToRad(CAMERA_CONFIG.fov);
      const tanHalf = Math.tan(fov / 2);
      const fitH = (CAMERA_CONFIG.fit.houseH / 2 + CAMERA_CONFIG.fit.margin) / tanHalf;
      const fitW = ((CAMERA_CONFIG.fit.houseW / 2 + CAMERA_CONFIG.fit.margin)
        / (tanHalf * Math.max(aspect, 0.3))) * CAMERA_CONFIG.fit.widthCrop;
      return Math.max(fitH, fitW);
    };
    const viewPose = (aspect: number, view: FloorView, room?: RoomName | null) => {
      // P1-R3：focus 有房间目标时用房间的相机位（目标／方位角／仰角），
      // 无房间目标时用 VIEW_CAMERA.focus（全敞开取景）。
      const roomPose = view === "focus" && room ? ROOM_FOCUS[room] : null;
      const wide = view === "coast" ? coastCamera(aspect) : null;
      const pose = wide ?? roomPose ?? VIEW_CAMERA[view];
      // Approach each resident from the open side of the furniture. Keep
      // their face above the transcript, including on portrait screens.
      const spot = roomPose && residentSpots.find(s => s.id === propsRef.current.focusMember);
      const azimuth = THREE.MathUtils.degToRad(spot ? spot.azimuth : pose.azimuthDeg);
      const elevation = THREE.MathUtils.degToRad(spot ? 21 : pose.elevationDeg);
      const target = spot
        ? new THREE.Vector3(spot.x, FLOOR_Y[`f${spot.floor}`] + .15, spot.z)
        : new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z);
      if(aspect<.75&&!wide&&!roomPose&&view==="show")target.y+=.25;
      const fit = fitDistance(aspect);
      // The full exterior portrait includes the gate and the start of the lane.
      const dist = spot ? Math.max(3.2, 1.05 / aspect) : wide ? wide.distance : view === "show" ? fit * (aspect<.75?1.10:1.065)
        // Half-extents include perspective at the open corner. Match the
        // daily lens, not the wider exterior lens used by fitDistance.
        : view === "daily" ? Math.max(6.15,4.22/Math.max(.30,aspect))
          / Math.tan(THREE.MathUtils.degToRad(VIEW_CAMERA.daily.fov/2))
        : Math.max(
            CAMERA_CONFIG.floorFocus.minDistance,
            fit * CAMERA_CONFIG.floorFocus.distanceScale,
          );
      const horiz = dist * Math.cos(elevation);
      const pos = new THREE.Vector3(
        target.x + horiz * Math.sin(azimuth),
        target.y + dist * Math.sin(elevation),
        // P0-4：北=0°、-z 为北，pos.z 用减号（原 +cos 把 0° 算成正南）。
        target.z - horiz * Math.cos(azimuth),
      );
      return { pos, target, fov: wide?.fov ?? (roomPose ? 45 : VIEW_CAMERA[view].fov) };
    };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = CAMERA_CONFIG.controls.dampingFactor;
    controls.rotateSpeed = CAMERA_CONFIG.controls.rotateSpeed;
    controls.panSpeed = CAMERA_CONFIG.controls.panSpeed;
    controls.zoomSpeed = CAMERA_CONFIG.controls.zoomSpeed;
    controls.screenSpacePanning = true;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    // 360° 水平旋转不限方位角；俯仰限制不钻房子底下。
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = THREE.MathUtils.degToRad(CAMERA_CONFIG.polarMinDeg);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(CAMERA_CONFIG.polarMaxDeg);
    controls.target.copy(DEFAULT_TARGET);

    /** 视角持久化：用户拖完／飞完／切后台时存一下，
     *  万一整页重载，重开后回到刚才的角度，不丢视角。 */
    const saveView = () => {
      if (propsRef.current.focusMember) return;
      saveCameraView({
        floorView: propsRef.current.floorView,
        focusRoom: propsRef.current.focusRoom ?? null,
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
        fov: camera.fov,
      });
    };
    controls.addEventListener("end", saveView);
    const saveOnHide = () => {
      if (document.visibilityState === "hidden") saveView();
    };
    document.addEventListener("visibilitychange", saveOnHide);
    window.addEventListener("beforeunload", saveView);

    /** 缩放边界按当前全屋 fit 距离算；当前距离在边界外
     *  时边界先贴着当前距离，不硬夹。 */
    const settleZoomBounds = () => {
      const dist = camera.position.distanceTo(controls.target);
      controls.minDistance = Math.min(CAMERA_CONFIG.zoom.minDistance, dist);
      controls.maxDistance = Math.max(
        fitDistance(camera.aspect || 0.5)
          * CAMERA_CONFIG.zoom.maxDefaultScale,
        dist,
      );
    };

    /** 平移边界：目标只能在默认目标半径内、高度另夹；
     *  超界时目标与相机同量回移，保持相对位置。 */
    const panDelta = new THREE.Vector3();
    const clampPan = () => {
      if (propsRef.current.focusMember) return;
      const pan = CAMERA_CONFIG.pan;
      const t = controls.target;
      let nx = t.x;
      let nz = t.z;
      const center = propsRef.current.floorView === "coast" ? coastCamera(camera.aspect).target : DEFAULT_TARGET;
      const dx = nx - center.x;
      const dz = nz - center.z;
      const len = Math.hypot(dx, dz);
      if (len > pan.radius) {
        const s = pan.radius / len;
        nx = center.x + dx * s;
        nz = center.z + dz * s;
      }
      const ny = THREE.MathUtils.clamp(t.y, pan.minY, pan.maxY);
      panDelta.set(nx - t.x, ny - t.y, nz - t.z);
      if (panDelta.lengthSq() > 0) {
        controls.target.add(panDelta);
        camera.position.add(panDelta);
      }
    };

    let tween: {
      t0: number;
      fromSph: THREE.Spherical; toSph: THREE.Spherical;
      fromTg: THREE.Vector3; toTg: THREE.Vector3;
      fromFov: number; toFov: number;
    } | null = null;
    let pointerMoving = false;
    const canvas=renderer.domElement;
    const picker=createVillaPicking({wrap,canvas,root:house.group,groups:house.groups,camera,pickResident:residents.pick,onAction:action=>propsRef.current.onSceneAction(action)});
    const taps=createTapTracker(),doubleFloor=createFloorDoubleTap(),doubleOutside=createFloorDoubleTap(),pinch=createPinchRetreat();
    // 转场闸门：进层/退层/只看该层/进近景的飞行期间吞点击，
    // 卡顿时连点补刀的第 3、4 下不许穿透成下一层的双击
    // （2026-12-21 Jade：双击进中景有时变成双击楼层）。
    const gate=createTransitionGate(CAMERA_CONFIG.tweenMs);
    const sample=(e:PointerEvent)=>({id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp});
    const outsideTouches=new Set<number>();
    let lastPure=propsRef.current.pure;
    // 点击作废只来自手势本身：指针位移超阈值（tap tracker）、第二指/
    // 画布外按下、滚轮、双指页面手势、纯模式切换、尺寸变化。镜头位姿
    // 变化不再作废点击——飞行与阻尼余滑是镜头自己的运动，不是用户在
    // 拖，任意状态下双击楼层都要能跳（2026-12-18 主人要求）。
    const invalidateTap=()=>{taps.block();doubleFloor(null,0,0,0);doubleOutside(null,0,0,0);};
    // Keep the small stationary-tap dead zone out of OrbitControls. Once a
    // gesture leaves it, do not swallow any movement, including multi-touch.
    const down=(e:PointerEvent)=>{
      if(lastPure!==propsRef.current.pure){invalidateTap();lastPure=propsRef.current.pure;}
      // A spare tap after a fast double tap must not stop the flight.
      // Only a drag, pinch or wheel takes control of the camera.
      if(!taps.down(sample(e),!outsideTouches.size&&(e.pointerType==="touch"||e.button===0)&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey,
        e.pointerType==="touch"&&layerForView(propsRef.current.floorView,propsRef.current.focusMember)==="far"))invalidateTap();
      if(e.pointerType==="touch")pinch.down(sample(e));
      picker.hide();
    };
    const move=(e:PointerEvent)=>{
      // Coalesced samples detect an out-and-back drag even between frames.
      if(!e.buttons&&e.pointerType!=="touch")return;
      if(e.pointerType==="touch")pinch.move(sample(e));
      for(const point of e.getCoalescedEvents?.()??[])if(!taps.move(sample(point)))invalidateTap();
      if(taps.move(sample(e)))e.stopImmediatePropagation();
      else {tween=null;gate.clear();invalidateTap();}
    };
    const up=(e:PointerEvent)=>{
      const s=sample(e);
      if(lastPure!==propsRef.current.pure){invalidateTap();lastPure=propsRef.current.pure;}
      // 双指捏合缩小松开结算：退一层（远景已是最外层，照常缩放）。
      if(e.pointerType==="touch"&&pinch.up(s)&&!gate.blocked(s.time)
        &&layerForView(propsRef.current.floorView,propsRef.current.focusMember)!=="far"){
        invalidateTap();gate.arm(s.time);
        propsRef.current.onSceneAction("retreat");
      }
      const kind=taps.up(s);
      if(kind!=="tap"){
        invalidateTap();
        if(kind==="hold"&&propsRef.current.pure)propsRef.current.onSceneAction("restore");
        return;
      }
      // 飞行途中的点击整下吞掉、不记半对（闸门按事件时间
      // 判定，卡顿时排队的连点也吞）；拖动接管已在 move
      // 里清闸门，主动接管后立刻能再点。
      if(gate.blocked(s.time)){doubleFloor(null,0,0,0);doubleOutside(null,0,0,0);return;}
      const action=picker.pick(s.x,s.y,propsRef.current.floorView,propsRef.current.pure);
      const routed=routeVillaTap(action,s,e.pointerType,propsRef.current.pure,doubleFloor,doubleOutside,
        layerForView(propsRef.current.floorView,propsRef.current.focusMember));
      if(routed){
        if(isLayerAction(routed)){gate.arm(s.time);doubleFloor(null,0,0,0);doubleOutside(null,0,0,0);}
        propsRef.current.onSceneAction(routed);
      }
    };
    const cancel=(e:PointerEvent)=>{pinch.cancel(e.pointerId);if(taps.cancel(e.pointerId))invalidateTap();};
    const outsideDown=(e:PointerEvent)=>{if(e.target!==canvas){if(e.pointerType==="touch")outsideTouches.add(e.pointerId);invalidateTap();}};
    const outsideUp=(e:PointerEvent)=>{outsideTouches.delete(e.pointerId);if(e.target!==canvas)cancel(e);};
    const wheel=()=>{invalidateTap();gate.clear();tween=null;};
    const noMenu=(e:MouseEvent)=>e.preventDefault();
    canvas.addEventListener("pointerdown",down,true);canvas.addEventListener("pointermove",move,true);canvas.addEventListener("pointerup",up,true);canvas.addEventListener("pointercancel",cancel,true);canvas.addEventListener("lostpointercapture",cancel,true);canvas.addEventListener("contextmenu",noMenu);
    canvas.addEventListener("wheel",wheel,{capture:true,passive:true});
    document.addEventListener("pointerdown",outsideDown,true);
    document.addEventListener("pointerup",outsideUp,true);
    // 不再监听 controls 的 change 作废点击：change 在飞行与阻尼余滑时
    // 也连发，那正是「任意状态」里最常见的双击场景（见 invalidateTap 注）。
    // 手势卡住的根源：OrbitControls 只给第一根手指设指针捕获，
    // pointercancel 也只听画布自己。第二根手指在 HUD 上被系统取消
    // （边缘手势/来电/iOS 页面手势）时它收不到，旧手指永远留在
    // _pointers 里，之后单指被当成双指、缩放旋转全乱。全页面兜底：
    // 任何地方的 pointercancel 都转交它清理；失焦/切后台直接清零。
    const controlsInternals = controls as unknown as {
      _pointers: number[];
      _onPointerUp: (e: PointerEvent) => void;
    };
    const rescuePointer = (e: PointerEvent) => {
      outsideTouches.delete(e.pointerId);cancel(e);
      if (controlsInternals._pointers.includes(e.pointerId)) controlsInternals._onPointerUp(e);
    };
    const resetPointers = () => {
      for (const id of [...controlsInternals._pointers]) {
        try { controlsInternals._onPointerUp({ pointerId: id } as PointerEvent); }
        catch { controlsInternals._pointers.length = 0; }
      }
      pointerMoving = false;
      outsideTouches.clear();taps.reset();pinch.reset();invalidateTap();
    };
    document.addEventListener("pointercancel", rescuePointer);
    window.addEventListener("blur", resetPointers);
    // iOS 双指页面缩放手势会抢走指针，拦在画布上。
    const noGesture = (e: Event) => {invalidateTap();e.preventDefault();};
    canvas.addEventListener("gesturestart", noGesture, { passive: false });
    canvas.addEventListener("gesturechange", noGesture, { passive: false });
    let hintsHidden=true;
    let lastAz = -1;

    /** 唯一一条相机飞行管线：双击楼层、镜头切换都走这里。
     *  球坐标绕目标走弧线，不穿房子。 */
    const flyToView = (view: FloorView, room?: RoomName | null) => {
      invalidateTap();
      // 飞行从这一刻起算闸门（点按触发时已先罩一层，这里
      // 续到飞行真正结束；设置里选镜头/点头像同样罩）。
      gate.arm(performance.now());
      // 先清拖动残留的阻尼惯量：飞行途中每帧仍调
      // controls.update()，残留惯量会叠到 tween 上、
      // 飞完还接着滑，看起来像镜头自己跳。
      const momentum = controls as unknown as {
        _sphericalDelta: { set: (x: number, y: number, z: number) => void };
        _panOffset: { set: (x: number, y: number, z: number) => void };
      };
      momentum._sphericalDelta.set(0, 0, 0);
      momentum._panOffset.set(0, 0, 0);
      const dest = viewPose(camera.aspect || 0.5, view, room);
      applyHorizon(view);
      house.setView(view, room);
      lastAz = -1;
      const fromDist = camera.position.distanceTo(controls.target);
      const toDist = dest.pos.distanceTo(dest.target);
      controls.minDistance = Math.min(
        CAMERA_CONFIG.zoom.minDistance, fromDist, toDist,
      );
      controls.maxDistance = Math.max(
        fitDistance(camera.aspect || 0.5)
          * CAMERA_CONFIG.zoom.maxDefaultScale,
        fromDist, toDist,
      );
      tween = {
        t0: performance.now(),
        fromSph: new THREE.Spherical().setFromVector3(
          camera.position.clone().sub(controls.target),
        ),
        toSph: new THREE.Spherical().setFromVector3(
          dest.pos.clone().sub(dest.target),
        ),
        fromTg: controls.target.clone(),
        toTg: dest.target,
        fromFov: camera.fov,
        toFov: dest.fov,
      };
    };
    flyRef.current = flyToView;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cameraPlaced = false;
    let prevAspect = 0;
    let lastW = 0;
    let lastH = 0;
    let activeRatio = 0,bufferW=0,bufferH=0;
    const syncDrawingBuffer = () => {
      if (!lastW || !lastH) return false;
      const ratio = stableScenePixelRatio(lastW,lastH,window.devicePixelRatio,mobileBudget);
      if(ratio===activeRatio&&bufferW===lastW&&bufferH===lastH)return false;
      // Only resize for actual viewport/DPR changes, immediately before paint.
      renderer.setDrawingBufferSize(lastW,lastH,ratio);
      activeRatio=ratio;bufferW=lastW;bufferH=lastH;
      return true;
    };
    const resize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      // 尺寸没变不重设画布：setSize 会清画布，ResizeObserver
      // 误触发（dvh 抖动等）时平白闪一帧。
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      invalidateTap();
      picker.hide();hintsHidden=true;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      // Do not clear the WebGL buffer from ResizeObserver. The next visible
      // animation frame applies the new size and renders atomically.
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!cameraPlaced) {
        cameraPlaced = true;
        const saved = loadSavedCameraView();
        if (saved && saved.floorView === "show") {
          // 方案 A：进来默认远景，只恢复远景时转好的角度；
          // 上次停在中/近景也回远景完整房子，双击房子再进屋。
          camera.position.set(saved.position[0], saved.position[1], saved.position[2]);
          controls.target.set(saved.target[0], saved.target[1], saved.target[2]);
          camera.fov = saved.fov;
          camera.updateProjectionMatrix();
          settleZoomBounds();
          controls.update();
        } else {
          const pose = viewPose(
            camera.aspect,
            propsRef.current.floorView,
            propsRef.current.focusRoom ?? undefined,
          );
          camera.position.copy(pose.pos);
          controls.target.copy(pose.target);
          camera.fov = pose.fov;
          camera.updateProjectionMatrix();
          settleZoomBounds();
          controls.update();
        }
      } else if (prevAspect > 0 && (prevAspect < 1) !== (camera.aspect < 1)) {
        // 宽高比翻转：重新取景，整栋完整入镜；M-R5：带上当前聚焦房间，别丢房间
        flyToView(propsRef.current.floorView, propsRef.current.focusRoom ?? undefined);
      } else {
        settleZoomBounds();
      }
      prevAspect = camera.aspect;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    let raf = 0;
    let lastT = performance.now();
    let lastPaint = lastT;
    let resumePaint = false;
    let effectsTime = 0;
    let inViewport = true;
    let coastUntil = 0;
    let keyboardOpen = false;
    const canRun = () => inViewport && !document.hidden && !keyboardOpen && (propsRef.current.panelHeight ?? 0) < 100;
    const onOrbitStart = () => { pointerMoving = true; };
    const onOrbitEnd = () => { pointerMoving = false; coastUntil = performance.now() + 340; };
    controls.addEventListener("start", onOrbitStart);
    controls.addEventListener("end", onOrbitEnd);
    let preview: ReturnType<typeof import("./villaPreview").mountPreview> | undefined;
    let previewClosed = false;
    if (process.env.NODE_ENV === "development" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
        new URLSearchParams(location.search).get("villaPreview") === "1") {
      void import("./villaPreview").then(({mountPreview}) => {
        if (!previewClosed) preview = mountPreview(renderer, camera, sun, hemi, sky.skyGain);
      }).catch(error => console.warn("Villa preview unavailable", error));
    }
    const drawMain = () => renderer.render(scene, camera);
    // P1-13：相机方位角联动（az 变化 >1.5° 才推一次，避免每帧重启动画）。
    const tick = (now:number) => {
      raf = 0;
      if (!canRun()) return;
      if (!resumePaint && now - lastPaint < panelFrameInterval(propsRef.current.panelHeight)) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if(lastPure!==propsRef.current.pure){invalidateTap();lastPure=propsRef.current.pure;}
      const qualityChanged=syncDrawingBuffer();
      const reduceMotion=motionPreference.matches;
      const targetWeather=propsRef.current.weather??CLEAR_WEATHER;
      const dayModeChanged=modeKey()!==previousMode;
      const dynamic=transition!==null||hasActiveWeatherFrame(weather,targetWeather,reduceMotion)||
        (!reduceMotion&&residents.isPilotActive(propsRef.current.floorView,propsRef.current.focusMember));
      const due = shouldPaintScene(now, lastPaint, mobileBudget, false, resumePaint || qualityChanged || renderer.shadowMap.needsUpdate || dayModeChanged, dynamic);
      // 拾取 BVH 分帧预热：停稳的空帧里每帧建一小片（先大
      // 后小），双击前大概率已建好，点击不再逐面扫全屋。
      if(settled&&!tween&&!pointerMoving)picker.warmPicking(5);
      // Once settled, skip controls, wall traversal and picking between paints.
      // Gestures, fly-to, resize and lighting changes bypass the idle gate.
      if (settled && !due && !pointerMoving && !tween && now >= coastUntil && !shadowRefreshQueued) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const rawDt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      const cameraAnimating = tween !== null;
      const cutTarget=propsRef.current.floorView==="daily"?1:0;
      const cutStep=reduceMotion?1:rawDt*3;
      cutaway.value+=THREE.MathUtils.clamp(cutTarget-cutaway.value,-cutStep,cutStep);

      // 先立/推进 tween，再 update + clampPan：tween
      // 期间跳过 clampPan，避免先按旧边界把目标连相机
      // 一起猛拉一截（v60 防抖顺序）。
      if (tween) {
        const k = Math.min(1, (now - tween.t0) / CAMERA_CONFIG.tweenMs);
        const ease = 1 - Math.pow(1 - k, 3);
        let dTheta = tween.toSph.theta - tween.fromSph.theta;
        dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
        const sph = new THREE.Spherical(
          tween.fromSph.radius + (tween.toSph.radius - tween.fromSph.radius) * ease,
          tween.fromSph.phi + (tween.toSph.phi - tween.fromSph.phi) * ease,
          tween.fromSph.theta + dTheta * ease,
        );
        controls.target.lerpVectors(tween.fromTg, tween.toTg, ease);
        camera.position.setFromSpherical(sph).add(controls.target);
        camera.fov = tween.fromFov + (tween.toFov - tween.fromFov) * ease;
        camera.updateProjectionMatrix();
        if (k >= 1) {
          tween = null;
          settleZoomBounds();
          saveView();
        }
      }
      // 阻尼按本帧真实 dt 折算到参考帧率：每秒衰减恒定，
      // 低帧率时惯量不拖成一步一步顿着走。
      controls.dampingFactor = 1 - Math.pow(
        1 - CAMERA_CONFIG.controls.dampingFactor,
        rawDt * CAMERA_CONFIG.controls.dampingReferenceFps,
      );
      const orbitMoving=controls.update();
      // OrbitControls emits a change only after movement crosses its epsilon.
      // Near rest changes can be sparse; use a quiet window rather than
      // bouncing the drawing buffer between sharp and interactive sizes.
      if (orbitMoving) coastUntil=Math.max(coastUntil,now+180);
      if (!tween && orbitMoving) {
        clampPan();
        settleZoomBounds();
      }
      const az = cameraAzimuthDeg(
        camera.position.x, camera.position.z,
        controls.target.x, controls.target.z,
      );
      if (lastAz < 0 || Math.abs(((az - lastAz + 540) % 360) - 180) > 1.5) {
        lastAz = az;
        house.setAzimuth(az);
      }
      const cuttingWalls=house.advanceView(now);
      const moving = cutaway.value!==cutTarget || cameraAnimating || pointerMoving || orbitMoving || now < coastUntil || cuttingWalls;
      if (shouldRefreshVillaShadow(shadowRefreshQueued, mobileBudget, moving)) {
        renderer.shadowMap.needsUpdate = true;
        shadowRefreshQueued = false;
      }
      if(moving||propsRef.current.pure){if(!hintsHidden){picker.hide();hintsHidden=true;}}
      else if(hintsHidden){picker.update(propsRef.current.floorView,false);hintsHidden=false;}
      // One stable backing store throughout orbit and rest. Only a real
      // viewport change can allocate a new buffer, and paint follows below.
      if(!moving){
        const distance=camera.position.distanceTo(controls.target);
        if(distance<12)house.setNearDetail(true);
        else if(distance>14)house.setNearDetail(false);
      }
      if (moving || due || renderer.shadowMap.needsUpdate) {
        const dt = Math.min(0.1, Math.max(0, (now - lastPaint) / 1000));
        if (!reduceMotion) effectsTime += dt;
        const weatherChanged=blendWeather(weather,targetWeather,dt,reduceMotion);
        updateEnvironment(now,reduceMotion,weatherChanged,moving);
        // Stop swimming as soon as precipitation is requested; resume only
        // once the visible weather has faded. This runs even in reduced
        // motion, and after the phase update so nothing re-shows swimmers
        // in the same frame that renders.
        setCoastalWeather?.(Math.max(weather.rain,targetWeather.rain),Math.max(weather.snow,targetWeather.snow));
        weatherFX.tick(effectsTime,weather,currentWeights[3],renderer.getPixelRatio(),moving);
        sky.setAfterRain(tickIslandWeather(dt,effectsTime,weather,currentWeights[3],reduceMotion));
        sky.tick(effectsTime);
        tickSeaBodies?.(effectsTime);
        // Local effects tick only when the canvas can paint; reduced motion freezes them.
        tickWaterfall(dt, reduceMotion, camera,currentWeights[3],currentAwake);
        tickPool(dt, reduceMotion, camera);
        const coastResting=currentAwake<=.005;
        if(!coastResting)tickBayFire(effectsTime, reduceMotion);
        tickBayWheel(dt, reduceMotion||coastResting, camera);
        if(!coastResting)tickCoastalLife(dt, reduceMotion, mobileBudget?camera:undefined);
        dayDream.tick(dt, effectsTime, reduceMotion);
        indoorLife.update(effectsTime, reduceMotion, mobileBudget&&moving);
        residents.update(camera, mobileBudget, propsRef.current.floorView, moving, propsRef.current.focusMember, dt, reduceMotion);
        if (pilot) {
          const phase=residents.pilotPhase() ?? "loading";
          if (wrap.dataset.chiiKitchenPilot!==phase) wrap.dataset.chiiKitchenPilot=phase;
        }
        if(mobileBudget&&!coastFrustumBound&&coastLand instanceof THREE.Mesh){
          coastFrustumBound=true;
          trimCoast=bindMobileCoastFrustum(coastLand);
        }
        trimCoast?.(camera,mobileBudget,!moving);
        settled=mobileBudget&&!moving;
        // 镜面反射整屋再渲一遍：进中景飞行+墙下沉期间先停，
        // 到位停稳再恢复，免得过渡动画被反射帧拖卡。
        mirror?.update(renderer,scene,camera,now,
          layerForView(propsRef.current.floorView,propsRef.current.focusMember)!=="far"
          &&!cameraAnimating&&!cuttingWalls
          &&(propsRef.current.panelHeight??0)<100);
        try { if (preview) preview.paint(drawMain); else drawMain(); } finally { if(settled)faces.restore(); }
        lastPaint = now;
        resumePaint = false;
      }
      raf = requestAnimationFrame(tick);
    };
    const syncFrameLoop = () => {
      if (!canRun()) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        resetPointers();picker.hide();hintsHidden=true;
      } else if (!raf) {
        // No accumulated animation or control jump after the page was hidden.
        lastT = lastPaint = performance.now();
        resumePaint = true;
        raf = requestAnimationFrame(tick);
      }
    };
    const visibilityObserver = new IntersectionObserver(entries => {
      inViewport = entries.some(e => e.isIntersecting);
      syncFrameLoop();
    }, { threshold: 0 });
    const onKeyboard = (event: Event) => {
      keyboardOpen = (event as CustomEvent<boolean>).detail;
      syncFrameLoop();
    };
    window.addEventListener("villa-keyboard", onKeyboard);
    visibilityObserver.observe(wrap);
    syncLoop.current = syncFrameLoop;
    document.addEventListener("visibilitychange", syncFrameLoop);
    syncFrameLoop();

    return () => {
      previewClosed = true;
      preview?.dispose();
      cancelAnimationFrame(raf);
      observer.disconnect();
      visibilityObserver.disconnect();
      window.removeEventListener("villa-keyboard", onKeyboard);
      document.removeEventListener("visibilitychange", syncFrameLoop);
      controls.removeEventListener("start", onOrbitStart);
      controls.removeEventListener("end", onOrbitEnd);
      controls.removeEventListener("end", saveView);
      document.removeEventListener("visibilitychange", saveOnHide);
      window.removeEventListener("beforeunload", saveView);
      syncLoop.current = null;
      flyRef.current = null;
      canvas.removeEventListener("pointerdown",down,true);canvas.removeEventListener("pointermove",move,true);canvas.removeEventListener("pointerup",up,true);canvas.removeEventListener("pointercancel",cancel,true);canvas.removeEventListener("lostpointercapture",cancel,true);canvas.removeEventListener("contextmenu",noMenu);
      canvas.removeEventListener("wheel",wheel,true);
      document.removeEventListener("pointerdown",outsideDown,true);
      document.removeEventListener("pointerup",outsideUp,true);
      document.removeEventListener("pointercancel", rescuePointer);
      window.removeEventListener("blur", resetPointers);
      canvas.removeEventListener("gesturestart", noGesture);
      canvas.removeEventListener("gesturechange", noGesture);
      mirror?.dispose();
      picker.dispose();
      controls.dispose();
      residents.dispose();
      faces.dispose();
      visitors?.dispose();
      house.dispose();
      sun.shadow.dispose();
      sky.dispose();
      weatherFX.dispose();
      renderer.dispose();
      wrap.removeChild(renderer.domElement);
    };
  }, []);

  // 画布自己一个合成层：底部成员栏状态刷新重绘时不牵连
  // 画布层合成，避免整屏闪一帧（防整屏闪，见 App.tsx 文件头）。
  return (
    <div
      ref={wrapRef}
      className="absolute inset-0 [contain:strict] [transform:translateZ(0)]"
      aria-label="别墅场景：远景双击房子进屋，中景双击楼层只看该层，单击住户看近景，双击空白或双指捏合缩小退一层，纯净观赏时长按恢复控件"
    />
  );
});
