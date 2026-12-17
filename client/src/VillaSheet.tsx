import { useEffect, useRef, useState, type ReactNode } from "react";
import { sheetDragHeight, snapSheet, type SheetHeight } from "./villaInteraction";
/** 抽屉外壳：没有大标题、没有 ^ 展开按钮。顶部只有拖动条和右上角
 *  × 关闭；内容自己带页签/标题。拖动条上下拖跟手改变高度，松手
 *  吸附半屏 45 / 常用 70 / 全屏 88，拖到很低关闭；轻点拖动条在
 *  70 与 88 之间切换。 */
export function VillaSheet({label,header,height,onHeight,onClose,children,contentClassName,swipeToClose=true}:{label:string;header?:ReactNode;height:SheetHeight;onHeight:(h:SheetHeight)=>void;onClose:()=>void;children:ReactNode;contentClassName?:string;swipeToClose?:boolean}){
  const drag=useRef<{id:number;y:number;start:SheetHeight}|null>(null),touch=useRef<{y:number;x:number}|null>(null),content=useRef<HTMLDivElement>(null);
  const [live,setLive]=useState<SheetHeight|null>(null);
  // 键盘动画期间连续跟随 visualViewport，不做「键盘开/关」二值翻转：
  // 旧版缩过 80px 阈值才整块跳成占满视口、失焦又立刻复位，键盘
  // 还在动画中抽屉先跳走，输入框和消息挤在一起闪（主人录屏）。
  // 现在 overlay 始终贴 visualViewport 矩形，抽屉高度取
  // min(期望高度% × 无键盘基线高, 当前可视高)：键盘升起时可视高
  // 连续变矮，抽屉底边一路贴键盘上沿、顶边平滑上移；键盘落下
  // 同理连续恢复，失焦不做任何复位。基线只在未聚焦且视口回到
  // 全高时更新（键盘下落途中不许把基线改矮）；宽度变化（旋转）
  // 时重置基线。Safari 只缩 visualViewport、原生壳直接缩布局
  // 视口，两种都由同一矩形覆盖。
  const [view,setView]=useState<{top:number;height:number;full:number}|null>(null);
  const baseline=useRef(0),baseWidth=useRef(0),focusedRef=useRef(false);
  useEffect(()=>{
    const vv=window.visualViewport;if(!vv)return;
    let raf=0;
    const sync=()=>{
      cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>{
        if(baseWidth.current!==window.innerWidth){baseWidth.current=window.innerWidth;baseline.current=vv.height;}
        if(!focusedRef.current&&vv.height>=baseline.current-2)baseline.current=vv.height;
        const next={top:vv.offsetTop,height:vv.height,full:Math.max(baseline.current,vv.height)};
        setView(prev=>prev&&Math.abs(prev.top-next.top)<0.5&&Math.abs(prev.height-next.height)<0.5&&prev.full===next.full?prev:next);
      });
    };
    sync();
    vv.addEventListener("resize",sync);vv.addEventListener("scroll",sync);
    window.addEventListener("resize",sync);
    return()=>{cancelAnimationFrame(raf);vv.removeEventListener("resize",sync);vv.removeEventListener("scroll",sync);window.removeEventListener("resize",sync);};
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
  // 视口一开始变矮就关掉高度过渡并全程跟手，避免动画中途才切换
  // 过渡状态造成追赶式跳动；这个类只管过渡，不改圆角/留白。
  const kbUp=!!view&&view.full-view.height>2;
  const sheetH=view?Math.min((live??height)/100*view.full,view.height)+"px":(live??height)+"dvh";
  return <div className={"villa-sheet-overlay"+(kbUp?" villa-sheet-keyboard":"")} role="dialog" aria-modal="true" aria-label={label}
    style={view?{top:view.top,height:view.height,bottom:"auto"}:undefined}
    onFocus={e=>{if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement)focusedRef.current=true;}}
    onBlur={e=>{if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement)focusedRef.current=false;}}>
    <button type="button" className="villa-sheet-backdrop" aria-label="收起抽屉，回到房子" onClick={onClose}/>
    <section className={"villa-sheet"+(live!==null||kbUp?" villa-sheet-dragging":"")} style={{height:sheetH,maxHeight:view?view.height+"px":undefined}}>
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
