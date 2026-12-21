import { BreathingLights } from "./breathingLights";
import { TERRACE_BULB_REFERENCE } from "./indoorLampFinish";
import * as T from "three";
import { GARDEN_LINKS } from "./islandWalk";
import { MALIBU_POOL } from "./malibu";
import { LAYOUT } from "./villaConfig";
import type { GroupMap } from "./shell";
import { PHASE_LOOK, type DayPhase } from "../houseConfig";
import { singlePhase, type PhaseWeights } from "./continuousEnvironment";

type Pt=[number,number,number];
const tau=2*Math.PI;
const gold=0xd39b56, milk=TERRACE_BULB_REFERENCE;

/** A single night-only vertex-colour pass. The faint parts lie on the
 * receiving surfaces; no point lights, sprites, shadows or camera copies. */
export function installGardenLights(root:T.Group,groups:GroupMap,entryHaloTex:T.Texture) {
  const positions:number[]=[],rgba:number[]=[],colour=new T.Color();
  const breath=new BreathingLights(positions);
  function v(p:Pt,tint:number,alpha=1){
    colour.setHex(tint);
    positions.push(...p);rgba.push(colour.r,colour.g,colour.b,alpha);
  }
  function geo(g:T.BufferGeometry,tint:number,alpha=1){
    const pos=g.getAttribute("position");
    for(let i=0;i<(g.index?.count??pos.count);i++){
      const j=g.index?.getX(i)??i;
      v([pos.getX(j),pos.getY(j),pos.getZ(j)],tint,alpha);
    }
    g.dispose();
  }
  // The top garland is the only light decoration on the greenhouse frame.
  // Its ends sit against the cream cornice; the short swags clear the glass.
  const {cx,cz,rGlass}=LAYOUT.sunroom;
  const arc=(u:number,y:number,r:number):Pt=>{
    const a=Math.PI/2+u*Math.PI/8;
    return [cx+r*Math.cos(a),y,cz+r*Math.sin(a)];
  };
  const beadGlowPositions:number[]=[],beadGlowColors:number[]=[];
  const bead=(pt:Pt,r:number,tint:number,gain=1)=>{
    geo(new T.OctahedronGeometry(r*1.1,0).translate(...pt),tint,gain);
    beadGlowPositions.push(...pt);
    beadGlowColors.push(gain,gain,gain);
  };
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
    bead([a[0],a[1]-.019,a[2]],i%6?.026:.035,i%3?milk:0xffcc84,.52);
  }

  // Two permanent opaque lanterns in one batch. Only their lens
  // radiance changes with dusk, night and bedtime; no duplicate overlay.
  const stakeP:number[]=[],stakeN:number[]=[],stakeC:number[]=[],stakeLens:number[]=[];
  const lensGain={value:0};
  function stakePart(x:number,y:number,z:number,top:number,base:number,h:number,tint:number,lens=false){
    const g=new T.CylinderGeometry(top,base,h,6,1,false).translate(x,y,z);
    const p=g.getAttribute("position"),n=g.getAttribute("normal"),c=new T.Color(tint);
    for(let i=0;i<(g.index?.count??p.count);i++){
      const j=g.index?.getX(i)??i;
      stakeP.push(p.getX(j),p.getY(j),p.getZ(j));
      stakeN.push(n.getX(j),n.getY(j),n.getZ(j));
      stakeC.push(c.r,c.g,c.b);stakeLens.push(lens?1:0);
    }
    g.dispose();
  }
  function stake(x:number,z:number,base:number){
    const h=.32;
    stakePart(x,base+h/2,z,.014,.024,h,0x906b48);
    stakePart(x,base+h-.019,z,.056,.027,.037,gold);
    stakePart(x,base+h+.045,z,.046,.042,.092,0xf3e5cd,true);
    stakePart(x,base+h+.115,z,0,.071,.050,0xd7a263);
  }
  // Front-yard pair by the fountain removed 2026-12-16 (Jade): the
  // footing ground-light ring replaced them; east pair stays.
  const stakeSites=[[3.10,6.78],[2.43,4.18]] as const;
  for(const [x,z] of stakeSites)stake(x,z,.025);
  const stakeGeo=new T.BufferGeometry();
  stakeGeo.setAttribute("position",new T.Float32BufferAttribute(stakeP,3));
  stakeGeo.setAttribute("normal",new T.Float32BufferAttribute(stakeN,3));
  stakeGeo.setAttribute("color",new T.Float32BufferAttribute(stakeC,3));
  stakeGeo.setAttribute("stakeLens",new T.Float32BufferAttribute(stakeLens,1));
  const stakeMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});
  stakeMat.name="garden_stake_matte";
  stakeMat.customProgramCacheKey=()=>"garden-stake-lens-v1";
  stakeMat.onBeforeCompile=shader=>{
    shader.uniforms.gardenStakeGain=lensGain;
    shader.vertexShader="attribute float stakeLens; varying float vStakeLens;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\n vStakeLens=stakeLens;");
    shader.fragmentShader="uniform float gardenStakeGain; varying float vStakeLens;\n"+shader.fragmentShader.replace(
      "#include <emissivemap_fragment>","#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.66,.32)*gardenStakeGain*vStakeLens;");
  };
  const stakes=new T.Mesh(stakeGeo,stakeMat);
  stakes.name="garden_lamp_posts";stakes.castShadow=false;stakes.receiveShadow=true;
  stakes.userData.skipVillaPicking=true;
  // A direct root child like the existing night batch; sync follows the
  // courtyard cutaway without inheriting the animated wall transform.
  root.add(stakes);
  const setStakeMix=(w:PhaseWeights,awake=1)=>{lensGain.value=(w[2]*.32+w[3]*1.42)*awake;};

  // Rear arbour moved away from the gate. Use its shared local layout
  // plus world offset; the garlands must travel with the actual beams.
  const rear=LAYOUT.rearArbour;
  for (const pz of rear.beamZ) {
    const swag=(u:number):Pt=>[
      rear.offsetX+T.MathUtils.lerp(rear.beamX0,rear.beamX1,u),
      rear.beamBottom+.004-.10*Math.sin(Math.PI*u),pz
    ];
    for(let i=0;i<=16;i++){
      const pt=swag(i/16);
      if(i){
        const p=new T.Vector3(...swag((i-1)/16)),q=new T.Vector3(...pt);
        const dir=q.clone().sub(p);
        const cord=new T.CylinderGeometry(.0045,.0045,dir.length(),3,1,true);
        cord.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
        geo(cord.translate(...p.lerp(q,.5).toArray()),gold);
      }
      if(i%2===0){
        const r=i%4===0?.025:.020;
        const bulb:Pt=[pt[0],pt[1]-r,pt[2]];
        breath.mark(pt[0]*.42+pz*.23,()=>bead(bulb,r,i%6===0?0xffcc84:milk,.46));
      }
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
      const a = i * tau / 16, r = (fp.waterRadius - .06) * u;
      return [fp.cx + r * Math.cos(a), fp.waterY+.004, fp.cz + r * Math.sin(a)];
    };
    breath.mark(1.4, () => {
      for (let i = 0; i < 16; i++) {
        const A = fRing(i, .48), B = fRing(i + 1, .48), C = fRing(i + 1, 1), D = fRing(i, 1);
        v([fp.cx, fp.waterY+.004, fp.cz], 0xd6f6f2, .055); v(A, 0x9ce3e0, .045); v(B, 0x9ce3e0, .045);
        v(A, 0x9ce3e0, .045); v(D, 0x80ccd4, 0); v(C, 0x80ccd4, 0);
        v(A, 0x9ce3e0, .045); v(C, 0x80ccd4, 0); v(B, 0x9ce3e0, .045);
      }
    });
  }

  // Clockwise in XZ gives +Y normals. The transparent batch is FrontSide.
  const wash=(x:number,y:number,z:number,rx:number,rz:number,alpha:number,dx=0,dz=0,segments=12)=>{
    const ring=(i:number):Pt=>{
      const u=rx*Math.cos(i*tau/segments),v=-rz*Math.sin(i*tau/segments);
      return [x+u,y+dx*u+dz*v,z+v];
    };
    for(let i=0;i<segments;i++){
      // One fan per pool leaves room for the inlays in the same budget.
      v([x,y,z],0xffdba6,alpha);v(ring(i),0xffca88,0);v(ring(i+1),0xffca88,0);
    }
  };
  wash(rear.offsetX+(rear.beamX0+rear.beamX1)/2,.028,-6.30,1.04,.48,.15);
  wash(.55,.058,4.05,1.10,.72,.24);
  // Window-light pools on the lawn (Jade 2026-12-21 scheme): grass near
  // the house is warmed by the lit windows and path lamps, far grass
  // stays cold blue (islandGrass night gain). Same baked wash family,
  // one ellipse per facade, fading to nothing at the rim.
  wash(.6,.032,4.30,3.2,1.28,.18);   // south facade
  wash(4.40,.032,0,1.18,2.6,.16);   // east facade
  wash(-1.7,.032,-3.90,1.9,1.05,.15); // north kitchen/studio windows
  wash(1.8,.032,-5.90,1.7,.96,.14);  // tea-room north windows
  // Reuse the existing stake positions and the same ground wash batch.
  for(const [x,z] of stakeSites){
    wash(x,.033,z,.85,.72,.24);
    beadGlowPositions.push(x,.39,z);
    beadGlowColors.push(1,1,1);
  }
  // Inlaid guide lights: both the hot centre and soft fringe are painted
  // onto the existing paving. Use its slope so neither end floats.
  function inset(x:number,y:number,z:number,rx:number,rz:number,dx=0,dz=0){
    wash(x,y+.009,z,rx,rz,.29,dx,dz,8);
    wash(x,y+.011,z,.104,.104,.98,dx,dz,6);
    beadGlowPositions.push(x,y+.035,z);
    beadGlowColors.push(.88,.82,.70);
  }
  // Gate approaches have straight, level cross-sections. The east path
  // rises towards the pool and the pool exit slopes towards the main walk.
  for(const [a,b,c,d] of GARDEN_LINKS.slice(0,3)){
    const runX=(c[0]+d[0]-a[0]-b[0])*.5,runZ=(c[2]+d[2]-a[2]-b[2])*.5;
    const alongX=Math.abs(runX)>Math.abs(runZ);
    const slope=(c[1]-a[1])/(alongX?runX:runZ);
    for(const [t,u] of [[.24,.25],[.76,.75]] as const){
      const point=(i:number)=>(a[i]!*(1-u)+b[i]!*u)*(1-t)+(c[i]!*(1-u)+d[i]!*u)*t;
      inset(point(0),point(1),point(2),alongX ? .41 : .25,alongX ? .25 : .49,alongX?slope:0,alongX?0:slope);
    }
  }
  const pool=MALIBU_POOL;
  for(const side of [-1,1]){
    inset(pool.x+side*pool.rx*.62,pool.deck,pool.z-pool.rz-.64,.62,.50);
    inset(pool.x+side*pool.rx*.40,pool.deck,pool.z+pool.rz+.56,.49,.39);
  }
  // No freestanding lamps outside the main gate.
  // The old unsupported west-wall bead row is removed; the real porch garland remains.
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
  const glowMat=new T.PointsMaterial({map:glowTex,color:0xffd8a7,vertexColors:true,size:.47,sizeAttenuation:true,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  // The entry pendant gets its own ivory sprite; other garden lights retain their original amber texture.
  const entryGlowMat=new T.SpriteMaterial({map:entryHaloTex,color:0xffffff,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
  const glows=new T.Group();
  glows.name="night_glow_sprites";
  const glowAt=(x:number,y:number,z:number,s:number,mat:T.SpriteMaterial)=>{
    const sp=new T.Sprite(mat);
    sp.position.set(x,y,z);
    sp.scale.setScalar(s);
    sp.userData.skipVillaPicking=true;
    sp.raycast=()=>{}; // 光晕不参与拾取射线（Sprite.raycast 缺 camera 会抛错）
    glows.add(sp);
  };
  glowAt(0.55,2.87,3.60,.86,entryGlowMat);     // 门厅吊灯
  // Replace the six separate garden halos with one camera-facing point
  // batch: each existing fairy-light bead gets its own soft golden halo.
  const beadGlowGeo=new T.BufferGeometry();
  beadGlowGeo.setAttribute("position",new T.Float32BufferAttribute(beadGlowPositions,3));
  beadGlowGeo.setAttribute("color",new T.Float32BufferAttribute(beadGlowColors,3));
  const beadGlows=new T.Points(beadGlowGeo,glowMat);
  beadGlows.name="batched_fairy_light_glows";beadGlows.renderOrder=14;
  beadGlows.userData.skipVillaPicking=true;beadGlows.raycast=()=>{};
  glows.add(beadGlows);
  glows.visible=false;
  root.add(glows);
  // The approach lights follow the courtyard in isolated floor views.
  const sync=()=>{
    const courtyardVisible=!!groups.courtyard?.visible;
    geometry.setDrawRange(0,courtyardVisible?count:0);
    stakes.visible=courtyardVisible;
    // All fairy-light halos belong to the courtyard/building, not the
    // independent outer path lamps. Do not leave them in mid-air in cutaways.
    beadGlows.visible=courtyardVisible;
    for(const child of glows.children)if(child!==beadGlows)child.visible=courtyardVisible;
  };
  return {
    sync,
    setStakeMix,
    dispose(){entryGlowMat.dispose();beadGlowGeo.dispose();glowMat.dispose();glowTex.dispose();},
    setPhase(phase:DayPhase){
      setStakeMix(singlePhase(phase));
      mesh.visible=phase==="dusk"||phase==="night";
      material.opacity=phase==="dusk"?0.52:phase==="night"?1:0;
      glows.visible=mesh.visible;
      glowMat.opacity=PHASE_LOOK[phase].glowOpacity;
      entryGlowMat.opacity=glowMat.opacity*.70;
    },
  };
}
