// Insets share a layout-viewport baseline, so overlapping exclusions use max, not sum.
export function sheetLayout(m: {
  height: number; full: number; layout: number; offset: number; focused: boolean;
  wasKeyboard: boolean; safe: number; hostBottom: number;
}) {
  const loss = m.full - m.height;
  const keyboard = (m.focused || m.wasKeyboard) && loss >= (m.wasKeyboard ? 48 : 96);
  const hidden = Math.max(0, m.layout - m.height - m.offset);
  const safeBottom = keyboard ? 0 : Math.max(0, m.safe);
  const dockSpace = keyboard ? 0 : Math.max(0, m.hostBottom);
  const bottom = Math.max(hidden, safeBottom, dockSpace);
  return { bottom, keyboard, hidden, dockSpace, safeBottom, available: Math.max(0,m.height - (bottom - hidden)) };
}
