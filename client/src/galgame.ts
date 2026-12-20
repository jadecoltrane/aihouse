/**
 * Galgame 预留接口（改版第 5 步，只预留、不写玩法）。
 *
 * 这里只留轻量类型、常量与一个只读信号构造函数：没有剧本、没有
 * 好感度系统、没有入口、没有 action、没有数据表。未来真做剧场
 * 内容时从这五个口子接，不要另起一套编号/手势/环境轮询，更不要
 * 把剧情数据混进工作台拍板、圆桌、辩论、日常聊天或公开手账分支。
 */
import type { DayPhase, FloorView, RoomName } from "./houseConfig";
import type { WeatherMix } from "./weather";

/** 1. 统一 UI 显示模式：villa 是现在的别墅界面；theater 预留给
 *  未来的剧场模式（隐藏 HUD、底部对话框出场）。当前运行时恒为
 *  villa，没有任何入口能切到 theater——它只是先把名字占住，
 *  免得将来各组件各 invent 一种隐藏方式。 */
export type VillaUiMode = "villa" | "theater";
export const VILLA_UI_MODE: VillaUiMode = "villa";

/** 2. 手势与拾取分层：与 villaInteraction.routeVillaTap 的现有
 *  分工一一对应——tap 单击对象/气泡（远景单击房子进中景），
 *  double-floor 双击楼层，double-outside 双击房子外边退一层
 *  （方案 A，捏合缩小同样退层），hold 长按（纯净观赏恢复）。
 *  未来剧场点按也从这层进。空间锚点沿用现有标识：楼层 FloorView、
 *  房间 RoomName、家具槽位见 house/spatialSlots.ts，不另造坐标。 */
export type VillaGestureKind = "tap" | "double-floor" | "double-outside" | "hold";
export type VillaSpatialAnchor =
  | { kind: "floor"; floor: FloorView }
  | { kind: "room"; room: RoomName }
  | { kind: "outside" };

/** 3. 四位住户的稳定 ID：与日常聊天频道、成员气泡同一套
 *  （chii/gemini/grok/gpt）。注意 gpt 是界面与聊天层的合并席位；
 *  底层成员表里 gpt-chat / gpt-astra 双通道仍然分开，是状态桥和
 *  派活/回写的既有事实，不许因为这个类型把它们合并或删掉。 */
export type ResidentId = "chii" | "gemini" | "grok" | "gpt";
export const RESIDENT_IDS: readonly ResidentId[] = ["chii", "gemini", "grok", "gpt"];

/** 住户轻量扩展位：未来好感度/偏好/作息/记忆挂这里。全字段可选、
 *  默认不存在；现在没有任何代码读写它，也不要提前往里塞占位数据。 */
export interface ResidentExtension {
  affinity?: number;
  preferences?: readonly string[];
  routine?: string;
  memories?: readonly string[];
}
export type ResidentExtensions = Partial<Record<ResidentId, ResidentExtension>>;

/** 4. 环境广播（只读信号）：昼夜时段 + 天气混合的当前快照。
 *  App 本来就同时算出这两样（dayPhase 与 resolveShanghaiWeather
 *  的 mix），未来「时间 × 地点」事件表订阅这个形状即可，不另起
 *  轮询、不回写环境。 */
export interface VillaEnvironmentSignal {
  phase: DayPhase;
  weather: WeatherMix;
}
export function environmentSignal(phase: DayPhase, weather: WeatherMix): VillaEnvironmentSignal {
  return { phase, weather };
}

/** 5. 剧情扩展域：与工作台卡片、圆桌、辩论、日常聊天完全隔离的
 *  预留地。未来每日小报 / 漂流瓶 / 朋友圈 / CG 相册的数据只进
 *  这个域，不混进工作台拍板、不走公开 room-journal 分支。
 *  现在是空域：没有表、没有 action、没有入口，字段全是可选占位。 */
export interface StoryDomain {
  /** 每日小报（预留） */
  newspaper?: readonly string[];
  /** 漂流瓶（预留） */
  bottles?: readonly string[];
  /** 朋友圈（预留） */
  moments?: readonly string[];
  /** CG 相册（预留） */
  gallery?: readonly string[];
}
export const STORY_DOMAIN: StoryDomain = {};
