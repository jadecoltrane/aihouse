import * as T from "three";
import { LIVING_SECTIONAL as plan } from "./firstFloorLayout";
import { LIVING_SALON } from "./furnitureConfig";

export function buildSalonAccents() {
  const materials:T.Material[]=[];
  const matte=(color:number,roughness=.85,metalness=0)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness});
    materials.push(m);return m;
  };
  const ivory=matte(0xfff9f4,.90), pink=matte(0xf2a8be,.88);
  const skyBlue=matte(0x98cfe6,.88), butter=matte(0xf7cf8a,.88), lilac=matte(0xcbb2e4,.88);
  const trim=matte(0xfff5ec,.76);
  const gold=new T.MeshStandardMaterial({color:0xf0d9e3,roughness:.28,metalness:.16,emissive:0xfff0f6,emissiveIntensity:.07});
  materials.push(gold);
  const stone=matte(0xfbf6ed,.59), vein=matte(0xe9dfd4,.72), green=matte(0x83936e);
  const shadeMat=new T.MeshStandardMaterial({color:0xffebd7,emissive:0xffcf96,emissiveIntensity:.16,roughness:.9});
  shadeMat.name="salon_lace_glow";materials.push(shadeMat);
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
  X(3.482,-1.541);Q(3.482,-1.619,3.400,-1.619);
  X(3.066,-1.619);Q(2.987,-1.619,2.987,-1.538);
  X(2.987,-.438);Q(2.987,-.357,2.905,-.357);
  X(2.228,-.357);Q(2.161,-.357,2.161,-.281);
  X(2.161,.099);Q(2.161,.177,2.228,.177);
  const rail=new T.ExtrudeGeometry(body,{depth:.066,bevelEnabled:true,bevelThickness:.020,bevelSize:.020,
    bevelSegments:2,curveSegments:3}).rotateX(-Math.PI/2);
  mesh(sofa,rail,trim,0,.125,0,"living_one_piece_l_frame");
  for(const [g,x,z] of [
    [front,2.220,.12],[front,2.789,.13],[front,3.409,.123],[front,2.243,-.262],[front,2.790,-.269],
    [back,3.066,-1.505],[back,3.398,-1.505],[back,3.403,-.678],
  ] as const){
    cylinder(g,.019,.012,.089,trim,x,.0745,z,8,true);
    cylinder(g,.0125,.011,.031,gold,x,.0155,z,8);
  }

  // Rings of changing width/depth produce sewn bulges, not bevelled flat tops.
  // The final top pole is directly over the documented interaction point.
  function puff(g:T.Group,w:number,d:number,h:number,x:number,base:number,z:number,mat:T.Material,name:string,n=20,cornerPower=.45){
    const profile=[[.0,.76],[.09,.91],[.27,1],[.53,1],[.78,.96],[.93,.76],[.985,.38],[1,.0]] as const;
    const v:number[]=[],uv:number[]=[],idx:number[]=[];
    const expo=(t:number)=>Math.sign(t)*Math.pow(Math.abs(t),cornerPower);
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
  // Sculpted Parisian cloud-boucle continuous backrest with softly crowned pillow-top crest
  // and refined pearl-rose trim welt — clean, airy silhouette from both salon and foyer.
  soft(front,1.310,.142,.355,2.822,.178,.116,ivory,.068,.028,"living_foyer_clean_back");
  const crestRail=mesh(front,new T.CapsuleGeometry(.056,1.18,6,14),ivory,2.822,.512,.112,"living_boucle_crest_rail");
  crestRail.rotation.z=Math.PI/2;
  // Subtle recessed pearl-rose piping strip along the back base
  soft(front,1.260,.022,.016,2.822,.198,.184,gold,.008,.003,"living_back_welt");
  // Low sculpted cloud return bolster along the east side of the chaise for a cohesive L-wrap
  const chaiseSideBolster=mesh(back,new T.CapsuleGeometry(.052,.78,6,14),ivory,3.430,.345,-.46,"living_chaise_side_bolster");
  chaiseSideBolster.rotation.x=Math.PI/2;
  plan.seats.forEach((s,i)=>{
    const chaise=i===3;
    puff(chaise?back:front,chaise?.492:.418,chaise?plan.chaise.depth:.414,chaise?plan.chaise.top-.167:.138,s.x,.167,s.z,ivory,s.id,20,chaise?.68:.44);
    if(!chaise){
      const lumbar=puff(front,.414,.338,.118,s.x,.356,.016,trim,"living_loose_lumbar_"+i,16);
      lumbar.geometry.translate(0,-.051,0);lumbar.rotation.x=1.35;
    }
  });
  // Sculpted rolled bouclé armrests with soft pearl-rose end medallions.
  const arm=mesh(front,new T.CapsuleGeometry(.060,.310,6,14),ivory,2.204,.344,-.086,"living_rolled_arm");
  arm.rotation.x=Math.PI/2;
  mesh(front,new T.SphereGeometry(.044,10,6).scale(.96,1,.34),trim,2.204,.344,-.286);
  mesh(front,new T.SphereGeometry(.016,8,6).scale(1,1,.45),gold,2.204,.344,-.302);
  const shoulder=mesh(front,new T.CapsuleGeometry(.054,.198,6,14),ivory,3.432,.350,-.024,"living_chaise_short_rolled_shoulder");
  shoulder.rotation.x=Math.PI/2;

  // Four signature velvet cushions representing the four residents (Chii rose, Gemini sky, GPT butter, Grok lilac)
  for(const [x,y,z,tilt,mat,tag] of [
    [2.318,.458,-.014,-.22,pink,"chii"],
    [2.582,.446,-.008,.18,skyBlue,"gemini"],
    [2.852,.460,-.018,-.13,butter,"gpt"],
    [3.128,.448,-.010,.22,lilac,"grok"],
    [3.338,.454,-.018,-.16,ivory,"cream"],
  ] as const){
    const p=puff(front,.226,.228,.088,x,y-.048,z-.082,mat,"living_plush_scatter_"+tag,14);
    p.geometry.translate(0,-.044,0);p.rotation.set(1.31,tilt*.34,tilt,"YXZ");
  }

  // One continuous knit skin with shallow folded ribs, without the old stitched
  // overlay fighting the cloth in the depth buffer.
  const cushion=back.getObjectByName("living_sofa_chaise")!;
  sofa.updateMatrixWorld(true);
  const clothRay=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  const support=[cushion,sofa.getObjectByName("living_one_piece_l_frame")!];
  const rows=[
    [-1.255,0],[-1.330,0],[-1.405,0],[-1.455,0],[-1.491,0],[-1.521,0],[-1.548,.270],
    [-1.575,.250],[-1.619,.238],[-1.652,.226],[-1.658,.186],[-1.661,.138],[-1.661,.098],
  ] as const;
  const cp:number[]=[],ct:number[]=[],ci:number[]=[];
  const columns=20;
  for(let i=0;i<rows.length;i++)for(let j=0;j<=columns;j++){
    const u=2*j/columns-1,[rowZ,rowY]=rows[i]!;
    const ripple=Math.cos(j*Math.PI/3)*.0025+Math.cos(u*2*Math.PI)*.0016;
    const x=3.224+u*.177+i*.0012;
    const z=rowZ+(rowZ<=-1.652?Math.abs(ripple)*-.60:ripple);
    clothRay.ray.origin.set(x,1,z);
    const top=clothRay.intersectObjects(support,false)[0]?.point.y;
    const y=Math.max(rowY+ripple*.66,top===undefined?0:top+.023+Math.abs(ripple)+.004*Math.abs(u));
    cp.push(x,y,z);ct.push(j/columns,i/(rows.length-1));
    if(i&&j){const a=i*(columns+1)+j;ci.push(a-columns-2,a-columns-1,a,a-columns-2,a,a-1);}
  }
  const knit=new T.BufferGeometry();knit.setAttribute("position",new T.Float32BufferAttribute(cp,3));
  knit.setAttribute("uv",new T.Float32BufferAttribute(ct,2));
  knit.setIndex(ci);knit.computeVertexNormals();
  const blanket=new T.MeshStandardMaterial({color:0xa4cfb8,roughness:.92,side:T.DoubleSide});materials.push(blanket);
  mesh(back,knit,blanket,0,0,0,"living_knit_throw");

  const coffee=group("living_coffee_arrangement",plan.coffee.x,plan.coffee.z);
  const table=group("collection_table_living_coffee");coffee.add(table);
  function oval(g:T.Group,mat:T.Material,y:number,h:number,scale:number,name=""){
    const geo=new T.CylinderGeometry(1,1,h,28).scale(plan.coffee.w*.5*scale,1,plan.coffee.d*.5*scale);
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
  oval(table,trim,.078,.018,.81,"living_oval_shelf");
  oval(table,gold,.065,.008,.818);
  for(const x of [-.117,.117])for(const z of [-.216,.216]){
    const toe=new T.Vector3(x*1.14,0,z*1.12),head=new T.Vector3(x,.241,z),v=head.clone().sub(toe);
    const leg=cylinder(table,.013,.018,v.length(),gold,(toe.x+head.x)/2,.12275,z*1.06,9);
    leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  }
  const tray=group("living_afternoon_tea_tray",-.023,.106);coffee.add(tray);
  soft(tray,.224,.188,.013,0,topY,0,gold,.031,.003);
  soft(tray,.205,.168,.007,0,topY+.012,0,stone,.028,.002);
  // Four signature pastel teacups for the four residents (Chii rose, Gemini sky, GPT butter, Grok lilac)
  for(const [cx,cz,cupMat] of [
    [-.054,-.036,pink],[.054,-.036,skyBlue],[-.054,.044,butter],[.054,.044,lilac],
  ] as const){
    cylinder(tray,.027,.032,.006,trim,cx,topY+.021,cz,11);
    cylinder(tray,.018,.013,.022,cupMat,cx,topY+.034,cz,10);
    const handle=mesh(tray,new T.TorusGeometry(.007,.0022,4,9),gold,cx+.018,topY+.035,cz);
    handle.rotation.y=.3;
    cylinder(tray,.015,.015,.003,vein,cx,topY+.044,cz,10);
  }
  // Miniature center 2-tier porcelain macaron stand
  cylinder(tray,.004,.005,.072,gold,0,topY+.052,.004,8);
  cylinder(tray,.030,.028,.005,stone,0,topY+.042,.004,12);
  cylinder(tray,.022,.020,.005,stone,0,topY+.074,.004,12);
  for(const [mx,mz,mMat] of [[-.012,-.008,pink],[.012,-.008,skyBlue],[-.010,.011,butter],[.010,.011,lilac]] as const){
    cylinder(tray,.008,.008,.008,mMat,mx,topY+.049,.004+mz,8);
  }

  const p=plan.lamp;
  const lamp=group("salon_warm_shaded_floor_lamp",p.x,p.z);
  // One champagne pedestal from its circular foot to the actual shade socket.
  const pedestal=[[0,0],[.088,0],[.088,.013],[.077,.024],[.036,.028],[.026,.041],
    [.021,.057],[.018,.831],[.026,.858],[.027,.905],[.019,.926],[0,.926]];
  mesh(lamp,new T.LatheGeometry(pedestal.map(([r,y])=>new T.Vector2(r!,y!))),gold,0,0,0,"salon_floor_lamp_pedestal");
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
  return {objects:[sofa,coffee,lamp],vase,coffee,lamp,materials};
}
