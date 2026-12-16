import {useEffect,useRef,type ReactNode} from "react";
import {dragSheet,type SheetHeight} from "./villaInteraction";
/** 抽屉外壳：没有大标题、没有 ^ 展开按钮。顶部只有拖动条和右上角
 *  × 关闭；内容自己带页签/标题。向上拖可升到 88（长文），向下拖
 *  或点 × 关闭。 */
export function VillaSheet({label,header,height,onHeight,onClose,children}:{label:string;header?:ReactNode;height:SheetHeight;onHeight:(h:SheetHeight)=>void;onClose:()=>void;children:ReactNode}){
  const drag=useRef<{id:number;y:number}|null>(null),touch=useRef<{y:number;x:number}|null>(null),content=useRef<HTMLDivElement>(null);
  const latest=useRef(onClose);latest.current=onClose;
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();latest.current();}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[]);
  function resize(delta:number){const next=dragSheet(height,delta);if(next===null)onClose();else onHeight(next);}
  return <div className="villa-sheet-overlay" role="dialog" aria-modal="true" aria-label={label}>
    <button type="button" className="villa-sheet-backdrop" aria-label="收起抽屉，回到房子" onClick={onClose}/>
    <section className="villa-sheet" style={{height:height+"dvh"}}>
      <div className="villa-sheet-top">
        <button type="button" className="villa-sheet-handle" aria-label="向上拖动展开，向下拖动或点击关闭"
          onPointerDown={e=>{if(!e.isPrimary)return;drag.current={id:e.pointerId,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerUp={e=>{const d=drag.current;drag.current=null;if(d?.id!==e.pointerId)return;const dy=e.clientY-d.y;if(Math.abs(dy)<9)onClose();else resize(dy);}}
          onPointerCancel={()=>{drag.current=null;}} onClick={e=>{if(e.detail===0)onClose();}}><span/></button>
        <div className="villa-sheet-headrow">
          <div className="villa-sheet-header">{header}</div>
          <button type="button" className="villa-sheet-close" aria-label="关闭抽屉" onClick={onClose}>×</button>
        </div>
      </div>
      <div ref={content} className="villa-sheet-content" onTouchStart={e=>{const t=e.touches[0];touch.current=e.touches.length===1&&t&&(content.current?.scrollTop??0)<=0?{x:t.clientX,y:t.clientY}:null;}} onTouchMove={e=>{if(e.touches.length!==1)touch.current=null;}} onTouchEnd={e=>{const a=touch.current;touch.current=null;const t=e.changedTouches[0];if(a&&t&&Math.abs(t.clientX-a.x)<40&&t.clientY-a.y>72&&(content.current?.scrollTop??0)<=0)onClose();}} onTouchCancel={()=>{touch.current=null;}}>
        {children}
      </div>
    </section>
  </div>;
}
