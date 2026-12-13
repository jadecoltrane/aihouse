import { BreathingLights } from "./breathingLights";
import * as T from "three";
import { LAYOUT } from "./villaConfig";
import type { GroupMap } from "./shell";
import { PHASE_LOOK, type DayPhase } from "../houseConfig";

type Pt=[number,number,number];
const tau=2*Math.PI;
const gold=0xd39b56, honey=0xffbf66, milk=0xffe3a2;

/** A single night-only vertex-colour pass. The faint parts lie on the
 * receiving surfaces; no point lights, sprites, shadows or camera copies. */
export function installGardenLights(root:T.Group,groups:GroupMap) {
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
  function pool([x,y,z]:Pt,rx:number,ry:number,power:number,wall=false){
    const ring=(i:number,u:number):Pt=>{
      const a=i*tau/12,dx=rx*Math.cos(a)*u,d=ry*Math.sin(a)*u;
      return wall?[x+dx,y+d,z]:[x+dx,y,z-d];
    };
    for(let i=0;i<12;i++){
      const A=ring(i,.43),B=ring(i+1,.43),C=ring(i+1,1),D=ring(i,1);
      v([x,y,z],milk,power);v(A,honey,power*.43);v(B,honey,power*.43);
      v(A,honey,power*.43);v(D,honey,0);v(C,honey,0);
      v(A,honey,power*.43);v(C,honey,0);v(B,honey,power*.43);
    }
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
  const terrace=positions.length/3;

  // A small champagne wall lantern on the solid pier to the right of the
  // arched door. Keep the door opening, railing and terrace floor clear.
  const x=3.156,y=4.376,z=2.975;
  pool([x,y,z+.012],.221,.486,.56,true);
  const lampZ=z+.120;
  geo(new T.BoxGeometry(.064,.21,.147).translate(x,y,z+.066),gold);
  lantern(x,y-.138,lampZ,.097,.041,.067,gold);
  lantern(x,y,lampZ,.093,.074,.217,milk);
  lantern(x,y+.147,lampZ,.015,.120,.079,gold);
  bead([x,y+.197,lampZ],.023,0xffdd9a);
  const count=positions.length/3;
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
  const glows=new T.Group();
  glows.name="night_glow_sprites";
  const glowAt=(x:number,y:number,z:number,s:number)=>{
    const sp=new T.Sprite(glowMat);
    sp.position.set(x,y,z);
    sp.scale.setScalar(s);
    sp.userData.skipVillaPicking=true;
    sp.raycast=()=>{}; // 光晕不参与拾取射线（Sprite.raycast 缺 camera 会抛错）
    glows.add(sp);
  };
  glowAt(3.156,4.376,3.10,.60);   // 露台壁灯
  glowAt(0.55,2.87,3.60,.55);     // 门厅吊灯
  glowAt(-3.5,4.62,0.58,.50);     // 工作室南墙壁灯一对
  glowAt(-1.3,4.62,0.58,.50);
  glowAt(-3.31,4.36,-3.10,.50);   // 北墙香槟壁灯三盏
  glowAt(1.479,4.36,-3.10,.50);
  glowAt(3.31,4.36,-3.10,.50);
  glowAt(-3.76,2.50,-0.5,.50);    // 西墙侧门壁灯
  glowAt(-1.8,1.88,-5.95,.55);    // 后院花架灯串
  glowAt(-1.8,1.88,-6.65,.55);
  glowAt(-3.78,2.86,-1.1,.50);    // 一楼西墙灯串
  glows.visible=false;
  root.add(glows);
  // Fence lights stay with the neighborhood. Courtyard and wall-dependent
  // sections bookend them, so cutaways need only change a single drawRange.
  const sync=()=>{
    const start=groups.courtyard?.visible?0:outside;
    const wall=groups.wall_2f_s;
    const end=wall?.visible&&wall.scale.y>=1&&groups.slab_2f?.visible?count:terrace;
    geometry.setDrawRange(start,end-start);
  };
  return {
    sync,
    setPhase(phase:DayPhase){
      mesh.visible=phase==="dusk"||phase==="night";
      material.opacity=phase==="dusk"?0.52:1;
      glows.visible=mesh.visible;
      glowMat.opacity=PHASE_LOOK[phase].glowOpacity;
    },
  };
}
