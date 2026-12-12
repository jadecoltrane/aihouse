import { FIRST_FLOOR_PLAN } from "./firstFloorLayout";
import * as T from "three";

/** Northeast end of the north wall, east of the tea-room door. */
export const LIVING_HEARTH={x:FIRST_FLOOR_PLAN.living.x,z:FIRST_FLOOR_PLAN.living.fireplaceZ,widthScale:.72,frontLimit:-2.645} as const;
export const HEARTH_FLAME_NAME="living_hearth_flame";

type Finishes={
  cream:T.Material; trim:T.Material; creamShadow:T.Material; clay:T.Material;
  wood:T.Material; soot:T.Material; inner:T.Material; lining:T.Material; mortar:T.Material; gilt:T.Material;
};
const block=(m:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,name="")=>{
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.name=name;o.receiveShadow=true;return o;
};
const arch=(r:number,spring:number,base:number)=>{
  const shape=new T.Shape();
  shape.moveTo(-r,base);shape.lineTo(r,base);shape.lineTo(r,spring);
  shape.absarc(0,spring,r,0,Math.PI,false);shape.closePath();return shape;
};
function portal(outer:number,inner:number,spring:number,bottom:number) {
  // Continuous jambs and voussoir with a real open centre (not a painted decal).
  const s=new T.Shape();
  s.moveTo(-outer,bottom);s.lineTo(-outer,spring);
  s.absarc(0,spring,outer,Math.PI,0,true);
  s.lineTo(outer,bottom);s.lineTo(inner,bottom);s.lineTo(inner,spring);
  s.absarc(0,spring,inner,0,Math.PI,false);
  s.lineTo(-inner,bottom);s.closePath();return s;
}
const solid=(m:T.Material,shape:T.Shape,z:number,zDepth:number,name:string)=>{
  const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:zDepth,bevelEnabled:false,curveSegments:10}),m);
  mesh.name=name;mesh.position.z=z;mesh.receiveShadow=true;return mesh;
};
function makeFlame(){
  // Two triangles. Both tongues, falloff and hue drift are composited in one pass.
  const surface=new T.PlaneGeometry(.378,.304);
  const material=new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,toneMapped:true,forceSinglePass:true,
    uniforms:{uHearthTime:{value:.42}},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vFire;
      void main(){
        vFire=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec2 vFire;
      uniform float uHearthTime;
      float tongue(vec2 p,float base,float h,float width,float phase,float amp){
        float t=uHearthTime;
        float full=h*(1.+.10*sin(t*2.65+phase)+.024*sin(t*4.8+phase*1.81));
        float y=clamp(p.y/full,0.,1.);
        float curl=sin(y*3.05+t*1.20+phase)*amp*y + .04*y;
        float radius=width*sqrt(max(0.,1.-y))*(.78+.22*sin(y*4.+phase));
        float contour=radius-abs(p.x-base-curl);
        float fade=smoothstep(-.035,.045,contour);
        return fade*(1.-smoothstep(.87,1.,y))*smoothstep(-.02,.09,y);
      }
      void main(){
        vec2 p=vec2(vFire.x*2.-1.,vFire.y);
        float a=tongue(p,-.28,.70,.33,.7,.31);
        float b=tongue(p,.13,.92,.40,2.4,.24);
        float c=tongue(p,.42,.47,.245,4.1,-.18);
        float mask=max(a,max(b,.92*c));
        if(mask<.013) discard;
        #include <logdepthbuf_fragment>
        float core=clamp(tongue(vec2(p.x,p.y*.98),-.12,.41,.32,1.22,.18)*1.15,0.,1.);
        float base=(1.-smoothstep(.18,.72,p.y))*.76;
        vec3 outer=mix(vec3(.53,.052,.012),vec3(.93,.216,.030),base+.16);
        vec3 color=mix(outer,vec3(.93,.55,.132),core*.86);
        gl_FragColor=vec4(color,mask*.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const m=new T.Mesh(surface,material);
  m.name=HEARTH_FLAME_NAME;m.position.set(.012,.254,.168);
  m.castShadow=false;m.receiveShadow=false;
  m.renderOrder=7;
  return m;
}
function log(m:Finishes,w:number,angle:number,x:number,z:number){
  const g=new T.Group();g.name="hearth_detail_log";g.position.set(x,.070,z);
  g.rotation.y=angle;
  const c=new T.Mesh(new T.CylinderGeometry(.033,.032,w,7,1),m.wood);
  c.rotation.z=Math.PI/2;c.receiveShadow=true;g.add(c);
  for(const end of [-1,1]){
    const grain=new T.Mesh(new T.CircleGeometry(.027,7),m.clay);
    grain.rotation.y=end*Math.PI/2;grain.position.x=end*(w/2+.0008);g.add(grain);
  }
  for(const [i,shift] of [-.021,.006,.021].entries()){
    const char=block(m.soot,w*.78,.004,.004,0,.018+Math.cos(i)*.004,shift);
    char.rotation.z=(i-1)*.010;g.add(char);
  }
  return g;
}

export function buildLivingHearth(m:Finishes){
  const g=new T.Group();
  g.name="living_french_hearth";
  g.position.set(LIVING_HEARTH.x,0,LIVING_HEARTH.z);
  g.scale.x=LIVING_HEARTH.widthScale;
  // Project no farther than the existing ember. Backing remains at the shared
  // chimney breast and the attached depth is visible in both full and cutaway views.
  g.add(block(m.creamShadow,.864,.035,.169,0,.0175,.164,"hearth_floor_stone"));
  const cavity=solid(m.lining,arch(.283,.277,.042),.078,.012,"hearth_recess_back");
  g.add(cavity);
  // Pale, warm stonework reads behind the flame, without eliminating depth.
  for(const [y,w,x] of [[.118,.425,-.019],[.200,.454,-.008],[.285,.462,.002],[.362,.404,.006]] as const){
    g.add(block(m.mortar,w,.005,.004,x,y,.094,"hearth_stone_joint"));
  }
  for(const s of [-1,1]){
    g.add(block(m.lining,.029,.291,.105,s*.265,.181,.134,"hearth_lined_jamb"));
    g.add(block(m.trim,.132,.667,.116,s*.336,.386,.143,"mantel_pier"));
    g.add(block(m.cream,.085,.566,.022,s*.337,.400,.212,"mantel_flute_face"));
    for(const fl of [-.026,0,.026]){
      g.add(block(m.creamShadow,.007,.455,.008,s*.337+fl,.391,.225,"mantel_flute"));
    }
    g.add(block(m.creamShadow,.156,.067,.160,s*.337,.074,.157,"mantel_pier_base"));
    g.add(block(m.trim,.149,.051,.137,s*.337,.738,.152,"mantel_pier_cap"));
  }
  g.add(solid(m.creamShadow,portal(.334,.260,.275,.036),.091,.107,"hearth_stone_portal"));
  g.add(solid(m.trim,portal(.315,.262,.275,.039),.195,.017,"hearth_archivolt"));
  const spandrel=new T.Shape();
  spandrel.moveTo(-.334,.275);spandrel.lineTo(-.334,.642);spandrel.lineTo(.334,.642);
  spandrel.lineTo(.334,.275);spandrel.lineTo(.302,.275);
  spandrel.absarc(0,.275,.302,0,Math.PI,false);spandrel.closePath();
  g.add(solid(m.cream,spandrel,.164,.032,"hearth_stone_spandrel"));
  g.add(block(m.cream,.760,.161,.123,0,.694,.142,"mantel_entablature"));
  g.add(block(m.creamShadow,.849,.036,.144,0,.786,.150,"mantel_moulding"));
  g.add(block(m.trim,.911,.064,.170,0,.824,.161,"hearth_top_shelf"));
  // Delicate shallow centre cartouche; all stone surrounds remain matte.
  const cartouche=new T.Mesh(new T.SphereGeometry(.079,11,6),m.creamShadow);
  cartouche.scale.set(1.12,.59,.135);
  cartouche.position.set(0,.705,.208);g.add(cartouche);
  for(const side of [-1,1]){
    const p=new T.Mesh(new T.SphereGeometry(.017,8,5),m.cream);
    p.scale.set(1.75,.64,.49);p.position.set(side*.118,.705,.209);g.add(p);
    const cup=new T.Mesh(new T.CylinderGeometry(.020,.028,.066,9),m.cream);
    cup.position.set(side*.317,.889,.141);g.add(cup);
  }
  const clock=new T.Mesh(new T.CylinderGeometry(.052,.052,.026,14),m.gilt);
  clock.rotation.x=Math.PI/2;clock.position.set(0,.905,.154);g.add(clock);
  const clockFace=new T.Mesh(new T.CircleGeometry(.042,14),m.cream);
  clockFace.position.set(0,.905,.169);g.add(clockFace);
  g.add(block(m.inner,.005,.029,.002,0,.915,.171));
  const minute=block(m.inner,.004,.021,.002,.007,.901,.171);minute.rotation.z=.92;g.add(minute);

  g.add(block(m.lining,.411,.032,.111,0,.049,.142,"hearth_recess_floor"));
  g.add(log(m,.304,-.155,-.043,.161),log(m,.265,.19,.091,.188));
  g.add(makeFlame());
  return g;
}
