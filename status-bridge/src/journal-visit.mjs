// One optional public CLI visit, unlocked only by successful opinion submission.
// The original room service remains the authority for all quotas/cooldown.
export function createJournalVisitGate({ticket,projectId,enabled}={}){
  let phase=ticket?"waiting":"unrestricted";
  let running=null;
  const order={room_context:"context",room_read:"read",room_post:"finish",room_pass:"finish"};
  return {
    opinionCommitted(){if(phase==="waiting"&&enabled&&/^P-[0-9a-f]{12}$/.test(projectId??""))phase="context";},
    begin(tool){
      if(phase==="unrestricted"||!Object.hasOwn(order,tool))return false;
      if(running||order[tool]!==phase)throw Error("journal visit not available for this dispatched task");
      running=tool;return true;
    },
    finish(ok){
      if(!running)return;
      phase=!ok?"done":running==="room_context"?"read":running==="room_read"?"finish":"done";
      running=null;
    }
  };
}
