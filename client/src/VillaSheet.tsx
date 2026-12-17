import { useEffect, useRef, useState, type ReactNode } from "react";
import { sheetDragHeight, snapSheet, type SheetHeight } from "./villaInteraction";
/** 抽屉外壳：没有大标题、没有 ^ 展开按钮。顶部只有拖动条和右上角
 *  × 关闭；内容自己带页签/标题。拖动条上下拖跟手改变高度，松手
 *  只吸附半屏 52 / 全屏 88 两段，拖到很低关闭；轻点拖动条在
 *  这两段之间切换。 */
export function VillaSheet({label,header,height,onHeight,onClose,children,contentClassName,swipeToClose=true}:{label:string;header?:ReactNode;height:SheetHeight;onHeight:(h:SheetHeight)=>void;onClose:()=>void;children:ReactNode;contentClassName?:string;swipeToClose?:boolean}){
  const drag=useRef<{id:number;y:number;start:SheetHeight}|null>(null),touch=useRef<{y:number;x:number}|null>(null),content=useRef<HTMLDivElement>(null);
  const [live,setLive]=useState<SheetHeight|null>(null);
  // 键盘动画期间连续跟随 visualViewport，不做「键盘开/关」二值翻转：
  // 旧版缩过 80px 阈值才整块跳成占满视口、失焦又立刻复位，键盘
  // 还在动画中抽屉先跳走，输入框和消息挤在一起闪（主人录屏）。
  // 现在 overlay fixed 盖满布局视口，键盘时整层不透明（键盘上方
  // 透明区不再透出别墅场景）；抽屉键盘时填满可视高、底边按 inset
  // 钉键盘上沿：键盘升起时可视高连续变矮，顶边平滑上移；键盘落下
  // 同理连续恢复，失焦不做任何复位。基线只在未聚焦且视口回到
  // 全高时更新（键盘下落途中不许把基线改矮）；宽度变化（旋转）
  // 时重置基线。Safari 只缩 visualViewport、原生壳直接缩布局
  // 视口，两种都由同一矩形覆盖。
  const [view,setView]=useState<{height:number;full:number;inset:number}|null>(null);
  const baseline=useRef(0),baseWidth=useRef(0),focusedRef=useRef(false);
  useEffect(()=>{
    const vv=window.visualViewport;if(!vv)return;
    let raf=0;
    const sync=()=>{
      cancelAnimationFrame(raf);
      raf=requestAnimationFrame(()=>{
        if(baseWidth.current!==window.innerWidth){baseWidth.current=window.innerWidth;baseline.current=vv.height;}
        if(!focusedRef.current&&vv.height>=baseline.current-2)baseline.current=vv.height;
        // inset = 键盘占掉的布局高度：Safari 不缩布局视口时为键盘高，
        // 原生壳已缩布局时约 0。overlay 本身 fixed 盖满布局视口且
        // 键盘时不透明，键盘上方那截透明区透出来的是奶油底、不是场景。
        const next={height:vv.height,full:Math.max(baseline.current,vv.height),inset:Math.max(0,window.innerHeight-vv.height-vv.offsetTop)};
        setView(prev=>prev&&Math.abs(prev.inset-next.inset)<0.5&&Math.abs(prev.height-next.height)<0.5&&prev.full===next.full?prev:next);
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
    if(Math.abs(dy)<9){onHeight(height>=70?52:88);return;}
    const next=snapSheet(sheetDragHeight(d.start,dy,window.innerHeight));
    if(next===null)onClose();else onHeight(next);
  }
  // 视口一开始变矮就关掉高度过渡并全程跟手，避免动画中途才切换
  // 过渡状态造成追赶式跳动；这个类只管过渡，不改圆角/留白。
  const kbUp=!!view&&view.full-view.height>2;
  // 键盘拉起时抽屉填满整个可视区（不再按期望百分比缩一截，底下
  // 露场景就是这么来的），底边用 inset 钉在键盘上沿。
  const sheetH=view?(kbUp?view.height:Math.min((live??height)/100*view.full,view.height))+"px":(live??height)+"dvh";
  // 所有面板（工作台、群聊、私聊、成员与屋规）在手机上统一整块抬到
  // Muse 系统 Tab 栏上方：Tab 栏是宿主悬浮层，贴底会盖住最后一行、
  // 输入框和发送按钮（主人截图）。无键盘时底边 = Tab 栏高 + 安全区；
  // 键盘拉起时键盘盖住 Tab 栏，底边取 max(键盘 inset, 抬升量)：键盘
  // 未升过抬升量前抽屉不动，升过后照旧钉键盘上沿，连续单调、不跳
  // 不闪（不回退键盘跟随）。键盘途中高度相应扣掉 bottom 超出 inset
  // 的部分，顶边始终对齐可视区顶部，拖动手柄不被推出画面。
  const isChat=!!contentClassName?.includes("villa-chat");
  const sheetLifted=typeof window!=="undefined"&&window.innerWidth<=820;
  const LIFT="calc(72px + env(safe-area-inset-bottom, 0px))";
  const liftedBottom=kbUp&&view?`max(${view.inset}px, ${LIFT})`:LIFT;
  const liftedHeight=kbUp&&view?`calc(${view.height+view.inset}px - max(${view.inset}px, ${LIFT}))`:sheetH;
  const liftedMaxHeight=view?`calc(${view.height}px - 72px - env(safe-area-inset-bottom, 0px))`:undefined;
  return <div className={"villa-sheet-overlay"+(kbUp?" villa-sheet-keyboard":"")} role="dialog" aria-modal="true" aria-label={label}
    onFocus={e=>{if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement)focusedRef.current=true;}}
    onBlur={e=>{if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement)focusedRef.current=false;}}>
    <button type="button" className="villa-sheet-backdrop" aria-label="收起抽屉，回到房子" onClick={onClose}/>
    <section className={"villa-sheet villa-sheet-floating"+(isChat?" villa-sheet-chat":"")+(live!==null||kbUp?" villa-sheet-dragging":"")} style={sheetLifted?{height:liftedHeight,maxHeight:kbUp&&view?view.height+"px":liftedMaxHeight,bottom:liftedBottom}:{height:sheetH,maxHeight:view?view.height+"px":undefined,bottom:kbUp&&view?view.inset+"px":undefined}}>
      <div className="villa-sheet-top">
        <button type="button" className="villa-sheet-handle" aria-label="上下拖动调节面板大小，轻点切换半屏全屏"
          onPointerDown={e=>{if(!e.isPrimary)return;drag.current={id:e.pointerId,y:e.clientY,start:height};e.currentTarget.setPointerCapture(e.pointerId);}}
          onPointerMove={e=>{const d=drag.current;if(d?.id!==e.pointerId)return;setLive(sheetDragHeight(d.start,e.clientY-d.y,window.innerHeight));}}
          onPointerUp={finish}
          onPointerCancel={()=>{drag.current=null;setLive(null);}} onClick={e=>{if(e.detail===0)onHeight(height>=70?52:88);}}><span/></button>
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
