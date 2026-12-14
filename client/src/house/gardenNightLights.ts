import {weighted,type PhaseWeights} from "./continuousEnvironment";
import { BreathingLights } from "./breathingLights";
import * as T from "three";
import { LAYOUT } from "./villaConfig";
import type { GroupMap } from "./shell";
import { PHASE_LOOK, type DayPhase } from "../houseConfig";

type Pt=[number,number,number];
const tau=2*Math.PI;
const gold=0xd39b56, milk=0xffe3a2;

/** A single night-only vertex-colour pass. The faint parts lie on the
 * receiving surfaces; no point lights, sprites, shadows or camera copies. */
export function installGardenLights(root:T.Group,groups:GroupMap,entryHaloTex:T.Texture) {
  const positions:number[]=[],rgba:number[]=[],colour=new T.Color();
  const breath=new BreathingLights(positions);
  function v(p:Pt,tint:number,alpha=1){
    colour.setHex(tint);
    positions.push(...p);rgba.push(colour.r,colour.g,colour.b,alpha);
  }
  function geo(g:T.BufferGeometry,tint:number){
    const pos=g.getAttribute("position");
    for(let i=0;i<(g.index?.count??pos.count);i++){
      const j=g.index?.getX(i)??i;
      v([pos.getX(j),pos.getY(j),pos.getZ(j)],tint);
    }
    g.dispose();
  }
  function lantern(x:number,y:number,z:number,top:number,base:number,h:number,tint:number){
    geo(new T.CylinderGeometry(top,base,h,6,1,true).translate(x,y,z),tint);
  }
  // The top garland is the only light decoration on the greenhouse frame.
  // Its ends sit against the cream cornice; the short swags clear the glass.
  const {cx,cz,rGlass}=LAYOUT.sunroom;
  const arc=(u:number,y:number,r:number):Pt=>{
    const a=Math.PI/2+u*Math.PI/8;
    return [cx+r*Math.cos(a),y,cz+r*Math.sin(a)];
  };
  const bead=(pt:Pt,r:number,tint:number)=>geo(new T.OctahedronGeometry(r*1.1,0).translate(...pt),tint);
  const cord=(u:number)=>arc(u,2.794-.067*Math.abs(Math.sin(Math.PI*u)),rGlass+.016);
  for(let i=0;i<=24;i++){
    const a=cord(i/6);
    if(i){
      const b=cord((i-1)/6),p=new T.Vector3(...a),q=new T.Vector3(...b);
      const dir=new T.Vector3().subVectors(q,p);
      const chain=new T.CylinderGeometry(.005,.005,dir.length(),3,1,true);
      chain.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
      geo(chain.translate(...p.lerp(q,.5).toArray()),gold);
    }
    bead([a[0],a[1]-.019,a[2]],i%6?.026:.035,i%3?milk:0xffcc84);
  }

  // Six low spun-brass path lamps beside (not through) the planting.
  // Keep the gate centre and the paved approach entirely free of hardware.
  function stake(x:number,z:number,base:number){
    const h=.32,phase=x*.162+z*.087;
    lantern(x,base+h/2,z,.014,.024,h,0x906b48);
    lantern(x,base+h-.019,z,.056,.027,.037,gold);
    breath.mark(phase,()=>lantern(x,base+h+.045,z,.046,.042,.092,milk));
    lantern(x,base+h+.115,z,0,.071,.050,0xd7a263);
  }
  for(const [x,z] of [[-5.35,6.47],[4.50,6.38],[-2.40,6.30],[2.43,4.18]] as const)stake(x,z,.025);

  // NW rose pergola warm fairy light swags along both eaves beams (x -2.6..-1.0, z -5.95 / -6.65)
  for (const pz of [-5.95, -6.65]) {
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      const px = -2.6 + u * 1.6;
      const py = 1.93 - 0.11 * Math.sin(Math.PI * u);
      breath.mark(px * 0.42 + pz * 0.23, () => bead([px, py, pz], i % 2 === 0 ? .025 : .020, i % 3 === 0 ? 0xffcc84 : milk));
    }
  }
  // Fairy light beads draping over the east pool rose gate & north pergola rose gate arches
  const gateArcLights = (cx: number, cz: number, span: number, alongZ: boolean) => {
    const half = span / 2 - 0.02;
    for (let i = 1; i <= 7; i++) {
      const t = i / 8, a = Math.PI * (1 - t);
      const localX = Math.cos(a) * half, py = 1.94 + Math.sin(a) * 0.56 - 0.03;
      const pt: Pt = alongZ ? [cx, py, cz - localX] : [cx + localX, py, cz];
      breath.mark(pt[0] * 0.3 + pt[2] * 0.3, () => bead(pt, i % 2 ? .024 : .019, i % 3 === 0 ? 0xffcc84 : milk));
    }
  };
  gateArcLights(LAYOUT.fence.x1, 2.375, 1.45, true);
  gateArcLights(-1.8, LAYOUT.fence.z0, 1.40, false);

  // Soft underwater evening glow inside the courtyard fountain basin
  {
    const fp = LAYOUT.fountain;
    const fRing = (i: number, u: number): Pt => {
      const a = i * tau / 16, r = (fp.r - .20) * u;
      return [fp.cx + r * Math.cos(a), .204, fp.cz + r * Math.sin(a)];
    };
    breath.mark(1.4, () => {
      for (let i = 0; i < 16; i++) {
        const A = fRing(i, .48), B = fRing(i + 1, .48), C = fRing(i + 1, 1), D = fRing(i, 1);
        v([fp.cx, .204, fp.cz], 0xd6f6f2, .44); v(A, 0x9ce3e0, .24); v(B, 0x9ce3e0, .24);
        v(A, 0x9ce3e0, .24); v(D, 0x80ccd4, 0); v(C, 0x80ccd4, 0);
        v(A, 0x9ce3e0, .24); v(C, 0x80ccd4, 0); v(B, 0x9ce3e0, .24);
      }
    });
  }

  const outside=positions.length/3;
  stake(-.61,7.86,.016);
  stake(1.70,7.86,.016);
  // Warm string swags along the 1F west wall, above the climbing roses.
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const pz = -2.55 + u * 2.9;
    const py = 2.90 - 0.13 * Math.sin(Math.PI * ((u * 2) % 1));
    breath.mark(pz * 0.37, () => bead([-3.74, py, pz], i % 2 ? .020 : .025, i % 3 === 0 ? 0xffcc84 : milk));
  }
  // Side-porch eave garland: same cord-and-bead make as the sunroom garland
  // above, slung under the west lean-to's outer beam (x≈-5.02, beam soffit
  // y≈2.46) across all three bays, so the side door sits in the same warm
  // string-light family as the greenhouse. Beads + cord only, no point light.
  {
    const porchPt=(u:number):Pt=>[-5.02, 2.44 - 0.06 * Math.abs(Math.sin(Math.PI * u * 3)), -2.80 + u * 3.10];
    for(let i=0;i<=30;i++){
      const a=porchPt(i/30);
      if(i){
        const b=porchPt((i-1)/30),p=new T.Vector3(...a),q=new T.Vector3(...b);
        const dir=new T.Vector3().subVectors(q,p);
        const chain=new T.CylinderGeometry(.0045,.0045,dir.length(),3,1,true);
        chain.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
        geo(chain.translate(...p.lerp(q,.5).toArray()),gold);
      }
      bead([a[0],a[1]-.019,a[2]],i%5?.020:.028,i%3?milk:0xffcc84);
    }
  }
  const count=positions.length/3;
  // The balcony sconce is attached to its wall in shell.ts.
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(rgba,4));
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
  const mesh=new T.Mesh(geometry,material);
  const clock=groups.exterior_neighborhood?.getObjectByName("malibu_night_accents")?.userData.bayFireClock;
  if(clock)breath.install(geometry,material,clock);
  mesh.name="night_garden_and_conservatory";mesh.renderOrder=13;
  mesh.userData.skipVillaPicking=true;mesh.visible=false;
  root.add(mesh);
  // 暖金光晕（Glow Sprite）：壁灯、花架与灯串处各团一团柔光，加色混合、
  // 程序纹理＋共享材质，只在傍晚/夜晚随 glowOpacity 淡入；不加光源不投阴影。
  const glowTex=(()=>{
    const s=64,data=new Uint8Array(s*s*4);
    for(let y=0;y<s;y++)for(let x=0;x<s;x++){
      const d=Math.hypot(x-s/2,y-s/2)/(s/2), a=Math.max(0,1-d)**2, i=(y*s+x)*4;
      data[i]=255;data[i+1]=214;data[i+2]=150;data[i+3]=Math.round(a*255);
    }
    const tex=new T.DataTexture(data,s,s);
    tex.needsUpdate=true;
    return tex;
  })();
  const glowMat=new T.SpriteMaterial({map:glowTex,color:0xffc978,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  // The entry pendant gets its own ivory sprite; other garden lights retain their original amber texture.
  const entryGlowMat=new T.SpriteMaterial({map:entryHaloTex,color:0xffffff,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const glows=new T.Group();
  glows.name="night_glow_sprites";
  const glowAt=(x:number,y:number,z:number,s:number,mat=glowMat)=>{
    const sp=new T.Sprite(mat);
    sp.position.set(x,y,z);
    sp.scale.setScalar(s);
    sp.userData.skipVillaPicking=true;
    sp.raycast=()=>{}; // 光晕不参与拾取射线（Sprite.raycast 缺 camera 会抛错）
    glows.add(sp);
  };
  glowAt(0.55,2.87,3.60,.63,entryGlowMat);     // 门厅吊灯
  glowAt(-1.8,1.88,-5.95,.55);    // 后院花架灯串
  glowAt(-1.8,1.88,-6.65,.55);
  glowAt(-3.78,2.86,-1.1,.50);    // 一楼西墙灯串
  glowAt(-5.05,2.36,-2.2,.48);    // 西棚檐下串灯柔光
  glowAt(-5.05,2.36,-1.25,.48);
  glowAt(-5.05,2.36,-0.3,.48);
  // 屋檐与山墙串灯光晕（主人 2026-12-14 夜晚升级定）：南山墙两道斜线
  // 串灯（shell gableLace，组基 y=5.55、灯线 x .16..3.59 / y 6.20..7.92、
  // z≈3.07）与二楼南檐横线串灯（y≈5.44、z≈3.10）各团柔光，与既有
  // 花架/门廊光晕同一材质同一淡入；等效轻 Bloom，不动后期管线。
  glowAt(1.00,7.00,3.12,.55);     // 南山墙左斜串灯
  glowAt(2.75,7.00,3.12,.55);     // 南山墙右斜串灯
  glowAt(1.87,7.82,3.12,.50);     // 山墙顶串灯
  glowAt(-0.20,5.47,3.13,.50);    // 二楼南檐串灯
  glowAt(1.60,5.47,3.13,.50);
  glowAt(3.20,5.47,3.13,.50);
  glowAt(1.87,7.30,-3.12,.50);    // 北山墙串灯（剖面/背面视角）
  glowAt(3.82,5.42,0,.50);        // 东檐串灯
  glows.visible=false;
  root.add(glows);
  // 地面暖金光斑（主人 2026-12-14 夜晚升级定）：门廊与后院花架下方各
  // 一片径向渐变贴花，零光照开销，随光晕同一节奏淡入。
  const poolMat=new T.MeshBasicMaterial({map:glowTex,color:0xffbe78,transparent:true,opacity:0,depthWrite:false});
  const pools=new T.Group();
  pools.name="night_ground_light_pools";
  const poolAt=(x:number,y:number,z:number,sx:number,sz:number)=>{
    const p=new T.Mesh(new T.CircleGeometry(1,24),poolMat);
    p.rotation.x=-Math.PI/2;
    p.position.set(x,y,z);
    p.scale.set(sx,sz,1);
    p.renderOrder=12;
    p.userData.skipVillaPicking=true;
    p.raycast=()=>{};
    pools.add(p);
  };
  poolAt(0.55,.505,3.95,1.15,1.45);   // 门廊地面
  poolAt(-1.8,.04,-6.30,1.55,1.05);   // 后院花架地面
  pools.visible=false;
  root.add(pools);
  // 萤火虫（主人 2026-12-14 夜晚升级定）：26 颗暖金光点合批成一张
  // Points，散在后院花架、绣球花丛与草坪边；顶点着色器按种子做缓慢
  // 飘浮＋明暗呼吸，时间共用 bayFireClock——reduced motion 时钟冻结，
  // 萤火虫停成固定柔光。只夜晚可见。
  const fireflyClock=clock as {value:number}|undefined;
  const FF=26,ffPos=new Float32Array(FF*3),ffSeed=new Float32Array(FF);
  const ffRand=(i:number)=>{const x=Math.sin(i*39.7+11.3)*43758.5453;return x-Math.floor(x);};
  for(let i=0;i<FF;i++){
    const zone=i<12?0:i<19?1:2; // 0 花架 / 1 前院花丛草坪 / 2 西侧草坪
    const r1=ffRand(i*3+1),r2=ffRand(i*3+2),r3=ffRand(i*3+3);
    const p:Pt=zone===0?[-1.8+(r1-.5)*2.6,.45+r2*1.05,-6.3+(r3-.5)*1.5]
      :zone===1?[(r1-.5)*5.2,.35+r2*.65,6.35+(r3-.5)*.9]
      :[-3.6+r1*1.6,.4+r2*.7,2.2+r3*1.6];
    ffPos.set(p,i*3);
    ffSeed[i]=ffRand(i*7+5);
  }
  const ffGeo=new T.BufferGeometry();
  ffGeo.setAttribute("position",new T.BufferAttribute(ffPos,3));
  ffGeo.setAttribute("aSeed",new T.BufferAttribute(ffSeed,1));
  const ffMat=new T.ShaderMaterial({
    uniforms:{uTime:fireflyClock??{value:0},uTex:{value:glowTex},uOpacity:{value:.9}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float aSeed;
      uniform float uTime;
      varying float vGlow;
      void main(){
        vec3 p=position+vec3(
          sin(uTime*.23+aSeed*41.)*.28,
          sin(uTime*.31+aSeed*29.)*.16,
          cos(uTime*.19+aSeed*53.)*.28);
        float breathe=.55+.45*sin(uTime*(.5+fract(aSeed*3.7)*.7)+aSeed*61.);
        vGlow=breathe;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_PointSize=(820.*(.09+fract(aSeed*7.3)*.06)*breathe)/max(1.,-mv.z);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying float vGlow;
      void main(){
        vec4 tex=texture2D(uTex,gl_PointCoord);
        gl_FragColor=vec4(vec3(1.,.85,.55),tex.a*vGlow*uOpacity);
      }`,
  });
  const fireflies=new T.Points(ffGeo,ffMat);
  fireflies.name="night_fireflies";
  fireflies.frustumCulled=false;
  fireflies.visible=false;
  fireflies.userData.skipVillaPicking=true;
  fireflies.raycast=()=>{};
  root.add(fireflies);
  // Fence lights stay with the neighborhood. Courtyard and wall-dependent
  // sections bookend them, so cutaways need only change a single drawRange.
  const sync=()=>{
    const start=groups.courtyard?.visible?0:outside;
    geometry.setDrawRange(start,count-start);
  };
  return {
    sync,
    dispose(){entryGlowMat.dispose();poolMat.dispose();ffGeo.dispose();ffMat.dispose();},
    setMix(w:PhaseWeights){
      const gain=w[2]*.52+w[3];
      mesh.visible=gain>.001;material.opacity=gain;glows.visible=mesh.visible;
      glowMat.opacity=weighted(w,[0,0,PHASE_LOOK.dusk.glowOpacity,PHASE_LOOK.night.glowOpacity]);
      entryGlowMat.opacity=glowMat.opacity*.55;
      pools.visible=mesh.visible;poolMat.opacity=glowMat.opacity*.5;
      fireflies.visible=w[3]>.001;ffMat.uniforms.uOpacity.value=w[3]*.9;
    },
    setPhase(phase:DayPhase){
      mesh.visible=phase==="dusk"||phase==="night";
      material.opacity=phase==="dusk"?0.52:phase==="night"?1:0;
      glows.visible=mesh.visible;
      glowMat.opacity=PHASE_LOOK[phase].glowOpacity;
      entryGlowMat.opacity=glowMat.opacity*.55;
      pools.visible=mesh.visible;
      poolMat.opacity=PHASE_LOOK[phase].glowOpacity*.5;
      // 萤火虫只夜晚可见（黄昏也不出）。
      fireflies.visible=phase==="night";ffMat.uniforms.uOpacity.value=.9;
    },
  };
}
