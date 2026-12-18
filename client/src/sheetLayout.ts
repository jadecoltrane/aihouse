// All dimensions in CSS pixels. Host chrome, safe area and keyboard can overlap.
export function sheetLayout(m: {
  height: number; full: number; layout: number; offset: number; focused: boolean;
  wasKeyboard: boolean; mobile: boolean; safe: number; hostBottom: number;
  screenHeight: number; screenWidth: number; width: number;
}) {
  const loss = m.full - m.height;
  const keyboard = (m.focused || m.wasKeyboard) && loss >= (m.wasKeyboard ? 48 : 96);
  const hidden = Math.max(0, m.layout - m.height - m.offset);
  // A portrait native webview may already be cropped between header and Tab.
  // Only use this fallback on a full-width phone, never a desktop window.
  const cropped = m.width <= 540 && Math.abs(m.screenWidth - m.width) <= 3 &&
    m.screenHeight > m.screenWidth && m.screenHeight - m.full >= 152;
  const tab = m.hostBottom > 0 ? m.hostBottom : cropped ? 0 : 72 + m.safe;
  const gap = m.mobile ? 10 : 0;
  const bottom = keyboard ? hidden : Math.max(hidden, m.mobile ? tab : 0) + gap;
  const available = Math.max(0, m.height - (bottom - hidden) - (keyboard ? 0 : gap));
  // Dock 适配：tab 是本次按信号级联选中的底部总占位（宿主经
  // --villa-tab-inset/根 padding 报占位＝情况1，cropped＝情况2 归零，
  // 都没有才走 72+safe 兜底＝情况3 覆盖估计）。VillaSheet 把它发布为
  // CSS 变量 --dock-space，让 --composer-bottom 公式与这里同源；
  // bottom 仍是 section 的实际底距（键盘时走 hidden，不与公式叠加）。
  return { bottom, keyboard, available, tab, safe: m.safe };
}
