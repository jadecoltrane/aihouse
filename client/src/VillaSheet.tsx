import { sheetLayout } from "./sheetLayout";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
function useViewport(onClose:()=>void) {
  const overlay = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<ReturnType<typeof sheetLayout> | null>(null);
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const node = overlay.current;
    if (!node) return;
    node.focus({preventScroll:true});
    let frame = 0, full = 0, width = 0, keyboard = false, hadFocus = false;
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
      // safe 的唯一来源：overlay 自身的 padding-bottom 就是
      // env(safe-area-inset-bottom)，宿主已把 Dock 高度同步在里面
      // （情况1定案），不再解析任何宿主占位变量。
      const safe = parseFloat(getComputedStyle(node).paddingBottom) || 0;
      const next = {
        height, full, layout: window.innerHeight, offset: vv?.offsetTop ?? 0,
        focused: focusSession, wasKeyboard: keyboard, safe,
      };
      const layout = sheetLayout(next);
      keyboard = layout.keyboard;
      hadFocus = focused;
      setLayout(prev => prev && prev.keyboard === keyboard && prev.bottom === layout.bottom &&
        prev.available === layout.available && prev.hidden === layout.hidden &&
        prev.safeBottom === layout.safeBottom ? prev : layout);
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
    className={"villa-sheet-overlay villa-surface"+(transparent?" is-transparent":"")+(kbUp?" villa-sheet-keyboard":"")}>
    <section className={transparent?"resident-visit":"villa-phone"}
      style={layout ? {
        "--safe-bottom": layout.safeBottom+"px",
        "--viewport-hidden": layout.bottom+"px",
        height: layout.available,
      } as CSSProperties : undefined}>
      {children}
    </section>
  </div>;
}
