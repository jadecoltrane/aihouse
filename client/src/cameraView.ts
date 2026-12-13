import { FLOOR_VIEW_ORDER, ROOM_ORDER, type FloorView, type RoomName } from "./houseConfig";

/**
 * 视角持久化：状态一变空间万一整页重载（平台层行为，
 * 前端拦不住），重开后相机回到用户刚才看的角度，
 * 不丢视角。只存相机位／目标／视角／聚焦房间，
 * 不存场景数据。读写都 try/catch，存储不可用时静默跳过。
 */
const CAMERA_VIEW_KEY = "ai-xiao-tuan-dui:camera-view";

export type SavedCameraView = {
  floorView: FloorView;
  focusRoom: RoomName | null;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
};

function isVec3(v: unknown): v is [number, number, number] {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

/** 读存过的视角；校验不过（旧版本／损坏）就当没存过。 */
export function loadSavedCameraView(): SavedCameraView | null {
  try {
    const raw = window.localStorage.getItem(CAMERA_VIEW_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    if (
      typeof p.floorView !== "string" ||
      !(FLOOR_VIEW_ORDER as string[]).includes(p.floorView)
    ) {
      return null;
    }
    const rawFocus =
      p.focusRoom === "卧室A" ? "衣帽间" :
      p.focusRoom === "卧室B" ? "阁楼睡房" :
      p.focusRoom;
    if (
      rawFocus !== null &&
      (typeof rawFocus !== "string" ||
        !(ROOM_ORDER as string[]).includes(rawFocus))
    ) {
      return null;
    }
    if (!isVec3(p.position) || !isVec3(p.target)) return null;
    const [px, py, pz] = p.position;
    const [tx, ty, tz] = p.target;
    // 房子约 10 个单位：相机位／目标超出合理范围就当损坏。
    if (
      Math.abs(px) > 60 || py < -5 || py > 40 || Math.abs(pz) > 60 ||
      Math.abs(tx) > 30 || ty < -5 || ty > 20 || Math.abs(tz) > 30
    ) {
      return null;
    }
    if (typeof p.fov !== "number" || !Number.isFinite(p.fov) || p.fov < 25 || p.fov > 70) {
      return null;
    }
    return {
      floorView: p.floorView as FloorView,
      focusRoom: rawFocus as RoomName | null,
      position: p.position,
      target: p.target,
      fov: p.fov,
    };
  } catch {
    return null;
  }
}

/** 存当前视角；存失败不挡渲染。 */
export function saveCameraView(view: SavedCameraView): void {
  try {
    window.localStorage.setItem(CAMERA_VIEW_KEY, JSON.stringify(view));
  } catch {
    // 存储不可用时静默跳过。
  }
}
