import type {BufferGeometry} from "three";

// Distant mobile views only. Cluster vertices within one small screen footprint.
// Keep separate paint colours, and reuse original vertices (no second mesh or
// upload of position/normal/colour data). Close floor views use the full index.
export function overviewIndices(geo:BufferGeometry,start:number,count:number){
  const position=geo.getAttribute("position"),color=geo.getAttribute("color");
  const cells=new Map<number,number>();
  const out=new Uint32Array(count);
  let used=0;
  const vertex=(i:number)=>{
    const x=Math.round(position.getX(i)*40);
    const y=Math.round(position.getY(i)*40);
    const z=Math.round(position.getZ(i)*40);
    const tint=(Math.round(color.getX(i)*31)*32+Math.round(color.getY(i)*31))*32+Math.round(color.getZ(i)*31);
    const key=((tint*1024+x)*1024+y)*1024+z;
    const existing=cells.get(key);
    if(existing!==undefined)return existing;
    cells.set(key,i);
    return i;
  };
  // Decide degeneracy by cell first. Retain authored normals on hard edges
  // whenever the cell representative and the original position coincide.
  const corner=(i:number,v:number)=>position.getX(i)===position.getX(v)
    &&position.getY(i)===position.getY(v)&&position.getZ(i)===position.getZ(v)?i:v;
  for(let i=start;i<start+count;i+=3){
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
    if(a===b||a===c||b===c)continue;
    out[used++]=corner(i,a);out[used++]=corner(i+1,b);out[used++]=corner(i+2,c);
  }
  return out.slice(0,used);
}
