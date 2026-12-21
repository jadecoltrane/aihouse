import { memo, useEffect, useRef } from "react";
import type { ResidentAssets } from "./villaResidents";
import type { ResidentLodOptions } from "./residentFarLod";
import { REVIEWED_CLOSE_ASSETS, configureReviewedClose } from "./residentCloseAssets";
import chiiGlb from "./assets/models/chii.glb";
import geminiGlb from "./assets/models/gemini.glb";
import gptGlb from "./assets/models/gpt.glb";
import grokGlb from "./assets/models/grok.glb";
import { mountScene, type SceneProps } from "./scene/mount";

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


/**
 * 状态隔离：App 的状态更新（成员状态、抽屉开关等）只重渲染
 * 顶层，Scene3D 用 memo 挡住——props 不变就不重渲染，
 * 相机／渲染器常驻，不随状态刷新。场景本体在 scene/mount.ts，
 * 经显式 SceneMountContext 挂载（2026-12-21 拆分）。
 */
export const Scene3D = memo(function Scene3D(props: SceneProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const flyRef = useRef<((view: SceneProps["floorView"], room?: SceneProps["focusRoom"]) => void) | null>(null);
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
    return mountScene({ wrap, propsRef, flyRef, syncLoop });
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
