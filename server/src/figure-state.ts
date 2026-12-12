export function sharedGptFigure(members:{id:string;status:string;activity?:string|null}[]){
  const gpts=members.filter(m=>m.id==="gpt-chat"||m.id==="gpt-astra");
  const active=gpts.filter(m=>m.status==="working");
  return {figure:"codex" as const, destination:active.length?"desk" as const:"idle" as const, activity:active.some(m=>m.activity==="self")?"self" as const:active.length?"delegated" as const:null,activeMembers:active.map(m=>m.id)};
}
