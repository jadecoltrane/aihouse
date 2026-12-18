// All dimensions in CSS pixels. Host chrome, safe area and keyboard can overlap.
export function sheetLayout(m: {
  height: number; full: number; layout: number; offset: number; focused: boolean;
  wasKeyboard: boolean; mobile: boolean; safe: number; hostBottom: number;
  screenHeight: number; screenWidth: number; width: number; fraction: number;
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
  const height = keyboard ? available : Math.min(available, Math.max(Math.min(310, available), available * m.fraction));
  return { bottom, height, keyboard, available };
}
