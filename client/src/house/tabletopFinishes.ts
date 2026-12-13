import * as T from "three";

export type TopFinish = "french-ivory" | "round-marquetry" | "marquetry" | "honed-cream" | "satin-ash" | "porcelain" | "limestone" | "opal";
const ATLAS = 1024, CELL = 320, PAD = 12;
const CELLS: Record<TopFinish, readonly [number,number]> = {
  marquetry:[0,0], "honed-cream":[1,0], "satin-ash":[2,0],
  porcelain:[0,1], limestone:[1,1], opal:[2,1], "round-marquetry":[0,2], "french-ivory":[1,2],
};
const EDGE: Record<TopFinish,string> = {
  marquetry:"#b9907d", "honed-cream":"#dbd0bd", "satin-ash":"#d0b49c",
  porcelain:"#dbc9bd", limestone:"#d7c7b6", opal:"#c4c9bb", "round-marquetry":"#b9907d", "french-ivory":"#f2dfc6",
};

const fract=(seed:number)=>{
  const a=Math.imul(seed+43,1597334677);return ((a ^ a>>>16)>>>0)/4294967296;
};
function wash(g:CanvasRenderingContext2D,n:number,from:string,to:string){
  const d=g.createLinearGradient(n*.12,n*.05,n*.85,n*.9);
  d.addColorStop(0,from);d.addColorStop(1,to);
  g.fillStyle=d;g.fillRect(0,0,n,n);
}

function wood(g:CanvasRenderingContext2D,n:number,marquetry:boolean,round=false){
  if(marquetry){
    // Book-matched veneer fans towards the center seam; the runner remains a
    // separate existing mesh, and the angled grain is still visible beside it.
    wash(g,n,"#d6af98","#c9a087");
    g.fillStyle="rgba(115,62,47,.065)";
    g.fillRect(n*.48,0,n*.52,n);
    for(let i=0;i<76;i++){
      const u=fract(i*7), a=(i/76)*n;
      g.lineWidth=u>.92?1.1:.55;
      g.strokeStyle=u>.49?"rgba(110,62,49,.19)":"rgba(250,224,205,.27)";
      for(const side of [-1,1]){
        g.beginPath();g.moveTo(n*.5+side*n*.53,a-n*.24);
        g.bezierCurveTo(n*.5+side*n*.34,a-n*.12,n*.5+side*n*.12,a-n*(.07+u*.11),n*.5,a);
        g.stroke();
      }
    }
    g.strokeStyle="rgba(98,58,46,.29)";g.lineWidth=1;
    g.beginPath();g.moveTo(n*.5,0);g.lineTo(n*.5,n);g.stroke();
    // Two fine muted borders, not a decorative gilded frame.
    g.strokeStyle="rgba(116,74,60,.21)";g.lineWidth=n*.022;
    if(round){g.beginPath();g.arc(n/2,n/2,n*.46,0,2*Math.PI);g.stroke();}
    else g.strokeRect(n*.040,n*.032,n*.920,n*.936);
    g.strokeStyle="rgba(246,228,215,.50)";g.lineWidth=1.2;
    if(round){g.beginPath();g.arc(n/2,n/2,n*.44,0,2*Math.PI);g.stroke();}
    else g.strokeRect(n*.059,n*.046,n*.882,n*.908);
  }else{
    wash(g,n,"#e2cbb7","#d4b69e");
    for(let i=0;i<79;i++){
      const u=fract(i*9+2),a=i*n/79, drift=(u-.5)*n*.058;
      g.strokeStyle=u>.58?"rgba(112,78,61,.13)":"rgba(252,232,212,.25)";
      g.lineWidth=u>.84?1.2:.64;
      g.beginPath();g.moveTo(0,a);g.bezierCurveTo(n*.37,a+drift,n*.66,a-drift,n,a+.21*drift);g.stroke();
    }
    g.strokeStyle="rgba(126,91,70,.19)";g.lineWidth=1.4;
    g.strokeRect(n*.050,n*.064,n*.90,n*.872);
    g.strokeStyle="rgba(250,237,225,.39)";g.lineWidth=1;
    g.strokeRect(n*.061,n*.079,n*.878,n*.842);
  }
}

function stone(g:CanvasRenderingContext2D,n:number,limestone:boolean){
  wash(g,n,limestone?"#eaded0":"#f0e9dc",limestone?"#d9cabe":"#e3d9c9");
  for(let i=0;i<140;i++){
    const x=fract(i*5+1)*n,y=fract(i*5+2)*n,r=(fract(i*5+3)*.026+.005)*n;
    g.fillStyle=limestone?"rgba(147,114,92,.105)":"rgba(177,137,108,.066)";
    g.fillRect(x,y,r*1.4,r*.28);
  }
  for(let i=0;i<(limestone?5:3);i++){
    const y=n*(.18+i*(limestone?.15:.24)), d=(fract(i*8+4)-.5)*n*.24;
    g.lineWidth=limestone?3.5:4.2;
    g.strokeStyle=limestone?"rgba(166,130,102,.155)":"rgba(156,133,114,.135)";
    g.beginPath();g.moveTo(-4,y+n*.17);g.bezierCurveTo(n*.28,y+d,n*.67,y-d-n*.08,n+4,y-n*.17);g.stroke();
    g.lineWidth=1.1;g.strokeStyle="rgba(255,251,243,.42)";
    g.beginPath();g.moveTo(-4,y+n*.179);g.bezierCurveTo(n*.28,y+d+2,n*.67,y-d-n*.077,n+4,y-n*.162);g.stroke();
  }
}

