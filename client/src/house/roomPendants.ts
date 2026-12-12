import * as T from "three";
import type { Materials } from "./materials";

export type RoomPendant = "rose-crystal" | "macaron-kitchen" | "macaron-dining" |
  "petalled-blossom" | "pleated-linen" | "crescent" | "star";
type P=[number,number,number];

export function addRoomPendant(
  parent:T.Group,m:Materials,style:RoomPendant,x:number,ceiling:number,z:number,drop:number,
):T.Group {
  const g=new T.Group();g.name="room_pendant_"+style;
  g.position.set(x,ceiling,z);parent.add(g);
  function mesh(geo:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0){
    const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.castShadow=false;o.receiveShadow=false;
    g.add(o);return o;
  }
  const cylinder=(a:number,b:number,h:number,y:number,mat:T.Material,n=6,x=0,z=0)=>
    mesh(new T.CylinderGeometry(a,b,h,n,1,true),mat,x,y,z);
  const lathe=(pts:readonly (readonly [number,number])[],mat:T.Material,n:number,x=0,y=0,z=0)=>
    mesh(new T.LatheGeometry(pts.map(([r,v])=>new T.Vector2(r,v)),n),mat,x,y,z);
  const disc=(r:number,y:number,mat:T.Material,n=8,x=0,z=0,down=true)=>{
    const a=mesh(new T.CircleGeometry(r,n),mat,x,y,z);
    a.rotation.x=down?Math.PI/2:-Math.PI/2;return a;
  };
  function pipe(a:P,b:P,r:number,n=4){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A);
    const o=mesh(new T.CylinderGeometry(r,r,v.length(),n,1,true),m.gold);
    o.position.copy(A).addScaledVector(v,.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  }
  function faces(pos:number[],mat:T.Material){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
    mesh(geo,mat);
  }
  function solidOutline(pts:readonly (readonly [number,number])[],thick:number,mat:T.Material,x:number,y:number,z:number,a=0){
    const shape=new T.Shape();shape.moveTo(...pts[0]!);for(const p of pts.slice(1))shape.lineTo(...p);shape.closePath();
    const geo=thick===0?new T.ShapeGeometry(shape,1):new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false,curveSegments:1});
    const o=mesh(geo,mat,x,y,z);
    o.rotation.y=a;return o;
  }
  const split=(a:P,b:P,c:P,d:P,list:number[])=>list.push(...a,...b,...c,...a,...c,...d);
  const y=-drop;
  cylinder(.008,.010,drop,-drop/2,m.gold,5);
  // None of the fixtures reaches below the old lantern’s yCeiling-drop-.114-.08.
  if(style==="rose-crystal"){
    cylinder(.018,.039,.052,y+.006,m.gold,6);
    disc(.030,y-.025,m.gold,6);
    cylinder(.009,.011,.036,y-.033,m.gold,5);
    for(let i=0;i<3;i++){
      const a=.16+i*Math.PI*2/3,ca=Math.cos(a),sa=Math.sin(a);
      const at=(r:number,h:number):P=>[ca*r,y+h,sa*r];
      pipe(at(.010,-.013),at(.094,-.073),.006,4);
      pipe(at(.094,-.073),at(.166,-.052),.006,4);
      pipe(at(.166,-.052),at(.175,-.019),.005,4);
      cylinder(.033,.023,.017,y-.021,m.gold,5,ca*.175,sa*.175);
      cylinder(.012,.018,.042,y+.006,m.lampWarm,5,ca*.175,sa*.175);
      mesh(new T.OctahedronGeometry(1).scale(.018,.036,.018).rotateY(a),i%2?m.pinkDoor:m.shutterPink,ca*.119,y-.105,sa*.119);
    }
    mesh(new T.OctahedronGeometry(1).scale(.031,.051,.031),m.shutterPink,0,y-.095,0);
    return g;
  }
  if(style==="macaron-kitchen"||style==="macaron-dining"){
    const small=style==="macaron-kitchen",r=small?.092:.109,h=y-.065;
    cylinder(.012,r*.332,.017,y-.002,m.gold,8);
    lathe([[r*.92,-.016],[r,.003],[r*.93,.032],[r*.33,.063]],m.pinkDoor,8,0,h);
    lathe([[r*.45,-.060],[r*.88,-.044],[r*.95,-.027]],m.shutterPink,8,0,h);
    cylinder(r*.942,r*.95,.010,h-.022,m.stoneCap,8);
    disc(r*.44,h-.058,m.lampWarm,8);
    return g;
  }
  if(style==="petalled-blossom"){
    cylinder(.012,.034,.021,y-.004,m.gold,7);
    const petalA:number[]=[],petalB:number[]=[],liner:number[]=[];
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5,at=(r:number,h:number,t:number):P=>
        [Math.cos(a+t)*r,y+h,Math.sin(a+t)*r];
      const A=at(.026,0,-.55),B=at(.026,0,.55),C=at(.104,-.070,.57),D=at(.104,-.069,-.57);
      const lipL=at(.113,-.080,-.33),lipR=at(.112,-.080,.33);
      const lob=at(.119,-.087,0), base=at(.028,-.008,0);
      const arr=i%2?petalA:petalB;
      const facets:[P,P,P][]=[[A,B,base],[A,base,D],[B,C,base],[D,base,lipL],[lipL,base,lob],[base,lipR,lob],[base,C,lipR]];
      for(const [u,v,w] of facets){
        arr.push(...u,...v,...w);
        // Reverse the outer sheet for a soft inner cup without a second draw.
        liner.push(...u,...w,...v);
      }
    }
    faces(petalA,m.shutterPink);faces(petalB,m.pinkDoor);faces(liner,m.stoneCap);
    disc(.041,y-.068,m.lampWarm,8);
    return g;
  }
  if(style==="pleated-linen"){
    const ivory:number[]=[],fold:number[]=[];
    const at=(i:number,r:number,h:number):P=>{
      const a=i*Math.PI/8;
      return [Math.cos(a)*(i%2?r*.91:r),y+h,Math.sin(a)*(i%2?r*.91:r)];
    };
    for(let i=0;i<16;i++){
      const arr=i%2?fold:ivory;
      split(at(i,.120,-.127),at(i,.063,-.002),at(i+1,.063,-.002),at(i+1,.120,-.127),arr);
    }
    faces(ivory,m.stoneCap);faces(fold,m.stone);
    cylinder(.061,.059,.015,y+.003,m.gold,8);
    disc(.110,y-.128,m.stoneCap,12);
    disc(.064,y-.129,m.lampWarm,10);
    return g;
  }
  // Same two attic rod roots; one little crescent, one star, with tiny
  // fixed stars supported by gold clasps. Shapes are opaque cut metal.
  const star=(r:number):[number,number][]=>Array.from({length:10},(_,i)=>{
    const a=Math.PI/2+i*Math.PI/5,l=i%2?r*.45:r;
    return [Math.cos(a)*l,Math.sin(a)*l];
  });
  const tiny=star(.029),yCenter=y-.081;
  if(style==="crescent"){
    const moon:[number,number][]=[[-.009,.073],[-.044,.063],[-.069,.037],[-.078,.006],
      [-.071,-.032],[-.045,-.060],[-.012,-.071],[.031,-.062],[.057,-.040],[.061,-.018],
      [.034,-.037],[.004,-.037],[-.021,-.024],[-.033,-.002],[-.033,.030],[-.024,.053]];
    solidOutline(moon,.018,m.gold,0,yCenter,-.008,.22);
    const scaled=moon.map(([x,v])=>[x*.76,v*.77] as const);
    solidOutline(scaled,0,m.lampWarm,-.008,yCenter+.002,.019,.22);
    pipe([0,y+.012,0],[-.032,yCenter+.062,-.006],.006,3);
    pipe([.020,y-.012,0],[.077,y-.080,0],.004,3);
    solidOutline(tiny,.010,m.stoneCap,.077,y-.095,-.005,.24);
  }else{
    solidOutline(star(.071),.021,m.gold,0,yCenter,-.010,-.17);
    solidOutline(star(.052),0,m.lampWarm,0,yCenter,.020,-.17);
    pipe([0,y+.007,0],[0,yCenter+.066,0],.005,3);
    pipe([-.012,y-.017,0],[-.081,y-.080,0],.004,3);
    solidOutline(tiny,.010,m.shutterPink,-.081,y-.096,-.004,-.15);
  }
  return g;
}
