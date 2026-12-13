/** The teatime cluster leaves a .48H route round its east side; sleep roots stay put. */
export const ATTIC_BEDROOM={
  beds:[
    {x:.87,z:.60,turn:Math.PI/2,approachX:1.62,facing:90,identity:"gpt",warm:true},
    {x:2.93,z:.60,turn:-Math.PI/2,approachX:2.18,facing:270,identity:"grok",warm:false},
  ],
  coverLocalZ:.087,sleepSurface:.360,
  rug:{x:1.875,z:.84,top:.014},
  tea:{x:1.750,z:1.440,halfWidth:.220,halfDepth:.155,height:.160},
  cushions:[
    {x:1.328,z:1.312,r:.117,color:0xeeabba},
    {x:1.390,z:1.705,r:.119,color:0xf1d997},
    {x:1.830,z:1.720,r:.116,color:0xb4d7cc},
  ],
  wardrobe:{x:3.305,z:1.940,w:.63,d:.29,h:.77,turn:-Math.PI/2},
  nightstands:[
    {x:.52,z:1.24,turn:Math.PI/2},
    {x:3.28,z:1.24,turn:-Math.PI/2},
  ],
} as const;
