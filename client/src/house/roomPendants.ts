import { ceilingRose } from "./ceiling";
import * as T from "three";
import type { Materials } from "./materials";

export type RoomPendant = "rose-crystal" | "macaron-kitchen" | "rose-bouquet" |
  "princess-bow" | "brass-bud" | "crescent" | "star";
type P=[number,number,number];
const turn=2*Math.PI;

// All pieces share the furniture material buckets. No new point lights, extra
// shadow casters, transparent crystals, or separate animation passes.
function fittings(g:T.Group,m:Materials){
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
  function pipe(a:P,b:P,r=.005,n=4){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A);
    const o=mesh(new T.CylinderGeometry(r,r,v.length(),n,1,true),m.gold);
    o.position.copy(A).addScaledVector(v,.5);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
  }
  function crystal(p:P,r:number,h:number,mat:T.Material=m.lampWarm){
    return mesh(new T.OctahedronGeometry(1).scale(r,h,r),mat,...p);
  }
  // Convex folded sheets with two opaque faces: the room can be orbited.
  function fold(c:P,rim:P[],tone:"rose"|"ivory",accent=false){
    const pos:number[]=[],uv:number[]=[];
    const tag=tone==="rose"?-41:-42;
    rim.forEach((a,i)=>{
      const b=rim[(i+1)%rim.length]!;
      pos.push(...c,...a,...b,...c,...b,...a);
      const edge=accent ? .28 : .43;
      uv.push(tag,.74,tag,edge,tag,edge,tag,.64,tag,edge,tag,edge);
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();mesh(geo,m.lampWarm);
  }
  return {mesh,cylinder,lathe,disc,pipe,crystal,fold};
}

export function addRoomPendant(
  parent:T.Group,m:Materials,style:RoomPendant,x:number,ceiling:number,z:number,drop:number,
):T.Group {
  // The common bulb batch has no texture. Reserve two UV codes exclusively for
  // the folded glass. Only those faces get rose/ivory tint; all existing bulbs
  // use their original material, intensity and program path unchanged.
  if(!m.lampWarm.userData.linenTint){
    m.lampWarm.userData.linenTint=true;
    m.lampWarm.customProgramCacheKey=()=>"villa-linen-tint-1";
    m.lampWarm.onBeforeCompile=shader=>{
      shader.vertexShader="varying vec2 vLampLinen;\n"+shader.vertexShader.replace(
        "#include <uv_vertex>","#include <uv_vertex>\n vLampLinen=uv;");
      shader.fragmentShader="varying vec2 vLampLinen;\n"+shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",`#include <emissivemap_fragment>
        if(vLampLinen.x <= -40.5 && vLampLinen.x >= -42.5) {
          bool rose = vLampLinen.x > -41.5;
          diffuseColor.rgb *= rose ? vec3(1.,.75,.73) : vec3(1.,.97,1.);
          totalEmissiveRadiance *= vLampLinen.y * (rose ? vec3(.91,.81,.84) : vec3(.79,1.0,1.23));
        }`);
    };
  }
  if(style==="rose-bouquet"||style==="rose-crystal"||style==="macaron-kitchen"||style==="princess-bow")
    ceilingRose(parent,m,x,ceiling-.005,z);
  const g=new T.Group();g.name="room_pendant_"+style;
  g.position.set(x,ceiling,z);parent.add(g);
  const {mesh,cylinder,lathe,disc,pipe,crystal,fold}=fittings(g,m);
  const y=-drop;
  // The shade/bulb, rather than the ceiling mount, is the local light origin.
  // Main lighting: the salon chandelier, upstairs workroom and a gentler
  // kitchen pendant. The dining and sunroom pendants are ambient.
  const main=style==="rose-crystal"||style==="brass-bud"||style==="macaron-kitchen";
  g.userData.roomLamp={y:y-(style==="macaron-kitchen"?.12:style==="rose-crystal"?.02:.06),range:main?3.75:3.05,power:main?1.53:1.05,kind:"pendant",priority:main?9:4,main};
  // Preserve the exact support height even when a shade grows wider.
  const stemLength=drop-((style==="star"||style==="crescent") ? .115 : 0);
  cylinder(.009,.011,stemLength,-stemLength/2,m.gold,5);
  cylinder(.053,.024,.035,-.017,m.gold,8);
  const radial=(a:number,r:number,h:number):P=>[Math.cos(a)*r,y+h,Math.sin(a)*r];
  if(style==="rose-crystal"){
    lathe([[.004,-.137],[.047,-.088],[.033,-.046],[.064,-.012],[.013,.062]],m.gold,8,0,y);
    for(let i=0;i<6;i++){
      const a=(i+.25)*turn/6;
      const at=(r:number,h:number)=>radial(a,r,h);
      // A curved six-arm lower crown and a higher set of three rose cups.
      const path=[at(.023,-.051),at(.116,-.113),at(.204,-.103),at(.277,-.039),at(.285,.009)];
      for(let j=1;j<path.length;j++)pipe(path[j-1]!,path[j]!,.008);
      const cup=(r:number,h:number)=>{
        const [xx,yy,zz]=at(r,h);
        cylinder(.043,.019,.034,yy,m.windowTrim,7,xx,zz);
        cylinder(.045,.045,.010,yy+.016,m.gold,7,xx,zz);
        crystal([xx,yy+.045,zz],.024,.053);
      };
      cup(.285,.012);
      if(i%2===0){
        pipe(at(.009,.035),at(.125,.010),.007);
        pipe(at(.125,.010),at(.151,.083),.007);cup(.151,.083);
      }
      const swag=radial(a+turn/12,.222,-.077);
      pipe(at(.280,.010),swag,.004,3);
      pipe(swag,radial(a+turn/6,.280,.010),.004,3);
      crystal([swag[0],swag[1]-.037,swag[2]],.021,.043,m.stoneCap);
      pipe(at(.116,-.112),at(.116,-.155),.004,3);
      crystal(at(.116,-.175),.022,.039,i%2?m.windowTrim:m.lampWarm);
    }
    crystal(atCenter(-.176),.043,.075);
    return g;
  }
  function atCenter(h:number):P{return [0,y+h,0];}
  if(style==="macaron-kitchen"){
    const r=.092,h=y-.065;
    cylinder(.012,r*.332,.017,y-.002,m.gold,8);
    lathe([[r*.92,-.016],[r,.003],[r*.93,.032],[r*.33,.063]],m.stoneCap,8,0,h);
    lathe([[r*.45,-.060],[r*.88,-.044],[r*.95,-.027]],m.windowTrim,8,0,h);
    cylinder(r*.942,r*.95,.010,h-.022,m.stoneCap,8);
    disc(r*.44,h-.058,m.lampWarm,8);
    return g;
  }
  if(style==="rose-bouquet"||style==="brass-bud"){
    const roses=style==="rose-bouquet";
    cylinder(.024,.049,.055,y+.006,m.gold,8);
    // Overlapping spirals of cupped petals, with an illuminated centre.
    function flower(p:P,r:number,phase:number){
      const place=(a:number,d:number,h:number):P=>[p[0]+Math.cos(a)*r*d,p[1]+r*h,p[2]+Math.sin(a)*r*d];
      const n=roses?5:8;
      for(let i=0;i<n;i++){
        const a=phase+i*turn/n;
        const half=turn/n*.55;
        const edge=roses?-.63:-.75;
        const ring=[place(a-half,.24,.01),place(a-half,.97,edge+.23),place(a-.12,1,edge),
          place(a+half,.93,edge+.19),place(a+half,.22,.01)];
        fold(place(a,.88,edge+.40),ring,roses?"rose":"ivory",i%2===0);
        if(!roses){
          pipe(place(a,.09,0),place(a,.81,-.30),.005);
          pipe(place(a,.81,-.30),place(a,1,edge),.005);
          crystal(place(a,1,edge-.025),.013,.022);
        }
      }
      lathe([[.10*r,-.94*r],[.42*r,-.83*r],[.47*r,-.52*r],[.14*r,0]],m.lampWarm,7,...p);
      disc(.11*r,p[1]-.936*r,m.lampWarm,7,p[0],p[2]);
    }
    if(roses){
      for(let i=0;i<5;i++){
        const a=i*turn/5;
        pipe(atCenter(.020),radial(a,.15,-.044),.009);
        flower(radial(a,.15,-.043),.088,a+.42);
      }
      cylinder(.015,.018,.107,y-.058,m.gold,6);
      flower(atCenter(-.109),.091,.45);
    }else flower(atCenter(-.014),.224,.12);
    return g;
  }
  if(style==="princess-bow"){
    // Two intersecting feathered cream planes share the existing halo material.
    // They follow the cutaway-mounted pendant and add no point light.
    for(const a of [0,Math.PI/2]){
      const glow=mesh(new T.PlaneGeometry(.66,.56),m.halo,0,y-.05,0);
      glow.rotation.y=a;glow.renderOrder=14;glow.userData.skipVillaPicking=true;glow.raycast=()=>{};
    }
    cylinder(.019,.058,.050,y+.010,m.gold,8);
    // A full double-faced ribbon, folded around a faceted central clasp.
    for(const sign of [-1,1]){
      const p=(xx:number,h:number,d:number):P=>[xx*sign,y+h,d];
      for(const side of [-1,1]){
        const rim=[p(.008,.012,0),p(.154,.108,.026*side),p(.216,.086,.022*side),
          p(.235,.012,0),p(.205,-.074,.017*side),p(.135,-.061,.010*side),p(.008,-.013,0)];
        fold(p(.150,.011,side*.104),rim,"rose");
        pipe(p(.025,.005,.007*side),p(.151,.011,.086*side),.005);
      }
      fold(p(.087,-.106,.037),[p(.024,-.012,0),p(.070,-.038,.016),p(.148,-.157,.042),
        p(.102,-.145,.012),p(.069,-.176,.032)],"rose",true);
      for(const side of [-1,1]){
        const xx=.166,zz=.045*side;
        pipe(p(xx,-.023,zz),p(xx,-.112,zz),.004,3);
        crystal(p(xx,-.137,zz),.025,.046);
      }
    }
    crystal(atCenter(0),.066,.059,m.gold);
    crystal(atCenter(-.078),.078,.078);
    crystal(atCenter(-.173),.031,.060,m.stoneCap);
    return g;
  }
  // Two roof anchors, with the warm inset on both sides of each silhouette.
  const star=(r:number):[number,number][]=>Array.from({length:10},(_,i)=>{
    const a=Math.PI/2+i*Math.PI/5,l=i%2?r*.47:r;
    return [Math.cos(a)*l,Math.sin(a)*l];
  });
  const moon:[number,number][]=[[-.009,.073],[-.044,.063],[-.069,.037],[-.078,.006],
    [-.071,-.032],[-.045,-.060],[-.012,-.071],[.031,-.062],[.057,-.040],[.061,-.018],
    [.034,-.037],[.004,-.037],[-.021,-.024],[-.033,-.002],[-.033,.030],[-.024,.053]];
  const crescent=style==="crescent",s=crescent?1.76:1.61;
  const center=y-.019;
  function silhouette(points:[number,number][],cx:number,cy:number,cz:number,scale:number,thick:number,mat:T.Material){
    const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(u*scale,v*scale)));
    shape.closePath();
    return mesh(new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false,curveSegments:1}),mat,cx,cy,cz-thick/2);
  }
  const outline=crescent?moon:star(.073);
  const hanger=crescent?-.038:0;
  pipe(atCenter(.146),[hanger,center+.061*s,0],.008);
  silhouette(outline,0,center,0,s,.026,m.gold);
  silhouette(outline,crescent?-.013:0,center,0,s*.80,.029,m.sleepDecor);
  for(const side of [-1,1]){
    const px=side*.157,level=side>0?-.070:-.123;
    pipe(atCenter(.122),[px,y+.084,0],.006);
    pipe([px,y+.084,0],[px,y+level+.043,0],.0035,3);
    silhouette(star(.049),px,y+level,0,1,.016,side>0?m.lampWarm:m.windowTrim);
    crystal([px,y+level-.056,0],.015,.030,m.stoneCap);
  }
  return g;
}

/** The lamps sit midway between opposite laptops, clear of all four mats. */
export function addStudioLamp(parent:T.Group,m:Materials,x:number,top:number,z:number){
  const g=new T.Group();g.name="studio_vintage_desk_lamp";g.position.set(x,top,z);parent.add(g);
  g.userData.roomLamp={y:.235,range:1.60,power:.72,kind:"table",priority:2};
  const {lathe,disc,cylinder,crystal}=fittings(g,m);
  lathe([[.056,0],[.056,.010],[.034,.020],[.013,.030],[.010,.105],[.024,.124],[.013,.166],[.012,.241]],m.gold,9);
  cylinder(.012,.016,.055,.209,m.stoneCap,8);
  lathe([[.111,.215],[.106,.247],[.067,.310],[.023,.325]],m.stoneCap,12);
  cylinder(.111,.111,.010,.215,m.gold,12);
  disc(.109,.216,m.lampWarm,12);
  cylinder(.025,.026,.014,.325,m.gold,8);
  crystal([0,.342,0],.015,.022,m.windowTrim);
}
