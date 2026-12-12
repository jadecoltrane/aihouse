import type {Member} from "./team";
export const DISPLAY_SEATS:ReadonlyArray<{id:string;ids:readonly string[];name?:string}> = [
  {id:"chii",ids:["chii"]},
  {id:"gemini",ids:["gemini"]},
  {id:"grok",ids:["grok"]},
  {id:"gpt",ids:["gpt-chat","gpt-astra"],name:"GPT"},
];
// Display only. Never pass synthetic seat ID into mutation or persistent data.
export function displaySeats(members:Member[]){
  return DISPLAY_SEATS.flatMap(seat=>{
    const rows=seat.ids.flatMap(id=>members.filter(m=>m.id===id));
    const first=rows[0];if(!first)return [];
    if(seat.id!=="gpt")return [first];
    const working=rows.filter(m=>m.status==="working");
    return [{...first,id:"gpt",name:"GPT",status:working.length?"working" as const:"idle" as const,activity:working.length?"self" as const:null,task:working.map(m=>m.task).filter(Boolean).join(" / ")}];
  });
}
export function defaultGptTarget(members:Member[]){
  const chat=members.find(m=>m.id==="gpt-chat"),astra=members.find(m=>m.id==="gpt-astra");
  return chat?.status==="idle"?chat:astra?.status==="idle"?astra:chat??astra??null;
}
