import type { BufferGeometry } from "three";

// Distant mobile views only. Keep the full vertex buffers for single-floor views.
export function overviewIndices(geo:BufferGeometry,start:number,count:number){
  const position=geo.getAttribute("position"),color=geo.getAttribute("color");
  const cells=new Map<number,number>();
  const out=new Uint32Array(count);
  let used=0;
  const keyOf=(i:number)=>{
    const x=Math.round(position.getX(i)*35);
    const y=Math.round(position.getY(i)*35);
    const z=Math.round(position.getZ(i)*35);
    const tint=(Math.round(color.getX(i)*31)*32+Math.round(color.getY(i)*31))*32+Math.round(color.getZ(i)*31);
    return ((tint*1024+x)*1024+y)*1024+z;
  };
  // Anchor large flat faces before simplifying adjacent bevels. Without this
  // a tiny trim triangle can drag a whole door or table corner through its veneer.
  const span=(a:number,b:number)=>Math.max(Math.abs(position.getX(a)-position.getX(b)),
    Math.abs(position.getY(a)-position.getY(b)),Math.abs(position.getZ(a)-position.getZ(b)));
  for(let i=start;i<start+count;i+=3){
    if(Math.max(span(i,i+1),span(i+1,i+2),span(i+2,i))<.205)continue;
    if(position.getX(i)===position.getX(i+1)&&position.getX(i)===position.getX(i+2)||
       position.getY(i)===position.getY(i+1)&&position.getY(i)===position.getY(i+2)||
       position.getZ(i)===position.getZ(i+1)&&position.getZ(i)===position.getZ(i+2)){
      for(let j=i;j<i+3;j++)cells.set(keyOf(j),-1);
    }
  }
  const vertex=(i:number)=>{
    const key=keyOf(i),v=cells.get(key);
    if(v===undefined){cells.set(key,i);return i;}
    return v<0?i:v;
  };
  const corner=(i:number,v:number)=>position.getX(i)===position.getX(v)
    &&position.getY(i)===position.getY(v)&&position.getZ(i)===position.getZ(v)?i:v;
  const seen=new Set<number|string>();
  const face=(a:number,b:number,c:number)=>count>200000?`${a},${b},${c}`:((a-start)*count+b-start)*count+c-start;
  for(let i=start;i<start+count;i+=3){
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
    if(a===b||a===c||b===c||span(a,b)===0||span(a,c)===0||span(b,c)===0)continue;
    // Canonical cyclic order keeps opposite sides of thin fabric distinct.
    const key=a<b&&a<c?face(a,b,c):b<c?face(b,c,a):face(c,a,b);
    if(seen.has(key))continue;
    seen.add(key);
    out[used++]=corner(i,a);out[used++]=corner(i+1,b);out[used++]=corner(i+2,c);
  }
  return out.slice(0,used);
}
