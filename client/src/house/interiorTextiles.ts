import * as T from "three";

const textiles = {
  living:  { ground:"#ecdbcf", line:"#c7a79d", hues:["#b98195","#9aab91","#c6a68d"], pattern:"floral" },
  study:   { ground:"#a5ad9b", line:"#798a78", hues:["#c9cbbb","#819781"], pattern:"striped" },
  chii:    { ground:"#e7bac9", line:"#c68fa3", hues:["#e9d9ca","#aa8a9a","#988b78"], pattern:"floral" },
  gemini:  { ground:"#b4bfbd", line:"#8eaaa9", hues:["#d7cbb6","#93adae"], pattern:"checked" },
  gpt:     { ground:"#e4d2c9", line:"#bcaaa0", hues:["#b9a797","#dcd1c5"], pattern:"striped" },
  grok:    { ground:"#b7a2af", line:"#917c8d", hues:["#d2bcca","#9d8195"], pattern:"diamond" },
  entry:   { ground:"#b7a693", line:"#94856c", hues:["#d5c3aa","#a4957c"], pattern:"striped" },
  sunroom: { ground:"#a6ac93", line:"#8d9981", hues:["#bec2ac","#b59c97","#d0bca2"], pattern:"floral" },
  tea:     { ground:"#c5b9a4", line:"#a1988c", hues:["#d5c9b5","#aca493"], pattern:"diamond" },
  attic:   { ground:"#b5a5aa", line:"#9a828b", hues:["#a28f9d","#ccbcc1"], pattern:"checked" },
  workroom: { ground:"#fcf2e2", line:"#dec49a", hues:[], pattern:"cream-plush" },
  twin: { ground:"#f1e6d9", line:"#cfb6aa", hues:["#d59fac","#96a99e","#c7ad8e"], pattern:"floral" },
  terrace_lounge: { ground:"#fbf1e3", line:"#e0cbb0", hues:["#f8ead9","#e6d4bc"], pattern:"plainRound" },
} as const;

export type RugPattern = keyof typeof textiles;
const keys = Object.keys(textiles) as RugPattern[];
const size=256, across=4, pad=7;

function rng(seed:number){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}

