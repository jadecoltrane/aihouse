// Insets share a layout-viewport baseline, so overlapping exclusions use max, not sum.
// 情况1定案（2026-12-18 主人 iPhone 实测）：宿主已把 Dock 高度同步进
// safe-area-inset-bottom——无 Dock（侧边栏）safe 34 / innerH 748，
// 有 Dock（底栏）safe 83 / innerH 758，差 49 就是 Dock 占位。
// 页面不再读 --villa-tab-inset 或根 padding 等第二信号，避免与 safe
// 重复叠加；底距无键盘时取 max(可见视口遮挡, safe)（输入框再加
// 10px gap 后距屏底 44 / 93）。键盘弹起时只取遮挡量、不再叠 safe
// （主人 2026-12-20 截图：宿主已把视口收缩到键盘顶边时 hidden≈0，
// 再叠 safe 34/83 就在输入框与键盘之间留一条缝、还露出场景）。
export function sheetLayout(m: {
  height: number; full: number; layout: number; offset: number; focused: boolean;
  wasKeyboard: boolean; safe: number;
}) {
  const loss = m.full - m.height;
  const keyboard = (m.focused || m.wasKeyboard) && loss >= (m.wasKeyboard ? 48 : 96);
  const hidden = Math.max(0, m.layout - m.height - m.offset);
  const safeBottom = Math.max(0, m.safe);
  const bottom = keyboard ? hidden : Math.max(hidden, safeBottom);
  return { bottom, keyboard, hidden, safeBottom, available: Math.max(0, m.height - (bottom - hidden)) };
}