function ceramics(g:CanvasRenderingContext2D,n:number,opal:boolean){
  wash(g,n,opal?"#eae8db":"#f3e7dd",opal?"#d4dacc":"#ead9ce");
  for(const [r,w,alpha] of [[.438,.012,.41],[.453,.005,.78],[.468,.008,.32]] as const){
    g.strokeStyle=opal?`rgba(133,145,126,${alpha})`:`rgba(158,112,117,${alpha})`;
    g.lineWidth=n*w;g.beginPath();g.arc(n/2,n/2,n*r,0,Math.PI*2);g.stroke();
  }
}

export function createTabletopFinishes(materials:T.Material[],textures:T.Texture[]) {
  const c=document.createElement("canvas");c.width=c.height=ATLAS;
  const g=c.getContext("2d")!;
  for(const kind of Object.keys(CELLS) as TopFinish[]){
    const [col,row]=CELLS[kind], x=col*CELL,y=row*CELL;
    g.fillStyle=EDGE[kind];g.fillRect(x,y,CELL,CELL);
    g.save();g.translate(x+PAD,y+PAD);
    const n=CELL-PAD*2;
    g.beginPath();g.moveTo(0,0);g.lineTo(n,0);g.lineTo(n,n);g.lineTo(0,n);g.closePath();g.clip?.();
    if(kind==="marquetry"||kind==="round-marquetry"||kind==="satin-ash")wood(g,n,kind!=="satin-ash",kind==="round-marquetry");
    else if(kind==="french-ivory"){
      wash(g,n,"#fff8e9","#f7ead7");
      // Barely visible lacquer grain, not the dark wood of the original table.
      for(let i=0;i<35;i++){
        const y=n*fract(i*9+17), v=fract(i*11+7);
        g.strokeStyle=v>.6?"rgba(197,153,106,.065)":"rgba(255,255,255,.30)";
        g.lineWidth=v>.6?.8:1.15;g.beginPath();g.moveTo(0,y);
        g.bezierCurveTo(n*.32,y-n*.036,n*.69,y+n*.028,n,y-n*.013);g.stroke();
      }
    }
    else if(kind==="honed-cream"||kind==="limestone")stone(g,n,kind==="limestone");
    else ceramics(g,n,kind==="opal");
    g.restore();
  }
  const map=new T.CanvasTexture(c);
  map.name="villa_refined_tabletop_atlas";map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map,roughness:.79});
  mat.name=map.name;
  // All finishes share one atlas/material for a single batch per floor.
  materials.push(mat);textures.push(map);
  return mat;
}

export type TopBounds={x0:number;x1:number;z0:number;z1:number};
export function applyTopFinish(mesh:T.Mesh,material:T.MeshStandardMaterial,kind:TopFinish,region?:TopBounds){
  const {position,normal,uv}=mesh.geometry.attributes;
  if(!position||!normal||!uv)throw Error("Tabletop must expose position, normal and uv");
  mesh.updateMatrix();
  const normalMatrix=new T.Matrix3().getNormalMatrix(mesh.matrix);
  const p=new T.Vector3(), n=new T.Vector3();
  if(!region){
    region={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrix);
      region.x0=Math.min(region.x0,p.x);region.x1=Math.max(region.x1,p.x);
      region.z0=Math.min(region.z0,p.z);region.z1=Math.max(region.z1,p.z);
    }
  }
  const {x0,x1,z0,z1}=region,[col,row]=CELLS[kind];
  const x=col*CELL, y=row*CELL;
  for(let i=0;i<position.count;i++){
    n.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
    if(n.y>.64){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrix);
      const u=T.MathUtils.clamp((p.x-x0)/(x1-x0),0,1),v=T.MathUtils.clamp((p.z-z0)/(z1-z0),0,1);
      const c=CELL-2*(PAD+1);
      uv.setXY(i,(x+PAD+1+u*c)/ATLAS,1-(y+PAD+1+v*c)/ATLAS);
    }else uv.setXY(i,(x+PAD*.5)/ATLAS,1-(y+PAD*.5)/ATLAS);
  }
  uv.needsUpdate=true;
  mesh.material=material;
  mesh.userData.topFinish=kind;
  return mesh;
}
