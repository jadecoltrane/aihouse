import {useEffect,useRef,useState,type ReactNode} from "react";
import {MemberHead,type Figure} from "./team";
const figures:Record<string,Figure>={chii:"chick",gemini:"gemini",grok:"grok",codex:"codex",gpt:"codex","gpt-chat":"codex","gpt-astra":"codex"};
export const CHAT_NAMES:Record<string,string>={chii:"小叽",gemini:"Gemini",grok:"Grok",gpt:"GPT","gpt-chat":"GPT","gpt-astra":"GPT",jade:"Jade"};
export function ChatMessage({member,children,sealed=false,index=0,reveal=false}:{member:string;children:ReactNode;sealed?:boolean;index?:number;reveal?:boolean}){
 const figure=figures[member];
 const own=member==="jade";
 return <article className={"villa-chat-row villa-chat-member-"+member+(own?" villa-chat-row-own":" villa-chat-row-ai")+(sealed?" sealed":"")+(reveal?" reveal":"")} style={reveal?{animationDelay:Math.min(index,5)*160+"ms"}:undefined}>
   {!own&&(figure?<MemberHead figure={figure} status="idle" size={32}/>:<span className="villa-chat-initial">{(CHAT_NAMES[member]??member).slice(0,1)}</span>)}
   <div className="villa-chat-col"><small>{CHAT_NAMES[member]??member}</small><div className="villa-chat-message">{children}</div></div>
   {own&&<span className="villa-chat-initial villa-chat-initial-jade">J</span>}
 </article>;
}
// Count server-visible messages only. Never infer or reveal sealed text.
export function ChatThread({id,count,children}:{id:string;count:number;children:ReactNode}){
 const [unread,setUnread]=useState(()=>{try{const old=localStorage.getItem("villa-chat-seen:"+id);return old===null?0:Math.max(0,count-Number(old));}catch{return 0;}});
 const end=useRef<HTMLDivElement>(null);
 useEffect(()=>{try{localStorage.setItem("villa-chat-seen:"+id,String(count));}catch{}},[id,count]);
 return <div className="villa-chat-thread">{unread>0&&<button className="villa-chat-unread" onClick={()=>{setUnread(0);end.current?.scrollIntoView({block:"end",behavior:"smooth"});}}>刚才有 {unread} 条新发言 · 看看</button>}{children}<div ref={end}/></div>;
}

/** 无黄豆脸（与服务端 stripFaceEmoji 同口径）：旧消息里带
 *  的 emoji 脸在展示时也剥掉，Jade 自己的消息不动。 */
const FACE_EMOJI=/[\u{1F600}-\u{1F64F}\u{1F910}-\u{1F92F}\u{1F970}-\u{1F976}\u{1F97A}\u{1F9D0}\u{1FAE0}-\u{1FAE7}\u{2639}\u{263A}\u{FE0F}]/gu;
export function stripFaceEmoji(text:string){
 return text.replace(FACE_EMOJI,"").replace(/[ \t]{2,}/g," ").trim()||"嗯";
}

/** 打字气泡：谁在说话就显示谁的头像 + 名字 + 三个跳动的点
 *  （微信式正在输入，Jade 2026-12-21：群聊不要显示「群聊」）。
 *  发言人未定时服务端不给 typing，这里只接确定的人。 */
export function TypingBubble({member}:{member:string}){
 const figure=figures[member];
 return <article className={"villa-chat-row villa-chat-row-ai villa-chat-typing villa-chat-member-"+member}
   role="status" aria-label={(CHAT_NAMES[member]??member)+"正在输入"}>
   {figure?<MemberHead figure={figure} status="idle" size={32}/>
     :<span className="villa-chat-initial" aria-hidden="true">{(CHAT_NAMES[member]??member).slice(0,1)}</span>}
   <div className="villa-chat-col">
     <small>{CHAT_NAMES[member]??member}</small>
     <div className="villa-chat-message villa-typing-dots" aria-hidden="true"><i/><i/><i/></div>
   </div>
 </article>;
}

export type ChatMediaView=
 |{kind:"image";key:string;url?:string}
 |{kind:"voice";key:string;duration:number;url?:string}
 |{kind:"file";name:string;text:string};

// A new attempt owns playback immediately. Its predecessor can still
// have unfinished network/media promises but no longer owns UI state.
type VoiceAttempt={el:HTMLAudioElement;interrupt:()=>void};
let playingVoice:VoiceAttempt|null=null;
// 无 URL 的旧语音条点击时先同步播一帧静音解锁音频，
// 再走修复链换真源，不因异步修复丢手势上下文。
const SILENT_WAV="data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
/** 微信式语音条：点播放/再点停，波形条随播放走，右侧时长，
 *  可展开转文字。音频是服务端 AI 合成的自然语音（四人各
 *  一音色），不是浏览器机械音。
 *
 *  播放修法（Jade 2026-12-21）：播放器挂在页面里。首点
 *  闪「没播出来」再点才行，是因为旧版点开先异步取字节、
 *  取完才 play()，手势上下文已过期被浏览器拒，错误提示
 *  又抢先于重试。现在：气泡进视口就预取字节换成本地
 *  object URL 就绪；点击时在手势里同步 play()（不先
 *  await 任何东西）；首播被拒则内部自动重试（等 canplay
 *  再播、取字节换源、退回直链、服务端换新链接、坏缓存
 *  重新合成），全部失败才显示没播出来，绝不先闪错误。
 *  间歇无声（同日再报）：预取校验字节非空才缓存、切条
 *  令牌作废旧重试、旧 URL 失效走服务端修复，不静默。 */
