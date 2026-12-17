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
export function WaitLine({waiting,since}:{waiting:boolean;since:string}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{setNow(Date.now());if(!waiting)return;const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t);},[waiting,since]);
 if(!waiting)return null;
 const seconds=Math.max(0,(now-Date.parse(since))/1000);
 return <ChatMessage member="chii">{seconds<30?"我来安排，稍等一下。":seconds<120?"大家还在整理，先喝口茶。":"等得有点久了，我帮你留意着。"}</ChatMessage>;
}
// Count server-visible messages only. Never infer or reveal sealed text.
export function ChatThread({id,count,children}:{id:string;count:number;children:ReactNode}){
 const [unread,setUnread]=useState(()=>{try{const old=localStorage.getItem("villa-chat-seen:"+id);return old===null?0:Math.max(0,count-Number(old));}catch{return 0;}});
 const end=useRef<HTMLDivElement>(null);
 useEffect(()=>{try{localStorage.setItem("villa-chat-seen:"+id,String(count));}catch{}},[id,count]);
 return <div className="villa-chat-thread">{unread>0&&<button className="villa-chat-unread" onClick={()=>{setUnread(0);end.current?.scrollIntoView({block:"end",behavior:"smooth"});}}>刚才有 {unread} 条新发言 · 看看</button>}{children}<div ref={end}/></div>;
}
export function useReveal(blind:boolean){
 const previous=useRef(blind);
 const [reveal,setReveal]=useState(false);
 useEffect(()=>{if(previous.current&&!blind)setReveal(true);if(blind)setReveal(false);previous.current=blind;},[blind]);
 return reveal;
}
