/** Limit the opening curtain even if one or more immutable assets stall. */
export const OPENING_ACTOR_MAX_WAIT_MS=1750;
export const OPENING_ACTOR_DISSOLVE_SECONDS=.22;

export function canRevealVilla(now:number,started:number,models:number,total:number){
  return models===total || now-started>=OPENING_ACTOR_MAX_WAIT_MS;
}

/** Equal seed on proxy and model: complementary discard masks, no transparency sorting. */
export function advanceActorReveal(progress:number,seconds:number,motionReduced:boolean,visible:boolean){
  return motionReduced||!visible ? 1 : Math.min(1,progress+Math.max(0,seconds)/OPENING_ACTOR_DISSOLVE_SECONDS);
}
