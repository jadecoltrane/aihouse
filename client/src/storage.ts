/**
 * 客户端存储版本（v2 清污）：打开时若版本对不上，只清本空间
 * 自己写过的 localStorage 键（白名单前缀），重置为默认干净
 * 状态；登录态、聊天记录等其它键一律不碰。
 * 已知旧键：晚安小结的每日标记 `chii-bedtime-summary-YYYY-M-D`
 * （旧日期键以前从不清理、逐日累积，这里顺手清掉过期的）。
 */
export const SPACE_STORAGE_VERSION = "v2";

const VERSION_KEY = "ai-xiao-tuan-dui:storage-version";
const SPACE_KEY_PREFIXES = ["ai-xiao-tuan-dui:", "chii-bedtime-summary-"];
// 用户偏好键版本升级时保留，不静默清掉（审计 P2）。
const KEEP_KEYS = new Set(["ai-xiao-tuan-dui:weather-city"]);
const BEDTIME_PREFIX = "chii-bedtime-summary-";

export function cleanSpaceStorage(): void {
  try {
    const store = window.localStorage;
    const now = new Date();
    const todayKey = `${BEDTIME_PREFIX}${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const versionMatches = store.getItem(VERSION_KEY) === SPACE_STORAGE_VERSION;
    const stale: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key || key === VERSION_KEY || KEEP_KEYS.has(key)) continue;
      if (!SPACE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;
      // 版本对不上：本空间旧键全清；版本对得上：只清过期的
      // 晚安小结日期键（保留今天的，免得重复冒小结）。
      if (!versionMatches || (key.startsWith(BEDTIME_PREFIX) && key !== todayKey)) {
        stale.push(key);
      }
    }
    for (const key of stale) store.removeItem(key);
    if (!versionMatches) store.setItem(VERSION_KEY, SPACE_STORAGE_VERSION);
  } catch {
    // 存储不可用（隐私模式等）时静默跳过，不挡打开空间。
  }
}
