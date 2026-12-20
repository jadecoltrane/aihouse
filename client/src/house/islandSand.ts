import * as T from "three";

// One sand for every beach on the island (Jade 2026-12-20): the main
// shore, the peninsula and the bay-wheel island all paint from these two
// endpoints, so no stretch reads yellower or whiter than another. Wet
// sand is the same hue deepened, reached only by a smooth gradient at
// the waterline — never a separate patch or band.
export const ISLAND_SAND=0xf3e3c0;
export const ISLAND_SAND_WET=0xe7cc9e;

const smooth=(n:number)=>{const x=T.MathUtils.clamp(n,0,1);return x*x*(3-2*x);};

/** Sand colour at normalised shore distance u (1 = waterline). */
export function islandSandColor(u:number):T.Color{
  return new T.Color(ISLAND_SAND).lerp(new T.Color(ISLAND_SAND_WET),smooth((u-.955)/.045));
}
