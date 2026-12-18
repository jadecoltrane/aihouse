import { sheetLayout } from "./sheetLayout";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { sheetDragHeight, snapSheet, type SheetHeight } from "./villaInteraction";
function useViewport(fraction:number,onClose:()=>void) {
  const overlay = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<Parameters<typeof sheetLayout>[0] | null>(null);
  useLayoutEffect(() => {
    const vv = window.visualViewport;
    const node = overlay.current;
    if (!node) return;
    const root = node.closest<HTMLElement>("[data-hatch-space-root]");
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
      const style = getComputedStyle(node);
      const rootPadding = root ? parseFloat(getComputedStyle(root).paddingBottom) || 0 : 0;
      const safe = parseFloat(style.paddingBottom) || 0;
      const hostBottom = Math.max(parseFloat(style.getPropertyValue("--villa-tab-inset")) || 0,
        rootPadding > safe + 24 ? rootPadding : 0);
      const next = {
        height, full, layout: window.innerHeight, offset: vv?.offsetTop ?? 0,
        focused: focusSession, wasKeyboard: keyboard, width, safe, hostBottom,
        mobile: width <= 820 || (navigator.maxTouchPoints > 0 && matchMedia("(pointer:coarse)").matches),
        screenHeight: window.screen.height, screenWidth: window.screen.width, fraction: 1,
      };
      keyboard = sheetLayout(next).keyboard;
      hadFocus = focused;
      setView(prev => prev && (Object.keys(next) as (keyof typeof next)[]).every(k => prev[k] === next[k]) ? prev : next);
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
  const layout = view && sheetLayout({ ...view, fraction });
  const kbUp = layout?.keyboard ?? false;
  const dragSpace = layout?.available || 800;
  useEffect(() => {
    if (!kbUp) return;
    const notify = (detail: boolean) => window.dispatchEvent(new CustomEvent("villa-keyboard", { detail }));
    notify(true);
    return () => { notify(false); };
  }, [kbUp]);
  const latest=useRef(onClose);latest.current=onClose;
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();latest.current();}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[]);
  return {overlay,layout,kbUp,dragSpace,view};
}

/** Reuse the host/keyboard calculations without the resizable drawer chrome. */
export function VillaSurface({label,onClose,children,transparent=false}:{
  label:string; onClose:()=>void; children:ReactNode; transparent?:boolean;
}) {
  const {overlay,layout,kbUp}=useViewport(1,onClose);
  return <div ref={overlay} role="dialog" aria-modal="true" aria-label={label}
    className={"villa-sheet-overlay villa-surface"+(kbUp?" villa-sheet-keyboard":"")}>
    <section className={transparent?"resident-visit":"villa-phone"}
      style={layout ? {bottom:layout.bottom,height:layout.available} : {bottom:0,height:"100dvh"}}>
      {children}
    </section>
  </div>;
}

/** 抽屉外壳：没有大标题、没有 ^ 展开按钮。顶部只有拖动条和右上角
 *  × 关闭；内容自己带页签/标题。拖动条上下拖跟手改变高度，松手
 *  只吸附半屏 52 / 全屏 100 两段，拖到很低关闭；轻点拖动条在
 *  这两段之间切换。 */
export function VillaSheet({label,header,height,onHeight,onClose,children,contentClassName,swipeToClose=true}:{label:string;header?:ReactNode;height:SheetHeight;onHeight:(h:SheetHeight)=>void;onClose:()=>void;children:ReactNode;contentClassName?:string;swipeToClose?:boolean}){
  const drag=useRef<{id:number;y:number;start:SheetHeight}|null>(null),touch=useRef<{y:number;x:number}|null>(null),content=useRef<HTMLDivElement>(null);
  const [live,setLive]=useState<SheetHeight|null>(null);
  const {overlay,layout,kbUp,dragSpace,view}=useViewport((live ?? height)/100,onClose);
  const sheetLifted = !!view?.mobile;
  const isChat = !!contentClassName?.includes("villa-chat");
  function finish(e:{pointerId:number;clientY:number}){
    const d=drag.current;drag.current=null;setLive(null);
    if(d?.id!==e.pointerId)return;
    const dy=e.clientY-d.y;
    if(Math.abs(dy)<9){onHeight(height>=95?52:100);return;}
    const next=snapSheet(sheetDragHeight(d.start,dy,dragSpace));
    if(next===null)onClose();else onHeight(next);
  }
  return <div ref={overlay} className={"villa-sheet-overlay"+(kbUp?" villa-sheet-keyboard":"")} role="dialog" aria-modal="true" aria-label={label}>
    <button type="button" className="villa-sheet-backdrop" aria-label="收起抽屉，回到房子" onClick={onClose}/>
    <section className={"villa-sheet"+(sheetLifted?" villa-sheet-floating":"")+(isChat?" villa-sheet-chat":"")+(live!==null||kbUp?" villa-sheet-dragging":"")}
      style={layout ? { height: layout.height, bottom: layout.bottom, maxHeight: layout.available } : {height: height+"dvh"}}>
      <div className="villa-sheet-top">
        <button type="button" className="villa-sheet-handle" disabled={kbUp} aria-label="上下拖动调节面板大小，轻点切换半屏全屏"
          onPointerDown={e=>{if(!e.isPrimary||kbUp)return;drag.current={id:e.pointerId,y:e.clientY,start:height};e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerMove={e=>{const d=drag.current;if(d?.id!==e.pointerId)return;setLive(sheetDragHeight(d.start,e.clientY-d.y,dragSpace));}}
          onPointerUp={finish}
          onPointerCancel={()=>{drag.current=null;setLive(null);}} onClick={e=>{if(e.detail===0)onHeight(height>=95?52:100);}}><span/></button>
        <div className="villa-sheet-headrow">
          <div className="villa-sheet-header">{header}</div>
          <button type="button" className="villa-sheet-close" aria-label="关闭抽屉" onClick={onClose}>×</button>
        </div>
      </div>
      <div ref={content} className={"villa-sheet-content"+(contentClassName?" "+contentClassName:"")} onTouchStart={e=>{const t=e.touches[0];touch.current=swipeToClose&&e.touches.length===1&&t&&(content.current?.scrollTop??0)<=0?{x:t.clientX,y:t.clientY}:null;}} onTouchMove={e=>{if(e.touches.length!==1)touch.current=null;}} onTouchEnd={e=>{const a=touch.current;touch.current=null;const t=e.changedTouches[0];if(a&&t&&Math.abs(t.clientX-a.x)<40&&t.clientY-a.y>72&&(content.current?.scrollTop??0)<=0)onClose();}} onTouchCancel={()=>{touch.current=null;}}>
        {children}
      </div>
    </section>
  </div>;
}
