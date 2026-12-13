import { memo, useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { sharedGptFigure } from "../../server/src/figure-state";
import { mountOpeningCast } from "./openingCast";
import { canRevealVilla } from "./openingActorReadiness";
import { coastalHorizon, TEAM_POLL_MS } from "./houseConfig";
import { buildVilla } from "./house/index";
import { scenePixelRatio, shouldPaintScene, shouldRefreshVillaShadow } from "./sceneBudget";
import { bindPoolCaustics } from "./house/poolCaustics";
import { bindBayWheel } from "./house/bayWheel";
import { bindCoastalLife } from "./house/coastalLife";
import { bindBayFire } from "./house/bayLounge";
import { bindGardenWaterfall } from "./house/gardenWaterfall";
import { bindTerraceGlow } from "./house/terraceGlow";
import { bindRoomBounce } from "./house/roomBounce";
import { bindIndoorLife } from "./house/indoorLife";
import { createCoastalDuskSky, createCoastalEveningSky, createCoastalMorningSky, createSunlitSky, phaseLook } from "./house/sunlitSky";
import { cameraAzimuthDeg } from "./house/views";
import { loadSavedCameraView, saveCameraView } from "./cameraView";
import {createTapTracker,createFloorDoubleTap,type SceneAction} from "./villaInteraction";
import {createVillaPicking} from "./villaPicking";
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

/**
 * 粉色别墅娃娃屋 3D 场景（阶段三）：houseLayout v2 房子壳 + 相机。
 * 默认日常背面剖面态（北偏东 az=10.5°）、房子占满竖屏，单指 360° 旋转
 * 转到南面看完整外立面，9 视角按钮平滑推近＋墙体升降联动。
 * 相机防抖按 v60 原则：clampPan 在 controls.update 之后
 * 且 tween 期间跳过（先立 tween 再夹平移，不单帧瞬移）、
 * tween 前清 OrbitControls 的 _sphericalDelta/_panOffset
 * 惯量存量、阻尼按本帧真实 dt 折算到参考帧率。
 * 室内暖光由五盏点光源与材质共同表现，只有主光投影。
 */

type Props = {
  dayPhase: DayPhase;
  floorView: FloorView;
  /** 楼层按钮点按信号：递增一次平滑飞到 floorView。 */
  floorViewSignal: number;
  /** 房间聚焦目标（P1-R3）：中文房间名；null 时 focus 回退全敞开。 */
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
  const workFlags=useQuery({
    queryKey:["memberStatus"],
    queryFn:()=>api.getMemberStatus({}),
    select:(data)=>{
      const on=(id:string)=>data.members.some(m=>m.id===id&&m.status==="working")?"1":"0";
      const gptOn=sharedGptFigure(data.members).destination==="desk"?"1":"0";
      return `${on("chii")}${on("gemini")}${on("grok")}${gptOn}`;
    },
    refetchInterval:TEAM_POLL_MS,
    refetchOnWindowFocus:false,
    refetchOnReconnect:false,
  });
  const residentWorking=useRef<{chii?:boolean;gemini?:boolean;grok?:boolean;gpt?:boolean}>({});
  if(workFlags.data){
    residentWorking.current.chii=workFlags.data[0]==="1";
    residentWorking.current.gemini=workFlags.data[1]==="1";
    residentWorking.current.grok=workFlags.data[2]==="1";
    residentWorking.current.gpt=workFlags.data[3]==="1";
  }
  const wrapRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const flyRef = useRef<((view: FloorView, room?: RoomName | null) => void) | null>(null);
  const phaseRef = useRef<((phase: DayPhase) => void) | null>(null);
  const firstSignal = useRef(true);

  useEffect(() => {
    if (firstSignal.current) {
      firstSignal.current = false;
      return;
    }
    flyRef.current?.(propsRef.current.floorView, propsRef.current.focusRoom ?? undefined);
  }, [props.floorViewSignal]);

  useEffect(() => {
    phaseRef.current?.(props.dayPhase);
  }, [props.dayPhase]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    // 系统性防闪（2026-12-11）：开对数深度缓冲，全局提升深度精度，
    // 近共面不再抢深度。场景全是标准材质、无自定义 Shader，安全。
    const sunlitSky = createSunlitSky();
    const eveningSky = createCoastalEveningSky();
    let morningSky:THREE.CanvasTexture|null|undefined;
    let duskSky:THREE.CanvasTexture|null|undefined;
    const coarsePointer = window.matchMedia("(pointer: coarse)");
    let mobileBudget = coarsePointer.matches || wrap.clientWidth <= 600;
    const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
    // Preserve cream and rose hues instead of rolling them toward gray.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = PHASE_LOOK.day.exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // 房子是静态壳：阴影图只渲一次，旋转不重算。
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";
    wrap.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Start fog beyond the villa, not between the camera and furniture.
    const horizonFog = new THREE.Fog(PHASE_LOOK.day.bg, PHASE_LOOK.day.fogNear, PHASE_LOOK.day.fogFar);
    scene.fog = horizonFog;
    const camera = new THREE.PerspectiveCamera(
      CAMERA_CONFIG.fov, 0.5, CAMERA_CONFIG.near, CAMERA_CONFIG.far,
    );

    const day = phaseLook("day");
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
    fill.position.set(-10, 7, -8);
    scene.add(fill);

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
    const tickWaterfall = bindGardenWaterfall(house.group);
    const tickPool = bindPoolCaustics(house.group);
    const tickBayFire = bindBayFire(house.group);
    const tickBayWheel=bindBayWheel(house.group);
    const tickCoastalLife=bindCoastalLife(house.group);
    const indoorLife = bindIndoorLife(house.group);
    const setBounce = bindRoomBounce(house.group);
    const setTerraceGlow=bindTerraceGlow(house.group);
    const openingCast=mountOpeningCast(house.groups,undefined,wrap);
    const openingStarted=performance.now();
    let openingReleased=false;
    const openingCover=document.createElement("div");
    openingCover.setAttribute("role","status");
    openingCover.textContent="小屋开门中";
    openingCover.style.cssText="position:absolute;inset:0;z-index:2;display:grid;place-items:center;pointer-events:none;background:#faf0ec;color:#70576c;font-size:13px;letter-spacing:.17em";
    wrap.dataset.actorStage="loading";
    wrap.appendChild(openingCover);
    house.setView(propsRef.current.floorView, propsRef.current.focusRoom);
    renderer.shadowMap.needsUpdate = true;

    const applyHorizon = (phase: DayPhase,view: FloorView) => {
      const look=phaseLook(phase), wide=view==="coast";
      const fog=coastalHorizon(phase,look.fogNear,look.fogFar,wide,look.bg);
      horizonFog.color.set(fog.color);
      horizonFog.near=fog.near;
      horizonFog.far=fog.far;
      // Place the painted crescent over the sky gap when jumping to a
      // composition. It does not track the camera during a manual orbit.
      const widePose=coastCamera(camera.aspect);
      scene.backgroundRotation.y=phase==="day"||phase==="morning"||wide?0:
        THREE.MathUtils.degToRad((widePose.azimuthDeg-VIEW_CAMERA[view].azimuthDeg+540)%360-180);
      camera.far=wide ? 142 : CAMERA_CONFIG.far;
      camera.updateProjectionMatrix();
    };
    const applyPhase = (phase: DayPhase) => {
      const look = phaseLook(phase);
      renderer.toneMappingExposure = look.exposure;
      if(phase==="morning"&&morningSky===undefined)morningSky=createCoastalMorningSky();
      if(phase==="dusk"&&duskSky===undefined)duskSky=createCoastalDuskSky();
      scene.background = (phase==="day" ? sunlitSky : phase==="morning" ? morningSky : phase==="dusk" ? duskSky : eveningSky) ?? new THREE.Color(look.bg);
      applyHorizon(phase,propsRef.current.floorView);
      hemi.color.set(look.hemiSky);
      hemi.groundColor.set(look.hemiGround);
      hemi.intensity = look.hemiIntensity;
      sun.color.set(look.sunColor);
      sun.intensity = look.sunIntensity;
      sun.position.set(look.sunPos[0], look.sunPos[1], look.sunPos[2]);
      sun.shadow.intensity = look.shadowIntensity;
      renderer.shadowMap.needsUpdate = true;
      fill.color.set(look.fillColor);
      fill.intensity = look.fillIntensity;
      setBounce(phase);
      setTerraceGlow(phase);
      house.setPhase(phase);
    };
    phaseRef.current = applyPhase;
    applyPhase(propsRef.current.dayPhase);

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
      const azimuth = THREE.MathUtils.degToRad(pose.azimuthDeg);
      const elevation = THREE.MathUtils.degToRad(pose.elevationDeg);
      const target = new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z);
      const fit = fitDistance(aspect);
      // The full exterior portrait includes the gate and the start of the lane.
      const dist = wide ? wide.distance : view === "show" ? fit * 1.065
        : view === "daily" ? fit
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

    const canvas=renderer.domElement;
    const picker=createVillaPicking({wrap,canvas,root:house.group,groups:house.groups,camera,onAction:action=>propsRef.current.onSceneAction(action)});
    const taps=createTapTracker(),doubleFloor=createFloorDoubleTap();
    const sample=(e:PointerEvent)=>({id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now()});
    const down=(e:PointerEvent)=>{if(e.button!==0&&e.pointerType!=="touch")return;taps.down(sample(e));picker.hide();};
    const move=(e:PointerEvent)=>taps.move(sample(e));
    const up=(e:PointerEvent)=>{
      const s=sample(e),kind=taps.up(s);
      if(propsRef.current.pure){if(kind==="hold")propsRef.current.onSceneAction("restore");return;}
      if(kind!=="tap"){doubleFloor(null,s.x,s.y,s.time);return;}
      const action=picker.pick(s.x,s.y,propsRef.current.floorView);
      if(action==="journal"||action==="projects"){doubleFloor(null,s.x,s.y,s.time);propsRef.current.onSceneAction(action);return;}
      if(action==="f1"||action==="f2"||action==="f3"){if(doubleFloor(action,s.x,s.y,s.time))propsRef.current.onSceneAction(action);}
      else doubleFloor(null,s.x,s.y,s.time);
    };
    const cancel=(e:PointerEvent)=>{if(taps.cancel(e.pointerId))doubleFloor(null,0,0,0);};
    const noMenu=(e:MouseEvent)=>e.preventDefault();
    canvas.addEventListener("pointerdown",down,true);canvas.addEventListener("pointermove",move,true);canvas.addEventListener("pointerup",up,true);canvas.addEventListener("pointercancel",cancel,true);canvas.addEventListener("lostpointercapture",cancel,true);canvas.addEventListener("contextmenu",noMenu);
    let hintsHidden=true;
    let lastAz = -1;
    let tween: {
      t0: number;
      fromSph: THREE.Spherical; toSph: THREE.Spherical;
      fromTg: THREE.Vector3; toTg: THREE.Vector3;
      fromFov: number; toFov: number;
    } | null = null;

    /** 唯一一条相机飞行管线：楼层按钮、复位都走这里。
     *  球坐标绕目标走弧线，不穿房子。 */
    const flyToView = (view: FloorView, room?: RoomName | null) => {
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
      applyHorizon(propsRef.current.dayPhase,view);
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
    let activeRatio = 0;
    let interactiveQuality = false;
    let quietOrbitFrames = 0;
    const syncDrawingBuffer = () => {
      if (!lastW || !lastH) return false;
      const ratio = scenePixelRatio(lastW, lastH, window.devicePixelRatio, mobileBudget, interactiveQuality);
      if (ratio === activeRatio) return false;
      // Change the backing store, never the CSS dimensions used by controls and picking.
      renderer.setDrawingBufferSize(lastW, lastH, ratio);
      activeRatio = ratio;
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
      picker.hide();hintsHidden=true;
      mobileBudget = coarsePointer.matches || w <= 600;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      activeRatio = 0;
      syncDrawingBuffer();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!cameraPlaced) {
        cameraPlaced = true;
        const saved = loadSavedCameraView();
        if (saved) {
          // 重开后回到刚才看的角度，不丢视角。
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
    let pointerMoving = false;
    let coastUntil = 0;
    const canRun = () => inViewport && !document.hidden;
    const onOrbitStart = () => { pointerMoving = true; };
    const onOrbitEnd = () => { pointerMoving = false; coastUntil = performance.now() + 340; };
    controls.addEventListener("start", onOrbitStart);
    controls.addEventListener("end", onOrbitEnd);
    // P1-13：相机方位角联动（az 变化 >1.5° 才推一次，避免每帧重启动画）。
    const tick = (now:number) => {
      raf = 0;
      if (!canRun()) return;
      const rawDt = Math.min(0.1, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      const cameraAnimating = tween !== null;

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
      const moving = cameraAnimating || pointerMoving || orbitMoving || now < coastUntil || cuttingWalls;
      if (shouldRefreshVillaShadow(shadowRefreshQueued, mobileBudget, moving)) {
        renderer.shadowMap.needsUpdate = true;
        shadowRefreshQueued = false;
      }
      if(moving||propsRef.current.pure){if(!hintsHidden){picker.hide();hintsHidden=true;}}
      else if(hintsHidden){picker.update(propsRef.current.floorView,false);hintsHidden=false;}
      // Resize at most once entering the gesture and once after inertia settles.
      // Paint in the same tick so the buffer change cannot show a blank frame.
      quietOrbitFrames=moving ? 0 : quietOrbitFrames+1;
      const nextInteractiveQuality = mobileBudget && (moving || interactiveQuality && quietOrbitFrames<3);
      let qualityChanged = false;
      if (interactiveQuality !== nextInteractiveQuality) {
        interactiveQuality = nextInteractiveQuality;
        qualityChanged = syncDrawingBuffer();
      }
      if (shouldPaintScene(now, lastPaint, mobileBudget, moving, resumePaint || qualityChanged || renderer.shadowMap.needsUpdate)) {
        const dt = Math.min(0.1, Math.max(0, (now - lastPaint) / 1000));
        const reduceMotion = motionPreference.matches;
        if (!reduceMotion) effectsTime += dt;
        // Local effects tick only when the canvas can paint; reduced motion freezes them.
        tickWaterfall(dt, reduceMotion, camera);
        tickPool(dt, reduceMotion, camera);
        tickBayFire(effectsTime, reduceMotion);
        tickBayWheel(dt, reduceMotion, camera);
        tickCoastalLife(dt, reduceMotion);
        indoorLife.update(effectsTime, reduceMotion, mobileBudget&&moving);
        openingCast.tick(camera,dt,{reduced:reduceMotion,moving,phase:propsRef.current.dayPhase,view:propsRef.current.floorView,pure:propsRef.current.pure,working:residentWorking.current});
        renderer.render(scene, camera);
        const models=openingCast.readyCount,total=openingCast.total;
        if(wrap.dataset.actorModels!==String(models))wrap.dataset.actorModels=String(models);
        if(!openingReleased&&(propsRef.current.floorView==="coast"||canRevealVilla(now,openingStarted,models,total))){
          openingReleased=true;
          openingCast.releaseFirstFrame();
          openingCover.remove();
        }
        if(openingReleased){
          const state=models===total?"ready":"fallback";
          if(wrap.dataset.actorStage!==state)wrap.dataset.actorStage=state;
        }
        lastPaint = now;
        resumePaint = false;
      }
      raf = requestAnimationFrame(tick);
    };
    const syncFrameLoop = () => {
      if (!canRun()) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        pointerMoving = false;quietOrbitFrames=0;taps.reset();doubleFloor(null,0,0,0);picker.hide();hintsHidden=true;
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
    visibilityObserver.observe(wrap);
    document.addEventListener("visibilitychange", syncFrameLoop);
    syncFrameLoop();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", syncFrameLoop);
      controls.removeEventListener("start", onOrbitStart);
      controls.removeEventListener("end", onOrbitEnd);
      controls.removeEventListener("end", saveView);
      document.removeEventListener("visibilitychange", saveOnHide);
      window.removeEventListener("beforeunload", saveView);
      flyRef.current = null;
      phaseRef.current = null;
      canvas.removeEventListener("pointerdown",down,true);canvas.removeEventListener("pointermove",move,true);canvas.removeEventListener("pointerup",up,true);canvas.removeEventListener("pointercancel",cancel,true);canvas.removeEventListener("lostpointercapture",cancel,true);canvas.removeEventListener("contextmenu",noMenu);
      picker.dispose();
      controls.dispose();
      openingCover.remove();
      delete wrap.dataset.actorStage;delete wrap.dataset.actorModels;
      openingCast.dispose();
      house.dispose();
      sun.shadow.dispose();
      sunlitSky?.dispose();
      morningSky?.dispose();
      eveningSky?.dispose();
      duskSky?.dispose();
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
      aria-label="别墅场景：短按家具，双击楼层，纯净观赏时长按恢复控件"
    />
  );
});
