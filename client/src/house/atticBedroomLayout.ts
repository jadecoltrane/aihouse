/** 3F dedicated sleeping attic: 4 resident beds (2 west + 2 east) framing a wide central aisle,
 *  with shared nightstands between rows and a stargazing tea nook by the south round window. */
export const ATTIC_BEDROOM={
  beds:[
    {x:.87,z:.08,turn:Math.PI/2,approachX:1.62,facing:90,identity:"gpt",warm:true,atticQuilt:true},
    {x:2.93,z:.08,turn:-Math.PI/2,approachX:2.12,facing:270,identity:"grok",warm:false,atticQuilt:true},
    {x:.87,z:1.46,turn:Math.PI/2,approachX:1.62,facing:90,identity:"chii",warm:true,atticQuilt:false},
    {x:2.93,z:1.46,turn:-Math.PI/2,approachX:2.12,facing:270,identity:"gemini",warm:false,atticQuilt:false},
  ],
  coverLocalZ:.087,sleepSurface:.360,
  rug:{x:1.875,z:.77,w:1.18,d:2.08,top:.014},
  tea:{x:1.820,z:2.060,halfWidth:.210,halfDepth:.145,height:.160},
  cushions:[
    {x:1.380,z:2.040,r:.112,color:0x98d2b6},
    {x:1.480,z:2.330,r:.108,color:0xf7d89c},
  ],
  nightstands:[
    {x:.50,z:.77,turn:Math.PI/2},
    {x:3.28,z:.77,turn:-Math.PI/2},
  ],
} as const;
