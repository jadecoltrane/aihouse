// Shared linear lighting gain for the Lambert grass inside and outside the fence.
// Night grass dims toward blue-green (Jade 2026-12-20) instead of a flat
// saturated green; warm pools come from the garden/path lamp glows on top.
// 2026-12-21 scheme: far grass goes cooler/darker still so the warm
// window-light pools near the house read against it (near warm, far
// cold blue) instead of one flat green sheet.
export const ISLAND_GRASS=0xb0cea0;
export const GRASS_PHASE_GAIN={
  morning:[.97,.97,.97],day:[1,1,1],dusk:[.84,.86,.86],night:[.42,.64,.68],
} as const;
