import { useEffect, useRef, useState, type ReactNode } from "react";
import { sheetDragHeight, snapSheet, type SheetHeight } from "./villaInteraction";
/** 抽屉外壳：没有大标题、没有 ^ 展开按钮。顶部只有拖动条和右上角
 *  × 关闭；内容自己带页签/标题。拖动条上下拖跟手改变高度，松手
 *  吸附半屏 45 / 常用 70 / 全屏 88，拖到很低关闭；轻点拖动条在
 *  70 与 88 之间切换。 */
export function VillaSheet({label,header,height,onHeight,onClose,children,contentClassName,swipeToClose=true}:{label:string;header?:ReactNode;height:SheetHeight;onHeight:(h:SheetHeight)=>void;onClose:()=>void;children:ReactNode;contentClassName?:string;swipeToClose?:boolean}){
  const drag=useRef<{id:number;y:number;start:SheetHeight}|null>(null),touch=useRef<{y:number;x:number}|null>(null),content=useRef<HTMLDivElement>(null);
  const [live,setLive]=useState<SheetHeight|null>(null);
  // 键盘拉起时 iOS 不缩布局视口（dvh 不变），只缩 visualViewport 并
  // 把页面上推：抽屉若还按 dvh 锚底，输入框会被顶到半空、下面留一大
  // 片空白，看起来像整页被拉伸。这里让抽屉外壳跟住 visualViewport，
  // 底边贴键盘上沿，输入框正好坐在键盘上方；键盘收起恢复 dvh。
  const [kb,setKb]=useState<{top:number;height:number}|null>(null);
  useEffect(()=>{
    const vv=window.visualViewport;if(!vv)return;
    const sync=()=>{
      const covered=window.innerHeight-vv.height-vv.offsetTop;
      setKb(covered>80?{top:vv.offsetTop,height:vv.height}:null);
    };
    sync();
    vv.addEventListener("resize",sync);vv.addEventListener("scroll",sync);
    return()=>{vv.removeEventListener("resize",sync);vv.removeEventListener("scroll",sync);};
  },[]);
  const latest=useRef(onClose);latest.current=onClose;
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.stopPropagation();latest.current();}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[]);
  function finish(e:{pointerId:number;clientY:number}){
    const d=drag.current;drag.current=null;setLive(null);
    if(d?.id!==e.pointerId)return;
    const dy=e.clientY-d.y;
    if(Math.abs(dy)<9){onHeight(height>=80?70:88);return;}
    const next=snapSheet(sheetDragHeight(d.start,dy,window.innerHeight));
    if(next===null)onClose();else onHeight(next);
  }
  const sheetH=kb?Math.min((live??height)/100*window.innerHeight,kb.height-10)+"px":(live??height)+"dvh";
  return <div className={"villa-sheet-overlay"+(kb?" villa-sheet-keyboard":"")} role="dialog" aria-modal="true" aria-label={label}
    style={kb?{top:kb.top,height:kb.height,bottom:"auto"}:undefined}>
    <button type="button" className="villa-sheet-backdrop" aria-label="收起抽屉，回到房子" onClick={onClose}/>
    <section className={"villa-sheet"+(live!==null||kb?" villa-sheet-dragging":"")} style={{height:sheetH,maxHeight:kb?kb.height-10+"px":undefined}}>
      <div className="villa-sheet-top">
        <button type="button" className="villa-sheet-handle" aria-label="上下拖动调节面板大小，轻点切换半屏全屏"
          onPointerDown={e=>{if(!e.isPrimary)return;drag.current={id:e.pointerId,y:e.clientY,start:height};e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerMove={e=>{const d=drag.current;if(d?.id!==e.pointerId)return;setLive(sheetDragHeight(d.start,e.clientY-d.y,window.innerHeight));}}
          onPointerUp={finish}
          onPointerCancel={()=>{drag.current=null;setLive(null);}} onClick={e=>{if(e.detail===0)onHeight(height>=80?70:88);}}><span/></button>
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
