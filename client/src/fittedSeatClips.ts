/** Explicitly fitted opening/ending for a stand-to-seat clip. This does not
 * choose seats, teleport an actor, or activate the former auto-tea runtime. */
export const GEMINI_DINING_SIT={
  member:"gemini",slot:"dining_seat_e1",chair:"salon_chair_gemini",
  model:"assets/dining-cast/v1/gemini.glb",animation:"GeminiArrival",
  expectedDuration:10.35000038,transitionDuration:1.8,
  initialChairPull:.07,finish:"SalonSeated",
} as const;

export function fittedSeatWindow(member:string,slot:string,clips:readonly {name:string;duration:number}[]){
  const fit=GEMINI_DINING_SIT;
  if(member!==fit.member||slot!==fit.slot)return undefined;
  const clip=clips.find(c=>c.name===fit.animation),idle=clips.find(c=>c.name===fit.finish);
  if(!clip||!idle||Math.abs(clip.duration-fit.expectedDuration)>.004)return undefined;
  return {clip:fit.animation,from:clip.duration-fit.transitionDuration,to:clip.duration,
    idle:fit.finish,chair:fit.chair,initialChairPull:fit.initialChairPull};
}
