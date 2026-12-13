import * as T from "three";
import { LIVING_SECTIONAL as plan } from "./firstFloorLayout";
import { LIVING_SALON } from "./furnitureConfig";

export function buildSalonAccents() {
  const materials:T.Material[]=[];
  const matte=(color:number,roughness=.85,metalness=0)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness});
    materials.push(m);return m;
  };
  const ivory=matte(0xf5eadb), piping=matte(0xe9d7c6), pink=matte(0xe8b9c9);
  const lemon=matte(0xf0dead), trim=matte(0xfff5e8), gold=matte(0xd8bc86,.62,.16);
  const stone=matte(0xfbf6ed,.59), vein=matte(0xe9dfd4,.72), green=matte(0x83936e);
  const shadeMat=new T.MeshStandardMaterial({color:0xffebd7,emissive:0xffcf96,emissiveIntensity:.16,roughness:.9});
  materials.push(shadeMat);
  function group(name:string,x=0,z=0){
    const g=new T.Group();g.name=name;g.position.set(x,0,z);return g;
  }
  function mesh(g:T.Group,geo:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0,name=""){
    const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.name=name;
    o.castShadow=false;o.receiveShadow=true;g.add(o);return o;
  }
  const cylinder=(g:T.Group,rt:number,rb:number,h:number,mat:T.Material,x:number,y:number,z:number,n=12,open=false)=>
    mesh(g,new T.CylinderGeometry(rt,rb,h,n,1,open),mat,x,y,z);
  function soft(g:T.Group,w:number,d:number,h:number,x:number,base:number,z:number,mat:T.Material,r=.065,b=.014,name=""){
    const s=new T.Shape(),a=w/2-b,c=d/2-b,rr=Math.min(r,a*.9,c*.9);
    s.moveTo(-a+rr,-c);s.lineTo(a-rr,-c);s.quadraticCurveTo(a,-c,a,-c+rr);
    s.lineTo(a,c-rr);s.quadraticCurveTo(a,c,a-rr,c);s.lineTo(-a+rr,c);
    s.quadraticCurveTo(-a,c,-a,c-rr);s.lineTo(-a,-c+rr);s.quadraticCurveTo(-a,-c,-a+rr,-c);
    const geo=new T.ExtrudeGeometry(s,{depth:h-2*b,curveSegments:3,bevelEnabled:true,bevelSegments:2,bevelSize:b,bevelThickness:b}).rotateX(-Math.PI/2);
    return mesh(g,geo,mat,x,base+b,z,name);
  }

  const sofa=group("living_cream_sectional"), front=group("living_sectional_long"), back=group("living_sectional_return");
  sofa.add(front,back);
  // Upholstered base is a single extrusion of the L perimeter. Its concave
  // elbow turns inward with a cove, leaving the coffee/aisle floor untouched.
  const body=new T.Shape(), X=(x:number,z:number)=>body.lineTo(x,-z),
    Q=(x:number,z:number,a:number,b:number)=>body.quadraticCurveTo(x,-z,a,-b);
  body.moveTo(2.228,-.177);X(3.415,.177);Q(3.482,.177,3.482,.101);
  X(3.482,-1.768);Q(3.482,-1.846,3.400,-1.846);
  X(3.066,-1.846);Q(2.987,-1.846,2.987,-1.765);
  X(2.987,-.438);Q(2.987,-.357,2.905,-.357);
  X(2.228,-.357);Q(2.161,-.357,2.161,-.281);
  X(2.161,.099);Q(2.161,.177,2.228,.177);
  const rail=new T.ExtrudeGeometry(body,{depth:.066,bevelEnabled:true,bevelThickness:.020,bevelSize:.020,
    bevelSegments:2,curveSegments:3}).rotateX(-Math.PI/2);
  mesh(sofa,rail,ivory,0,.125,0,"living_one_piece_l_frame");
  for(const [g,x,z] of [
    [front,2.220,.12],[front,2.789,.13],[front,3.409,.123],[front,2.243,-.262],[front,2.790,-.269],
    [back,3.066,-1.735],[back,3.398,-1.735],[back,3.403,-.678],
  ] as const){
    cylinder(g,.019,.012,.089,trim,x,.0745,z,8,true);
    cylinder(g,.0125,.011,.031,gold,x,.0155,z,8);
  }

  // Rings of changing width/depth produce sewn bulges, not bevelled flat tops.
  // The final top pole is directly over the documented interaction point.
  function puff(g:T.Group,w:number,d:number,h:number,x:number,base:number,z:number,mat:T.Material,name:string,n=20){
    const profile=[[.0,.76],[.09,.91],[.27,1],[.53,1],[.78,.96],[.93,.76],[.985,.38],[1,.0]] as const;
    const v:number[]=[],uv:number[]=[],idx:number[]=[];
    const expo=(t:number)=>Math.sign(t)*Math.pow(Math.abs(t),.45);
    for(const [height,s] of profile)for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n,c=expo(Math.cos(a)),k=expo(Math.sin(a));
      v.push(c*w*s/2,height*h,k*d*s/2);uv.push(i/n,height);
    }
    for(let j=0;j<profile.length-1;j++)for(let i=0;i<n;i++){
      const a=j*n+i,b=j*n+(i+1)%n,c=b+n,d=a+n;idx.push(a,d,b,b,d,c);
    }
    for(let i=1;i<n-1;i++)idx.push(0,i,i+1);
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(v,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
    return mesh(g,geo,mat,x,base,z,name);
  }
  soft(front,1.292,.134,.342,2.822,.183,.119,ivory,.057,.025,"living_foyer_clean_back");
  plan.seats.forEach((s,i)=>{
    const chaise=i===3;
    puff(chaise?back:front,chaise?.492:.414,chaise?1.430:.408,.133,s.x,.167,s.z,ivory,s.id);
    if(!chaise){
      const lumbar=puff(front,.410,.334,.113,s.x,.352,.019,trim,"living_loose_lumbar_"+i,16);
      lumbar.geometry.translate(0,-.051,0);lumbar.rotation.x=1.37;
    }
  });
  // The only projecting arm is the foyer-side end; the chaise stays open to its view.
  const arm=mesh(front,new T.CapsuleGeometry(.055,.294,4,12),ivory,2.207,.340,-.092,"living_rolled_arm");
  arm.rotation.x=Math.PI/2;
  mesh(front,new T.SphereGeometry(.044,10,6).scale(.96,1,.37),trim,2.207,.340,-.279);
  const shoulder=mesh(front,new T.CapsuleGeometry(.051,.186,4,12),ivory,3.432,.348,-.027,"living_chaise_short_rolled_shoulder");
  shoulder.rotation.x=Math.PI/2;

  for(const [x,y,z,tilt,mat] of [
    [2.318,.459,-.014,-.22,pink],[2.571,.441,-.005,.18,ivory],
    [2.835,.461,-.021,-.12,lemon],[3.099,.444,-.01,.25,trim],[3.324,.457,-.015,-.17,pink],
  ] as const){
    const p=puff(front,.205,.206,.073,x,y-.020,z-.065,mat,"living_plush_scatter",14);
    p.geometry.translate(0,-.037,0);p.rotation.set(1.30,tilt*.34,tilt,"YXZ");
  }
  const bolster=mesh(front,new T.CapsuleGeometry(.040,.126,4,10),pink,3.338,.349,-.294,"living_round_bolster");
  bolster.rotation.z=1.32;bolster.rotation.y=-.31;

  // One continuous knit sheet rolls over the chaise nose. The pleated
  // cross-section stays continuous across both the flat and hanging parts.
  const clothSections=[
    [-1.459,.307],[-1.547,.306],[-1.627,.300],[-1.722,.282],
    [-1.791,.253],[-1.873,.219],[-1.873,.171],[-1.875,.126],[-1.878,.089],
  ] as const;
  const clothPoint=(i:number,u:number)=>{
    const [z,y]=clothSections[i]!, k=.007*Math.cos(u*5*Math.PI)+.004*Math.sin(u*12*Math.PI);
    return new T.Vector3(3.202+.241*u + i*.004,y+(i>=5?k*.7:k*.35),z+(i>=4?k*.8:k*.33));
  };
  const cp:number[]=[],ct:number[]=[],ci:number[]=[];
  for(let i=0;i<clothSections.length;i++)for(let j=0;j<=8;j++){
    const u=j/4-1,p=clothPoint(i,u);
    cp.push(p.x,p.y,p.z);ct.push(j/8,i/8);
    if(i&&j){const a=i*9+j;ci.push(a-10,a-9,a,a-10,a,a-1);}
  }
  const knit=new T.BufferGeometry();knit.setAttribute("position",new T.Float32BufferAttribute(cp,3));
  knit.setAttribute("uv",new T.Float32BufferAttribute(ct,2));knit.setIndex(ci);knit.computeVertexNormals();
  const blanket=pink.clone();blanket.side=T.DoubleSide;materials.push(blanket);
  mesh(back,knit,blanket,0,0,0,"living_knit_throw");
  const stitches:number[]=[],stitchUV:number[]=[];
  for(let i=0;i<clothSections.length-1;i++)for(let j=1;j<=7;j++){
    const u=j/4-1,a=clothPoint(i,u-.012),b=clothPoint(i+1,u-.012),
      c=clothPoint(i+1,u+.012),d=clothPoint(i,u+.012);
    for(const v of [a,b,c,a,c,d]){stitches.push(v.x,v.y+.0009,v.z-.0009);stitchUV.push(0,0);}
  }
  const yarn=new T.BufferGeometry();yarn.setAttribute("position",new T.Float32BufferAttribute(stitches,3));
  yarn.setAttribute("uv",new T.Float32BufferAttribute(stitchUV,2));yarn.computeVertexNormals();
  const yarnMat=piping.clone();yarnMat.side=T.DoubleSide;materials.push(yarnMat);
  mesh(back,yarn,yarnMat,0,0,0,"living_knit_stitches");

  const coffee=group("living_coffee_arrangement",plan.coffee.x,plan.coffee.z);
  const table=group("collection_table_living_coffee");coffee.add(table);
  function oval(g:T.Group,mat:T.Material,y:number,h:number,scale:number,name=""){
    const geo=new T.CylinderGeometry(1,1,h,40).scale(plan.coffee.w*.5*scale,1,plan.coffee.d*.5*scale);
    return mesh(g,geo,mat,0,y,0,name);
  }
  const topY=LIVING_SALON.journal.y;
  oval(table,gold,topY-.047,.023,.974);
  oval(table,stone,topY-.022,.044,1,"collection_tabletop");
  // A few quiet grey-beige veins lie on the polished cream stone course.
  const lineValues:number[]=[];
  for(const [start,angle] of [[-.08,.56],[.052,-.34]] as const){
    for(let n=0;n<7;n++){
      const a=n/7,b=(n+1)/7,z0=-.264+.528*a,z1=-.264+.528*b;
      const f=(z:number)=>start+angle*z*.40+Math.sin(z*37+start*51)*.010;
      const x0=f(z0),x1=f(z1),h0=.0012+(n%3)*.0004;
      lineValues.push(x0,topY+.00013,z0,x1,topY+.00013,z1,x1+h0,topY+.00013,z1,
        x0,topY+.00013,z0,x1+h0,topY+.00013,z1,x0+h0,topY+.00013,z0);
    }
  }
  const veins=new T.BufferGeometry();veins.setAttribute("position",new T.Float32BufferAttribute(lineValues,3));
  veins.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(lineValues.length/3*2),2));
  veins.setIndex(Array.from({length:lineValues.length/9},(_,i)=>[i*3,i*3+2,i*3+1]).flat());veins.computeVertexNormals();
  mesh(table,veins,vein);
  for(const x of [-.117,.117])for(const z of [-.216,.216]){
    const toe=new T.Vector3(x*1.14,0,z*1.12),head=new T.Vector3(x,.241,z),v=head.clone().sub(toe);
    const leg=cylinder(table,.013,.018,v.length(),gold,(toe.x+head.x)/2,.12275,z*1.06,9);
    leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  }
  const tray=group("living_afternoon_tea_tray",-.023,.106);coffee.add(tray);
  soft(tray,.212,.176,.013,0,topY,0,gold,.031,.003);
  soft(tray,.193,.157,.007,0,topY+.012,0,pink,.028,.002);
  for(const x of [-.047,.041]){
    cylinder(tray,.031,.037,.007,trim,x,topY+.022,.015,11);
    cylinder(tray,.020,.014,.024,trim,x,topY+.036,.015,10,true);
    const handle=mesh(tray,new T.TorusGeometry(.008,.0025,4,9),gold,x+.020,topY+.037,.015);
    handle.rotation.y=.3;
    cylinder(tray,.017,.017,.003,vein,x,topY+.046,.015,10);
  }

  const p=plan.lamp;
  const lamp=group("salon_warm_shaded_floor_lamp",p.x,p.z);
  cylinder(lamp,.066,.092,.027,ivory,0,.0135,0);
  cylinder(lamp,.056,.059,.014,gold,0,.028,0);
  cylinder(lamp,.011,.016,.790,trim,0,.426,0,8,true);
  cylinder(lamp,.020,.013,.042,gold,0,.831,0,8);
  const pleats=new T.CylinderGeometry(.061,.108,.176,24,2,true);
  const pos=pleats.getAttribute("position");
  for(let i=0;i<pos.count;i++){
    const f=(i%25)%2?.89:1;
    pos.setXYZ(i,pos.getX(i)*f,pos.getY(i),pos.getZ(i)*f);
  }
  pleats.computeVertexNormals();mesh(lamp,pleats,shadeMat,0,.922,0,"salon_warm_lamp_shade");
  cylinder(lamp,.061,.061,.010,gold,0,1.010,0);

  // The hearth's original structure is untouched. Its small vase lands on the actual mantel.
  const vase=group("living_hearth_rose_posy",-.148,.153);
  vase.position.y=.856;
  const profile=[new T.Vector2(0,0),new T.Vector2(.028,0),new T.Vector2(.041,.017),
    new T.Vector2(.042,.045),new T.Vector2(.026,.065),new T.Vector2(.023,.077),new T.Vector2(.028,.081)];
  mesh(vase,new T.LatheGeometry(profile,11),stone);
  cylinder(vase,.026,.024,.008,gold,0,.080,0);
  for(const [x,y,z] of [[-.022,.121,.018],[.013,.145,0],[.032,.118,-.019]] as const){
    cylinder(vase,.0024,.003,y-.073,green,x*.7,(y+.073)/2,z*.66,5);
    const flower=new T.SphereGeometry(.020,8,5).scale(1,.72,.93);
    mesh(vase,flower,y>.13?pink:trim,x,y,z);
    mesh(vase,new T.SphereGeometry(.009,6,4).scale(1,.61,1),pink,x,y+.009,z);
  }
  return {objects:[sofa,coffee,lamp],vase,coffee,materials};
}
