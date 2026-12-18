import { sheetLayout } from "./sheetLayout";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
function useViewport(onClose:()=>void) {
  const overlay = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ReturnType<typeof sheetLayout> | null>(null);
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const node = overlay.current;
    if (!node) return;
    node.focus({preventScroll:true});
    const root = node.closest<HTMLElement>("[data-hatch-space-root]");
    let frame = 0, full = 0, width = 0, keyboard = false, hadFocus = false, dockSpace = -1;
    const measure = () => {
      const height = vv?.height ?? window.innerHeight;
      const focused = node.contains(document.activeElement) &&
        document.activeElement?.matches("textarea,input,[contenteditable=true]") === true;
      if (width !== window.innerWidth) {
        width = window.innerWidth;
        full = height;
        keyboard = false;
      }
      const focusSession = focused || hadFocus;
      if (!focusSession && !keyboard) full = height;
      full = Math.max(full, height);
      const style = getComputedStyle(node);
      const rootPadding = root ? parseFloat(getComputedStyle(root).paddingBottom) || 0 : 0;
      const safe = parseFloat(style.paddingBottom) || 0;
      const hostBottom = Math.max(parseFloat(style.getPropertyValue("--villa-tab-inset")) || 0,
        rootPadding > safe + 24 ? rootPadding : 0);
      const next = {
        height, full, layout: window.innerHeight, offset: vv?.offsetTop ?? 0,
        focused: focusSession, wasKeyboard: keyboard, width, safe, hostBottom,
        mobile: width <= 820 || (navigator.maxTouchPoints > 0 && matchMedia("(pointer:coarse)").matches),
        screenHeight: window.screen.height, screenWidth: window.screen.width,
      };
      const layout = sheetLayout(next);
      keyboard = layout.keyboard;
      hadFocus = focused;
      // 把实测选中的底部占位发布为 --dock-space（键盘弹起归零，输入框
      // 改贴键盘，不让 Dock 公式和键盘 lift 叠加）。CSS 侧
      // --composer-bottom = max(--dock-space, --safe-bottom) + gap
      // 与 sheetLayout 的 tab 级联同源，不另写死 Dock 高度。
      const dock = keyboard ? 0 : Math.round(layout.tab);
      if (dock !== dockSpace) {
        dockSpace = dock;
        node.style.setProperty("--dock-space", `${dock}px`);
      }
      setLayout(prev => prev && prev.keyboard === keyboard && prev.bottom === layout.bottom &&
        prev.available === layout.available ? prev : layout);
    };
    const sync = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    measure();
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    node.addEventListener("focusin", sync);
    node.addEventListener("focusout", sync);
    return () => {
      cancelAnimationFrame(frame);
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      node.removeEventListener("focusin", sync);
      node.removeEventListener("focusout", sync);
    };
  }, []);
  const kbUp = layout?.keyboard ?? false;
  useEffect(() => {
    if (!kbUp) return;
    const notify = (detail: boolean) => window.dispatchEvent(new CustomEvent("villa-keyboard", { detail }));
    notify(true);
    return () => { notify(false); };
  }, [kbUp]);
  const latest=useRef(onClose);latest.current=onClose;
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();latest.current();}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[]);
  return {overlay,layout,kbUp};
}

/** Reuse the host/keyboard calculations without the resizable drawer chrome. */
export function VillaSurface({label,onClose,children,transparent=false}:{
  label:string; onClose:()=>void; children:ReactNode; transparent?:boolean;
}) {
  const {overlay,layout,kbUp}=useViewport(onClose);
  return <div ref={overlay} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label}
    className={"villa-sheet-overlay villa-surface"+(kbUp?" villa-sheet-keyboard":"")}>
    <section className={transparent?"resident-visit":"villa-phone"}
      style={layout ? {bottom:layout.bottom,height:layout.available} : {bottom:0,height:"100dvh"}}>
      {children}
    </section>
  </div>;
}
