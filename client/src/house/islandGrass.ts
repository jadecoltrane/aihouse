// Shared linear lighting gain for the Lambert grass inside and outside the fence.
// Night grass dims toward blue-green (Jade 2026-12-20) instead of a flat
// saturated green; warm pools come from the garden/path lamp glows on top.
export const ISLAND_GRASS=0xb0cea0;
export const GRASS_PHASE_GAIN={
  morning:[.97,.97,.97],day:[1,1,1],dusk:[.84,.86,.86],night:[.55,.72,.78],
} as const;