export function createRugAtlas(){
  const canvas=typeof document==="undefined"?undefined:document.createElement("canvas");
  if(canvas){
    canvas.width=canvas.height=size*across;
    const g=canvas.getContext("2d")!;
    for(const [i,key] of keys.entries()){
      const s=textiles[key], random=rng(i+8952);
      g.save();g.translate((i%across)*size,Math.floor(i/across)*size);
      g.fillStyle=s.ground;g.fillRect(0,0,size,size);
      if(s.pattern==="cream-plush"){
        // Very fine, varied pile and one pale-gold stitched edge within the existing atlas.
        for(let thread=0;thread<3400;thread++){
          g.fillStyle=random()<.5?"rgba(143,105,64,.055)":"rgba(255,255,255,.27)";
          g.fillRect(7+random()*242,7+random()*242,.45+random()*1.1,.65+random()*1.25);
        }
        g.strokeStyle=s.line;g.lineWidth=1.25;g.strokeRect(10,10,236,236);
      }else if(s.pattern==="plainRound"){
        for(const r of [114,117]){
          g.strokeStyle=r===114?s.hues[1]:s.line;g.lineWidth=r===114?1:2;
          g.beginPath();g.arc(128,128,r,0,Math.PI*2);g.stroke();
        }
      }else if(s.pattern==="floral"){
        // Time-softened sprigs rather than one high-contrast pink border in every room.
        for(let row=0;row<5;row++)for(let col=0;col<5;col++){
          if((row+col)%2===1)continue;
          const x=43+col*42+(random()-.5)*7,y=45+row*41+(random()-.5)*9;
          g.save();g.translate(x,y);g.rotate((random()-.5)*1.15);
          const stem=s.hues[1]!;
          g.strokeStyle=stem;g.lineWidth=1.3;g.beginPath();g.moveTo(0,9);g.bezierCurveTo(0,4,4,-1,3,-10);g.stroke();
          for(const sign of [-1,1]){
            g.fillStyle=stem;g.beginPath();g.moveTo(0,3);g.bezierCurveTo(sign*2,-1,sign*5,-3,sign*8,-4);
            g.bezierCurveTo(sign*5,3,sign*2,4,0,3);g.fill();
          }
          g.fillStyle=s.hues[(row+col)%s.hues.length]!;
          for(let j=0;j<4;j++){const ang=j*Math.PI*.5;g.beginPath();g.arc(3+Math.cos(ang)*2.8,-10+Math.sin(ang)*2.8,2.3,0,Math.PI*2);g.fill();}
          g.restore();
        }
        g.strokeStyle=s.line;g.lineWidth=2;g.strokeRect(22,22,212,212);
      }else if(s.pattern==="striped"){
        for(let x=26;x<233;x+=14){
          g.fillStyle=s.hues[Math.floor(x/14)%2]!;g.fillRect(x,20,1.5,216);
          g.fillStyle=s.line;g.fillRect(x+3,20,2,216);
        }
        for(const y of [19,23,232,236]){g.fillStyle=s.line;g.fillRect(16,y,224,1.8);}
      }else if(s.pattern==="checked"){
        for(let y=24;y<229;y+=14)for(let x=24;x<229;x+=14){
          if((Math.floor(y/14)+Math.floor(x/14))%3!==0)continue;
          g.fillStyle=s.hues[0];g.fillRect(x,y,3,3);
          g.fillStyle=s.hues[1];g.fillRect(x+4,y+4,2,2);
        }
        g.strokeStyle=s.line;g.lineWidth=2;g.strokeRect(19,19,218,218);
      }else{
        g.strokeStyle=s.hues[1];g.lineWidth=2;
        for(let y=43;y<=219;y+=34)for(let x=47;x<=217;x+=34){
          g.beginPath();g.moveTo(x,y-7);g.lineTo(x+6,y);g.lineTo(x,y+7);g.lineTo(x-6,y);g.closePath();g.stroke();
        }
        g.strokeStyle=s.line;g.lineWidth=1.5;g.strokeRect(20,20,216,216);
      }
      // Low amplitude irregular threads soften procedural pattern and survive mobile mipmaps.
      if(s.pattern!=="cream-plush" && s.pattern!=="plainRound")for(let y=10;y<249;y+=3){
        g.fillStyle=y%2?"rgba(250,246,236,.21)":"rgba(77,59,52,.10)";
        g.fillRect(9+random()*4,y,234,1);
      }
      if(s.pattern!=="cream-plush" && s.pattern!=="plainRound")for(let x=11;x<245;x+=4){
        g.fillStyle=x%3?"rgba(249,242,233,.12)":"rgba(61,43,39,.08)";
        g.fillRect(x,11,1,233);
      }
      g.restore();
    }
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

export function rugUV(geometry:T.BufferGeometry,key:RugPattern){
  const idx = keys.indexOf(key), uv=geometry.getAttribute("uv");
  const ox=(idx%across)*size+pad, oy=(across-1-Math.floor(idx/across))*size+pad;
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,(ox+uv.getX(i)*(size-pad*2))/(size*across),(oy+uv.getY(i)*(size-pad*2))/(size*across));
  }
}

export function createLinenTexture(){
  const canvas=typeof document==="undefined"?undefined:document.createElement("canvas");
  if(canvas){
    canvas.width=canvas.height=128;
    const g=canvas.getContext("2d")!, rand=rng(21);
    g.fillStyle="#ebe5df";g.fillRect(0,0,128,128);
    for(let j=0;j<128;j+=5){
      g.fillStyle=j%3?"rgba(124,111,107,.14)":"rgba(252,244,236,.40)";
      g.fillRect(j,0,2,128);g.fillRect(0,j,128,2);
    }
    for(let j=0;j<100;j++){
      g.fillStyle=j%3?"rgba(99,84,84,.12)":"rgba(255,251,238,.29)";
      g.fillRect(rand()*128,rand()*128,2+rand()*8,1);
    }
  }
  const tex=new T.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
