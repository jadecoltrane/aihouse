import type {Member} from "./team";
export const DISPLAY_SEATS:ReadonlyArray<{id:string;ids:readonly string[];name?:string}> = [
  {id:"chii",ids:["chii"],name:"小叽"},
  {id:"gemini",ids:["gemini"],name:"Gemini"},
  {id:"grok",ids:["grok"],name:"Grok"},
  {id:"gpt",ids:["gpt-chat","gpt-astra"],name:"GPT"},
];
// Display only. Never pass synthetic seat ID into mutation or persistent data.
export function displayMemberName(name: string) {
  const value = name.trim();
  if (/^claude$/i.test(value)) return "已退出成员";
  return /^(?:gpt(?:[- ](?:chat|astra)(?:\s*[·:].*)?)?|(?:旧 )?codex|旧 GPT)$/i.test(value) ? "GPT" : name;
}
export function displaySeats(members:Member[]): Member[]{
  return DISPLAY_SEATS.flatMap(seat=>{
    const rows=seat.ids.flatMap(id=>members.filter(m=>m.id===id));
    const first=rows[0];if(!first)return [];
    if(seat.id!=="gpt")return [{...first,id:seat.id,name:seat.name??first.name}];
    const working=rows.filter(m=>m.status==="working");
    // One person, several internal activity sources. Keep "working" until
    // every source is idle; report actual self/delegated activity and a time
    // drawn from the active source(s), not whichever backend happens to be first.
    const updated = (working.length ? working : rows).map(m=>m.updated_at).sort();
    return [{
      ...first, id:"gpt", name:seat.name??"GPT", role:"温柔务实的伙伴",
      status:working.length?"working":"idle",
      activity:working.length?(working.some(m=>m.activity!=="delegated")?"self":"delegated"):null,
      task:[...new Set(working.map(m=>m.task).filter(Boolean))].join(" / "),
      updated_at:(working.length ? updated[0] : updated.at(-1)) ?? first.updated_at,
    }];
  });
}
export function defaultGptTarget(members:Member[]){
  const chat=members.find(m=>m.id==="gpt-chat"),astra=members.find(m=>m.id==="gpt-astra");
  return chat?.status==="idle"?chat:astra?.status==="idle"?astra:chat??astra??null;
}
