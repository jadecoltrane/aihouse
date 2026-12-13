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
  // Separate footprints keep wood and rug in the inner L free to walk across.
  soft(front,1.37,.575,.133,2.823,.064,-.096,ivory,.075,.016,"living_long_base");
  soft(back,.549,1.475,.133,3.237,.064,-1.132,ivory,.071,.015,"living_return_base");
  for(const [g,x,z] of [
    [front,2.235,.125],[front,3.392,.125],[front,2.226,-.276],
    [back,3.408,-1.751],[back,3.068,-1.755],[back,3.405,-.540],
  ] as const)cylinder(g,.023,.019,.069,gold,x,.0345,z,8);
  soft(front,1.331,.178,.413,2.831,.173,.105,ivory,.052,.022,"living_sectional_clean_back");
  soft(back,.165,1.525,.413,3.422,.173,-1.098,ivory,.052,.021,"living_sectional_wall_back");
  soft(front,.116,.435,.256,2.201,.167,-.112,ivory,.041,.020,"living_sectional_rounded_arm");
  soft(back,.446,.128,.258,3.228,.165,-1.797,ivory,.041,.020,"living_return_rounded_end");
  for(const seat of plan.seats){
    const isReturn=seat.facingDeg===270, g=isReturn?back:front;
    soft(g,isReturn?.408:(seat.id==="living_sofa_l"?.448:.514),isReturn?.595:.419,.104,seat.x,.196,seat.z,ivory,.071,.016,seat.id);
    // One fine welt below the upper cushion edge, not an extra sitting surface.
    soft(g,isReturn?.413:(seat.id==="living_sofa_l"?.453:.519),isReturn?.600:.424,.014,seat.x,.235,seat.z,piping,.069,.004);
  }
  soft(front,.505,.452,.10,3.244,.196,-.136,ivory,.066,.016,"living_l_corner_cushion");
  function pillow(g:T.Group,x:number,y:number,z:number,mat:T.Material,againstWall=false,tilt=0){
    const q=soft(g,.186,.161,.069,x,0,z,mat,.040,.012);
    q.geometry.translate(0,-.029,0);
    q.position.y=y;
    q.rotation.set(1.37,againstWall?Math.PI/2:0,tilt,"YXZ");
  }
  pillow(front,2.291,.418,.005,pink,false,.18);
  pillow(front,2.989,.424,.012,lemon,false,-.14);
  pillow(back,3.350,.412,-1.679,pink,true,.15);
  // Blanket belongs to the unused tip, rather than covering a seat anchor.
  const throwTop=soft(back,.225,.145,.012,3.275,.329,-1.776,pink,.021,.003);
  throwTop.rotation.y=-.17;
  const throwEnd=soft(back,.215,.105,.010,3.270,.279,-1.858,pink,.020,.003);
  throwEnd.rotation.x=-1.31;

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
