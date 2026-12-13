import {facadePanel} from "./facadePanel";
import * as T from "three";
import {box, dressWindow, type Materials} from "./materials";
import {WINDOWS} from "./villaConfig";

type Pt=[number,number,number];
type RearWall="n1w"|"n2"|"gableN";

// Local x follows the wall, y follows the storey and positive depth faces
// the garden. All relief stays under the wall's existing hideWhenCut node.
export function dressNorthWindows(
  group:T.Group,m:Materials,wall:RearWall,base:number,z:number,
){
  const relief=new T.Group();
  relief.name="north_detail_"+wall;
  relief.position.z=z;
  group.add(relief);
  // The north elevation is permanently in shade. Bake skylight reflectance
  // into the existing vertex-colour batch, not an emissive paint or a lamp.
  const paint=(color:number,light:number)=>{
    const material=new T.MeshStandardMaterial({color,roughness:.83});
    material.color.multiplyScalar(light);
    return material;
  };
  const trim=m.windowTrim;
  const rose=paint(0xf4b8cb,1.15), petal=paint(0xffe5ef,1.12);
  const rear={...m,windowTrim:trim};
  const block=(x:number,y:number,d:number,w:number,h:number,t:number,mat:T.Material=trim)=>{
    const mesh=box(w,h,t,mat,x,y,-d,false);
    relief.add(mesh);
    return mesh;
  };
  // Pigmented low relief: single outward-facing triangles, gathered by
  // material before joining the villa's static wall batches.
  const faces=new Map<T.Material,number[]>();
  function tri(mat:T.Material,a:Pt,b:Pt,c:Pt){
    let q=faces.get(mat);
    if(!q){q=[];faces.set(mat,q);}
    for(const [x,y,d] of [a,b,c])q.push(x,y,-d);
  }
  function ribbon(mat:T.Material,x:number,y:number,x2:number,y2:number,d:number,width:number){
    const s=width/(2*Math.hypot(x2-x,y2-y)), dx=(y2-y)*s, dy=(x-x2)*s;
    const a:Pt=[x+dx,y+dy,d], b:Pt=[x-dx,y-dy,d], c:Pt=[x2-dx,y2-dy,d], e:Pt=[x2+dx,y2+dy,d];
    tri(mat,a,b,c);tri(mat,a,c,e);
  }
  function bloom(x:number,y:number,d:number,r:number,seed:number){
    const hue=[rose,petal,trim][seed%3]!;
    const rim=(i:number):Pt=>{
      const a=seed*.87+Math.PI*i/5, l=i%2 ? .68*r:r;
      return [x+Math.cos(a)*l,y+Math.sin(a)*l,d];
    };
    for(let i=0;i<10;i++)tri(i%3===1 && hue!==trim ? petal:hue,[x,y,d+.025],rim(i+1),rim(i));
  }
  function sprig(x:number,y:number,d:number,r:number){
    for(const s of [-1,1]){
      const a:Pt=[x,y,d], b:Pt=[x+s*r*.92,y+.77*r,d+.018];
      const l:Pt=[x+s*r*.23,y+.69*r,d], k:Pt=[x+s*r*.69,y+.07*r,d];
      tri(m.leaf,a,s>0?l:k,b);tri(m.mintLeaf,a,b,s>0?k:l);
    }
  }
  function planter(cx:number,y:number,w:number){
    // Leave clear glass from the sill up, and space above the tea-room tiles.
    block(cx,y-.228,.189,w,.151,.231);
    block(cx,y-.148,.201,w+.048,.034,.251,m.stoneCap);
    block(cx,y-.27,.309,w-.074,.015,.015,m.brassMatte);
    const count=w>1.5?13:9;
    for(let i=0;i<count;i++){
      const x=cx+(i-(count-1)/2)*w/(count+.25), cy=y-.125+.015*Math.cos(i*3.6);
      sprig(x,cy-.048,.318,.121);
      bloom(x,cy,.343+.008*Math.sin(i),i%3===0?.082:.069,i);
      if(i%3===1){
        ribbon(m.leaf,x,cy-.04,x+.039,y-.297,.335,.014);
        sprig(x+.025,y-.258,.341,.065);sprig(x+.036,y-.301,.347,.042);
      }
    }
  }
  for(const w of WINDOWS.filter(item=>item.wall===wall)){
    const {center:x,width:span,height:h}=w;
    const y=w.sillY-base, spring=y+h-span/2;
    const wide=wall==="n1w"||w.id==="w2f_n_studio";
    dressWindow(group,rear,{cx:x,cy:y+h/2,cz:z,w:span,h,facing:"n",type:"B",
      mullionStyle:"cross",raisedCasing:true,casingSegments:wide?14:wall==="gableN"?8:7,curtain:wall==="gableN"?false:"cream"});
    block(x,y+h+.052,.149,.117,.078,.034);
    block(x,y+h+.052,.173,.072,.040,.012,m.brassMatte);
    for(const side of [-1,1]){
      const edge=x+side*(span/2+.036);
      block(edge,spring,.148,.091,.047,.033);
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
    if(wall==="n2")planter(x,y,span-.012);
    if(wall==="gableN"){
      // A shallow Juliet guard entirely below the sill.
      block(x,y-.267,.187,span+.254,.074,.23);
      for(let i=-4;i<=4;i++)block(x+i*.142,y-.132,.291,.021,.195,.023);
      block(x,y-.019,.291,span+.196,.035,.038,m.brassMatte);
      for(const s of [-1,1])block(x+s*.568,y-.019,.172,.03,.033,.195,m.brassMatte);
    }
  }
  if(wall==="n1w"||wall==="n2"){
    const upper=wall==="n2", cap=upper?2.381:2.449;
    block(-3.555,cap/2,.13,.23,cap,.11);
    block(-3.555,cap-.052,.144,.208,.079,.073);
    block(-3.555,.085,.146,.21,.151,.079);
    if(!upper){
      block(-1.868,2.41,.14,3.557,.12,.13);
      block(-1.868,2.50,.18,3.557,.05,.10);
    }
  }
  if(wall==="n1w"){
    // Matching rose sprays on the solid rear porch piers; no changes to the door or glazing.
    for(const cx of [-3.28,-.28])for(let i=0;i<12;i++){
      const y=.28+i*.17,x=cx+.085*Math.sin(i*1.65);
      sprig(x,y,.16,.10);bloom(x,y+.027,.194,.075,i);
      if(i%3===0)bloom(x+.065,y-.04,.215,.052,i+1);
    }
  }
  if(wall==="n2"){
    const panel=facadePanel(m,.94,1.58,true);
    panel.position.set(.828,.63,-.075);
    panel.rotation.y=Math.PI;
    relief.add(panel);
    // White French wooden lattice within the existing solid blind arch.
    const cx=.828, bottom=.70, spring=1.74, radius=.40;
    for(let i=-3;i<=3;i++){
      const dx=i*.11, top=spring+Math.sqrt(radius*radius-dx*dx);
      block(cx+dx,(bottom+top)/2,.149,.027,top-bottom,.035);
    }
    for(let y=bottom+.14;y<spring+radius-.04;y+=.15){
      const r=y<=spring?radius:Math.sqrt(radius*radius-(y-spring)**2);
      block(cx,y,.174,2*r,.026,.028);
    }
    // Dense, irregular rose sprays follow the outer arch and trail down both jambs.
    for(const side of [-1,1]){
      for(let i=0;i<13;i++){
        const u=i/12, x=cx+side*(.40+.065*Math.sin(i*2.1)), y=.76+u*1.03;
        sprig(x,y,.225,.10); bloom(x,y+.02,.257,.078+(i%3)*.012,i);
        if(i%2===0)bloom(x-side*.075,y-.035,.275,.059,i+1);
      }
    }
    for(let i=0;i<=14;i++){
      const a=i*Math.PI/14, x=cx+.45*Math.cos(a),y=spring+.45*Math.sin(a);
      sprig(x,y,.23,.095);bloom(x,y,.265,.088,i+1);
      if(i%2===0)bloom(x+.045,y-.06,.285,.057,i);
      if(i%2===0)block(x,y+.04,.302,.033,.033,.027,m.lampWarm);
    }
    for(const side of [-1,1])for(let i=0;i<5;i++)
      block(cx+side*.45,.88+i*.21,.30,.031,.031,.027,m.lampWarm);
    // Champagne carriage lanterns balanced across the north 2F facade.
    for(const x of [-3.31,1.479,3.31]){
      block(x,1.36,.112,.062,.235,.072,m.brassMatte);
      block(x,1.36,.187,.104,.168,.104,m.lampWarm);
      block(x,1.464,.187,.142,.034,.140,m.brassMatte);
      block(x,1.494,.187,.090,.028,.090,m.brassMatte);
      block(x,1.258,.187,.132,.032,.132,m.brassMatte);
    }
  }
  for(const [mat,vertices] of faces){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute("uv",new T.BufferAttribute(new Float32Array(vertices.length/3*2),2));
    geo.computeVertexNormals();
    const plate=new T.Mesh(geo,mat);
    plate.receiveShadow=true;relief.add(plate);
  }
}
