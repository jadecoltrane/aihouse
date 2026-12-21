import { facadePanel } from "./facadePanel";
import * as T from "three";
import { box, dressWindow, type Materials } from "./materials";
import { WINDOWS } from "./villaConfig";
import { windowMount, type WindowMount } from "./architectureMounts";

type RearWall="n1w"|"n2"|"gableN";

// Local x follows the wall, y follows the storey and positive depth faces
// the garden. All relief stays under the wall's existing hideWhenCut node.
export function dressNorthWindows(
  group:T.Group,m:Materials,wall:RearWall,base:number,z:number,
  mountWindow:(support:T.Group,mount:WindowMount)=>void,decor=true,
){
  const relief=new T.Group();
  relief.name="north_detail_"+wall;
  relief.position.z=z;
  group.add(relief);
  const trim=m.windowTrim;
  const rear=m;
  const block=(x:number,y:number,d:number,w:number,h:number,t:number,mat:T.Material=trim)=>{
    const mesh=box(w,h,t,mat,x,y,-d,false);
    relief.add(mesh);
    return mesh;
  };
  for(const w of WINDOWS.filter(item=>item.wall===wall)){
    const {center:x,width:span,height:h}=w;
    const y=w.sillY-base, spring=y+h-span/2;
    const wide=wall==="n1w"||w.id==="w2f_n_studio";
    dressWindow(group,rear,{cx:x,cy:y+h/2,cz:z,w:span,h,facing:"n",type:"B",
      mullionStyle:"cross",exteriorDecor:decor,raisedCasing:true,casingSegments:wide?14:wall==="gableN"?8:7,curtain:wall==="gableN"?false:"cream"});
    if(decor){
      block(x,y+h+.052,.149,.117,.078,.034);
      block(x,y+h+.052,.173,.072,.040,.012,m.brassMatte);
    }
    for(const side of [-1,1]){
      const edge=x+side*(span/2+.036);
      if(decor) block(edge,spring,.148,.091,.047,.033);
      if(wide){
        // Keep all lights on the same recessed sash plane. Tenons meet
        // the spring rail and the curved inner frame, not the outer wall.
        const r=span/2-.03, offset=r/2, dx=side*offset;
        const top=spring+Math.sqrt(r*r-offset*offset);
        const bar=(lo:number,hi:number)=>block(x+dx,(lo+hi)/2,-.010,.016,hi-lo,.020);
        bar(y+.036,spring-.008);
        bar(spring+.008,top);
        const level=r*.47, end=Math.sqrt(r*r-level*level);
        for(const [a,b] of [[0,offset],[offset,end]] as const)
          block(x+side*(a+b)/2,spring+level,-.010,b-a-.016,.016,.020);
      }
    }
    mountWindow(relief,windowMount(w.id,wall,[x,y,0],span,"n"));
    if(wall==="gableN"){
      // A shallow Juliet guard entirely below the sill.
      block(x,y-.267,.187,span+.254,.074,.23);
      for(let i=-4;i<=4;i++)block(x+i*.142,y-.132,.291,.021,.195,.023);
      block(x,y-.019,.291,span+.196,.035,.038,m.brassMatte);
      for(const s of [-1,1])block(x+s*.568,y-.019,.172,.03,.033,.195,m.brassMatte);
    }
  }
  if(wall==="n1w"||wall==="n2"){
    const upper=wall==="n2";
    // No vertical corner fittings: leave the plaster surface continuous.
    if(!upper){
      block(-1.868,2.41,.14,3.557,.12,.13);
      block(-1.868,2.50,.18,3.557,.05,.10);
    }
  }
  if(wall==="n2"){
    const panel=facadePanel(m,.94,1.58,true);
    panel.position.set(.828,.63,-.075);
    panel.rotation.y=Math.PI;
    relief.add(panel);
    // Keep only the shallow blind arch: no lattice, wreath, rose dots or lamps.
  }
}
