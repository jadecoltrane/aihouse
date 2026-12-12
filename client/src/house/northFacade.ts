import * as T from "three";
import {box, dressWindow, type Materials} from "./materials";
import {WINDOWS} from "./villaConfig";

type Pt=[number,number,number];
type RearWall="n1w"|"teaN"|"n2"|"gableN";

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
  const trim=paint(0xfffdf6,1.62), blush=paint(0xffc8da,1.63);
  const rose=paint(0xff669f,1.45), petal=paint(0xffbad7,1.62);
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
    for(let i=0;i<9;i++){
      const x=cx+(i-4)*w*.108, cy=y-.125+.015*Math.cos(i*3.6);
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
    dressWindow(group,rear,{cx:x,cy:y+h/2,cz:z,w:span,h,facing:"n",type:"B",
      mullionStyle:"cross",raisedCasing:true,casingSegments:wall==="gableN"?8:7,curtain:wall==="gableN"?false:"cream"});
    block(x,y+h+.052,.149,.117,.078,.034);
    for(const side of [-1,1]){
      const edge=x+side*(span/2+.036);
      block(edge,spring,.148,.091,.047,.033);
      // Narrow pairs share a pier: never squeeze a second shutter into
      // that pier or across the lanterns framing the arched garden door.
      const panel=wall==="teaN" ? .056 : wall==="gableN" ? .249
        : wall==="n1w" ? (x<-1.5 && side<0 ? .246:x>-1.5 && side>0 ? .061:0)
        : (x<-1.5 && side>0 || x>-1.5 && x<0 && side<0) ? 0:.227;
      if(!panel)continue;
      const px=x+side*(span/2+.079+panel/2);
      const top=spring+.052, low=y+.048;
      block(px,(low+top)/2,.095,panel,top-low,.042,blush);
      for(let j=0;j<7;j++){
        const ordinate=low+(.072+j*.14)*(top-low);
        ribbon(j===0||j===6?trim:m.shutterPink,px-panel*.4,ordinate,px+panel*.4,ordinate,.118,.016);
      }
    }
    if(wall==="n2")planter(x,y,span-.012);
    if(wall==="teaN"){
      // Two short striped caps with a folded scalloped valance.
      const high=y+h+.338, low=high-.127;
      for(let i=0;i<9;i++){
        const a=x+(i-4.5)*.122,b=a+.122;
        const mat=i%2===0?rose:trim;
        const p:Pt=[a,high,.074], q:Pt=[b,high,.074], r:Pt=[b,low,.439], t:Pt=[a,low,.439];
        tri(mat,p,q,r);tri(mat,p,r,t);
        tri(mat,r,q,p);tri(mat,t,r,p); // visible from the garden path below
        const u:Pt=[a,low-.055,.446],v:Pt=[b,low-.055,.446];
        tri(mat,t,r,v);tri(mat,t,v,u);tri(mat,u,v,[(a+b)/2,low-.087,.449]);
      }
    }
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
    block(-3.555,cap/2,.115,.161,cap,.080);
    block(-3.555,cap-.052,.144,.208,.079,.073);
    block(-3.555,.085,.146,.21,.151,.079);
    if(!upper){
      block(-1.868,2.48,.122,3.557,.062,.095);
      block(-1.868,2.526,.152,3.557,.028,.071);
    }
  }
  if(wall==="n2"){
    // Wall pier between the studio and bedroom. Keep the lattice off the
    // pitched roof, with the climbing roses sweeping up only one edge.
    for(const x of [.356,.671,.986,1.301])block(x,1.435,.089,.028,1.629,.03);
    for(let k=0;k<6;k++)block(.828, .705+k*.292,.115,1.069,.025,.023);
    // Champagne wall lanterns use the existing phase-controlled lamp shade.
    for(const x of [-3.31,1.479]){
      block(x,1.36,.112,.065,.235,.075,m.brassMatte);
      block(x,1.36,.187,.109,.173,.108,m.lampWarm);
      block(x,1.467,.187,.143,.043,.142,m.brassMatte);
      block(x,1.255,.187,.138,.037,.137,m.brassMatte);
    }
    let prevX=.468, prevY=.716;
    for(let i=1;i<=8;i++){
      const x=.468+i*.102,y=.716+.367*Math.sin(i*.43)+i*.048;
      ribbon(m.leaf,prevX,prevY,x,y,.155,.023);
      sprig(x,y,.161,.113);
      if(i%2===0)bloom(x-.018,y+.044,.174,.077,i+1);
      prevX=x;prevY=y;
    }
    for(let i=0;i<15;i++){
      const t=i/14, x=.422+.783*t*t*t+.067*Math.sin(13*t), y=.642+1.447*Math.sin(t*1.78);
      if(i){
        const a=(i-1)/14;
        ribbon(m.leaf,.422+.783*a*a*a+.067*Math.sin(13*a),.642+1.447*Math.sin(a*1.78),x,y,.14,.029);
      }
      sprig(x,y,.149,.13);
      if(i%4!==1)bloom(x+.062*Math.cos(i*2.6),y+.03,.167,.076+.018*Math.cos(i),i);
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