export function VoiceBubble({media,transcript,onRepair}:{media:Extract<ChatMediaView,{kind:"voice"}>;transcript:string;
 onRepair?:(force:boolean)=>Promise<{url:string;duration:number}|null>}){
 const audio=useRef<HTMLAudioElement|null>(null);
 const wrap=useRef<HTMLSpanElement|null>(null);
 const objectUrl=useRef<string|null>(null);
 const started=useRef(false);
 const mounted=useRef(false);
 const [playing,setPlaying]=useState(false);
 const [loading,setLoading]=useState(false);
 const [failed,setFailed]=useState(false);
 const [progress,setProgress]=useState(0);
 const [showText,setShowText]=useState(false);
 const [duration,setDuration]=useState(Math.max(1,Math.round(media.duration)));
 useEffect(()=>{
   const el=audio.current;
   // Activity can hide a thread while preserving React state.
   mounted.current=true;
   setPlaying(false);setLoading(false);
   return ()=>{
     mounted.current=false;
     if(playingVoice?.el===el)playingVoice=null;
     el?.pause();
     if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}
   };
 },[]);
 const fetchBytes=async()=>{
   if(objectUrl.current)return objectUrl.current;
   if(!media.url)throw new Error("no voice url");
   const el=audio.current;
   const res=await fetch(media.url);
   if(!res.ok)throw new Error("voice fetch "+res.status);
   const blob=await res.blob();
   // 空/坏字节不缓存：缓存了坏 object URL 会每次首点都无声。
   if(blob.size<=100)throw new Error("voice blob empty");
   if(!el||!mounted.current||audio.current!==el)throw new Error("voice bubble closed");
   if(objectUrl.current)return objectUrl.current;
   objectUrl.current=URL.createObjectURL(
     blob.type?blob:new Blob([blob],{type:"audio/mpeg"}));
   return objectUrl.current;
 };
 // 预取：气泡进视口就把字节取回页面换好源，点击时媒体已
 // 就绪、同步 play 不被手势窗口卡。预取失败不提示，点击
 // 时还有直链首播 + 内部重试兜底。
 useEffect(()=>{
   const node=wrap.current;
   if(!node||!media.url||typeof IntersectionObserver==="undefined")return;
   let cancelled=false;
   const io=new IntersectionObserver(entries=>{
     if(!entries.some(e=>e.isIntersecting))return;
     io.disconnect();
     void fetchBytes().then(url=>{
       const el=audio.current;
       if(cancelled||!el||started.current||!el.paused||el.currentTime>0)return;
       el.src=url;
       el.load();
     }).catch(()=>{/* 点击时再走内部重试 */});
   },{rootMargin:"200px"});
   io.observe(node);
   return ()=>{cancelled=true;io.disconnect();};
   // eslint-disable-next-line react-hooks/exhaustive-deps
 },[media.url]);
 const waitCanPlay=(el:HTMLAudioElement)=>new Promise<void>(resolve=>{
   if(el.readyState>=3){resolve();return;}
   const done=()=>{window.clearTimeout(timer);el.removeEventListener("canplay",done);resolve();};
   const timer=window.setTimeout(done,2500);
   el.addEventListener("canplay",done,{once:true});
 });
 const recover=async(attempt:VoiceAttempt)=>{
   const {el}=attempt;
   const alive=()=>playingVoice===attempt&&audio.current===el;
   if(!alive())return;
   const trySrc=async(src:string)=>{
     if(!alive())throw new Error("superseded");
     el.src=src;
     el.load();
     await waitCanPlay(el);
     if(!alive())throw new Error("superseded");
     await el.play();
   };
   setLoading(true);
   try{
     if(el.src!==SILENT_WAV){
       try{await waitCanPlay(el);if(alive())await el.play();return;}catch{/* 下一条路 */}
     }
     if(!alive())return;
     if(media.url){
       try{await trySrc(await fetchBytes());return;}catch{/* 下一条路 */}
     }
     if(!alive())return;
     if(media.url&&el.src!==media.url){
       try{await trySrc(media.url);return;}catch{/* 下一条路 */}
     }
     // 旧 URL 失效先换新链接；仍播不出说明缓存字节坏了，
     // force 让服务端按定版音色重新合成并回写这条回复。
     for(const force of [false,true]){
       if(!onRepair||!alive())break;
       try{
         const fixed=await onRepair(force);
         if(!alive())return;
         if(!fixed)continue;
         setDuration(Math.max(1,Math.round(fixed.duration)));
         await trySrc(fixed.url);
         return;
       }catch{/* 下一条路 */}
     }
     throw new Error("voice playback failed");
   }catch{
     if(alive()){setPlaying(false);setFailed(true);}
   }finally{
     if(alive())setLoading(false);
   }
 };
 const toggle=()=>{
   const el=audio.current;
   if(!el||(!media.url&&!onRepair)||loading)return;
   if(playing){el.pause();return;}
   setFailed(false);
   const previous=playingVoice;
   const attempt:VoiceAttempt={el,interrupt:()=>{el.pause();setPlaying(false);setLoading(false);}};
   playingVoice=attempt;
   if(previous&&previous.el!==el)previous.interrupt();
   started.current=true;
   if(el.ended)el.currentTime=0;
   if(!media.url&&!objectUrl.current)el.src=SILENT_WAV;
   else if(!el.src||el.src===SILENT_WAV)el.src=objectUrl.current??media.url!;
   // 关键：play() 必须在点击手势里同步调用，前面不 await
   // 取字节/等就绪，否则手势上下文过期首点必被拒。
   let first:Promise<void>;
   try{first=Promise.resolve(el.play());}
   catch{first=Promise.reject(new Error("play rejected"));}
   if(el.src===SILENT_WAV)void first.then(()=>recover(attempt),()=>recover(attempt));
   else void first.catch(()=>recover(attempt));
 };
 const bars=[5,9,13,8,15,11,7,14,10,6,12,9,15,8,11,7,13,10,6,12];
 const lit=Math.round(progress*bars.length);
 return <span className="villa-voice-wrap" ref={wrap}>
   <audio ref={audio} src={media.url} preload="metadata" hidden
     onPlay={e=>{const el=e.currentTarget;
       if(playingVoice?.el!==el){el.pause();return;}
       if(el.src!==SILENT_WAV)setPlaying(true);
     }}
     onPause={()=>setPlaying(false)}
     onEnded={e=>{const el=e.currentTarget;setPlaying(false);setProgress(0);
       if(el.src!==SILENT_WAV&&playingVoice?.el===el){playingVoice=null;setLoading(false);}
     }}
     onTimeUpdate={e=>{const el=e.currentTarget;
       if(el.duration>0)setProgress(Math.min(1,el.currentTime/el.duration));}}
     onError={e=>{if(playingVoice?.el!==e.currentTarget)return;setPlaying(false);
       // 起播阶段的 error 不抢先提示：内部重试还没跑完。
       // 已播出一段中途断掉才是真失败，这时才明说。
       if(e.currentTarget.currentTime>0.5)setFailed(true);}}/>
   <button type="button" className={"villa-voice"+(playing?" is-playing":"")}
     style={{width:Math.min(210,96+duration*9)+"px"}}
     aria-label={(playing?"暂停":loading?"语音加载中":"播放")+"语音，"+duration+"秒"} aria-pressed={playing}
     disabled={(!media.url&&!onRepair)||loading} onClick={toggle}>
     <span className="villa-voice-icon" aria-hidden="true">{playing
       ?<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>
       :<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8v14.4c0 .9 1 1.5 1.8 1L20 13a1.2 1.2 0 0 0 0-2L8.8 3.8C8 3.3 7 3.9 7 4.8Z"/></svg>}</span>
     <span className="villa-voice-bars" aria-hidden="true">
       {bars.map((h,i)=><i key={i} style={{height:h+"px"}} className={i<lit?"is-lit":undefined}/>)}
     </span>
     <span className="villa-voice-duration">{loading?"…":duration+"″"}</span>
   </button>
   {failed&&<span className="villa-voice-error" role="alert">这条语音没播出来，再点一次试试</span>}
   <button type="button" className="villa-voice-transcript-toggle" aria-expanded={showText}
     onClick={()=>setShowText(!showText)}>{showText?"收起文字":"转文字"}</button>
   {showText&&<span className="villa-voice-transcript">{transcript}</span>}
 </span>;
}

/** 成员发的文件卡片：文件名 + 大小，点开下载真文件。 */
export function FileCard({media}:{media:Extract<ChatMediaView,{kind:"file"}>}){
 const size=new Blob([media.text]).size;
 const download=()=>{
   const url=URL.createObjectURL(new Blob([media.text],{type:"text/plain;charset=utf-8"}));
   const link=document.createElement("a");
   link.href=url;link.download=media.name;link.click();
   window.setTimeout(()=>URL.revokeObjectURL(url),60000);
 };
 return <button type="button" className="villa-file-card" onClick={download}
   aria-label={"下载文件 "+media.name}>
   <span className="villa-file-icon" aria-hidden="true">
     <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/></svg>
   </span>
   <span className="villa-file-meta"><strong>{media.name}</strong>
     <small>{size<1024?size+" B":(size/1024).toFixed(1)+" KB"} · 点开下载</small></span>
 </button>;
}
