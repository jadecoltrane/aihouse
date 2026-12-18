// 临时 Dock 探针：宿主 App 的底部 Dock（系统 Tab 栏）不在本页 DOM 里，
// 不同入口（侧边栏 / 底部 Dock）可能以不同方式遮挡 WebView。定案前先
// 实测四个量：safe-area-inset-bottom、innerHeight、screen.height、
// location.search（外加 --villa-tab-inset 与根节点 padding 两个宿主
// 信号），按第二份方案的三种情况分类。读数显示在手机「更多 → Dock
// 探针（临时）」，并存 localStorage 供两个入口对比；定案后删除本文件
// 与面板。分类只是按当前入口的单组数给候选，结论要等两个入口读数
// 对比后才算数，不在这里瞎猜。
export interface DockReading {
  at: string;
  entry: string;
  safeBottom: number;
  innerHeight: number;
  visualHeight: number;
  screenHeight: number;
  screenWidth: number;
  innerWidth: number;
  tabInset: number;
  rootPadBottom: number;
  cropped: boolean;
  verdict: string;
}

const KEY = "villa-dock-probe-v1";

function px(value: string): number {
  const n = parseFloat(value);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

export function measureDock(): DockReading {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px)";
  document.body.appendChild(probe);
  const safeBottom = px(getComputedStyle(probe).paddingBottom);
  probe.remove();
  const root = document.querySelector<HTMLElement>("[data-hatch-space-root]");
  const tabInset = root ? px(getComputedStyle(root).getPropertyValue("--villa-tab-inset")) : 0;
  const rootPadBottom = root ? px(getComputedStyle(root).paddingBottom) : 0;
  const innerWidth = window.innerWidth;
  const innerHeight = window.innerHeight;
  const screenWidth = window.screen.width;
  const screenHeight = window.screen.height;
  // 与 sheetLayout.ts 同一条裁短判据。
  const cropped = innerWidth <= 540 && Math.abs(screenWidth - innerWidth) <= 3 &&
    screenHeight > screenWidth && screenHeight - innerHeight >= 152;
  const hostInset = tabInset > 0 || rootPadBottom > safeBottom + 24;
  const mobile = innerWidth <= 820 || (navigator.maxTouchPoints > 0 && matchMedia("(pointer:coarse)").matches);
  const verdict = !mobile
    ? "桌面/大屏入口：没有 Dock 遮挡信号，这组数只作基线"
    : hostInset
      ? "情况1：宿主已把底部占位报给页面（--villa-tab-inset 或根部 padding），--dock-space 按实测发布，自动适配"
      : safeBottom >= 60
        ? "情况1：safe-area-inset-bottom 已含 Dock 高度，--dock-space 保持 0、公式取 safe-bottom"
        : cropped
          ? "情况2：宿主已裁短 WebView（screen.height − innerHeight ≥ 152），同一行公式即可"
          : "情况3 候选：这个入口未测到任何信号——请从另一个入口再测一次，两组数对比后才能定案";
  return {
    at: new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }),
    entry: (location.search || "") + (location.hash || "") || "(无参数)",
    safeBottom,
    innerHeight,
    visualHeight: Math.round(window.visualViewport?.height ?? innerHeight),
    screenHeight,
    screenWidth,
    innerWidth,
    tabInset,
    rootPadBottom,
    cropped,
    verdict,
  };
}

export function loadDockReadings(): DockReading[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? (list as DockReading[]) : [];
  } catch {
    return [];
  }
}

export function saveDockReading(r: DockReading): DockReading[] {
  const list = loadDockReadings().filter(
    (old) => !(old.entry === r.entry && old.safeBottom === r.safeBottom && old.innerHeight === r.innerHeight),
  );
  const next = [r, ...list].slice(0, 6);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 隐私模式等存不下就只显示当前读数 */
  }
  return next;
}
