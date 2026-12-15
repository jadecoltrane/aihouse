// Shared linear lighting gain for the Lambert grass inside and outside the fence.
export const ISLAND_GRASS=0xb0cea0;
export const GRASS_PHASE_GAIN={
  morning:[.97,.97,.97],day:[1,1,1],dusk:[.84,.86,.86],night:[.50,.58,.55],
} as const;
