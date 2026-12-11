/**
 * 阶段三 · 法式乡村微缩娃娃屋家具配色与布局常量（参考 IMG_0316 2.JPG）。
 * 原则：
 * 1. 全屋配色明亮暖润——禁止深炭灰/深黑大块体，夜晚暖光下沙发、扶手椅、书柜背板都保持柔和奶油与蜂蜜橡木质感；
 * 2. 紧贴可压矮外墙的高大柜体与挂画挂载 `userData.hideWithWall = "<wallGroupName>"`，随外墙压矮或隐藏自动同步隐藏，绝不挡室内小人；
 * 3. 所有地毯/贴面/门板与平行同向面保持 ≥ 0.026 间距（严守 check-coplanar.mjs SEP = 0.025）。
 */

export const FURNITURE_COLORS = {
  // 温暖木色系
  oakHoney: 0xd8ab74,
  oakWarm: 0xc4915a,
  walnutSoft: 0x996b45,
  creamWood: 0xf7efe2,
  vanillaWood: 0xfdf8ef,
  // 软包织物系（偏浅暖，夜景绝不发炭黑）
  linenCream: 0xf5ecdc,
  linenOat: 0xe6d6be,
  blushPink: 0xebc2cd,
  dustyRose: 0xde9aae,
  sageFabric: 0xaab998,
  butterYellow: 0xf6de9e,
  // 金属与器皿
  brassAntique: 0xd9b36c,
  copperWarm: 0xcf8258,
  ceramicCream: 0xfefaf2,
  ceramicBlue: 0xa7c2d2,
  terracotta: 0xd48e6c,
  // 绿植与书籍
  oliveLeaf: 0x7e9968,
  mintFoliage: 0x99b884,
  bookSpine1: 0xd47b82,
  bookSpine2: 0x8ea98a,
  bookSpine3: 0x8aa7bf,
  bookSpine4: 0xddb26e,
  bookSpine5: 0xc295b2,
  bookSpine6: 0xc98b68,
  // 小配件
  breadCrust: 0xd49652,
  laptopSilver: 0xd8dde4,
  screenGlow: 0xfff0d4,
  corkWarm: 0xd4ad7e,
} as const;

/** 家具分组对应的楼层名（用于 views.ts 随楼层/视角显隐）。 */
export const FURNITURE_GROUPS = [
  "furniture_1f",
  "furniture_2f",
  "furniture_3f",
  "courtyard_decor",
] as const;

export type FurnitureGroupName = (typeof FURNITURE_GROUPS)[number];
