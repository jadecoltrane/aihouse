import * as THREE from "three";
import { ELEVATOR_SLAB_OPENING, FLOOR_Y, LAYOUT } from "./villaConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 奶油粉的老巴黎客梯，保留原井道、楼层和各层的开口。
 * 大面与竖向轮廓均为象牙白；只在把手与楼层徽牌边用淡金。
 */
export function buildElevator(m: Materials): GroupMap {
  const G: GroupMap = {};
  const el = LAYOUT.elevator;
  const cx = (el.x0 + el.x1) / 2;
  const cz = (el.z0 + el.z1) / 2;
  const w = el.x1 - el.x0, d = el.z1 - el.z0;
  const ivory = m.elevatorTrim;
  ivory.color.setHex(0xf5ede5);
  ivory.roughness = .86;
  ivory.metalness = 0;
  const rose = new THREE.MeshStandardMaterial({color: 0xeac6cd, roughness: .87});
  const roseShade = new THREE.MeshStandardMaterial({color: 0xd8a9b3, roughness: .83});
  const gold = new THREE.MeshStandardMaterial({
    color: 0xf0d9e3,
    roughness: .30,
    metalness: .16,
    emissive: 0xfff0f5,
    emissiveIntensity: .06,
  });
  const post = .039;
  const knee = .359;

  const named = <T extends THREE.Object3D>(o: T, name: string) => { o.name = name; return o; };
  function stroke(pts: THREE.Vector3[], radius: number, mat: THREE.Material, segments = 20) {
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments, radius, 8, false), mat);
  }
  function softlyRounded(width: number, height: number, radius: number, depth: number) {
    const x=width/2, y=height/2;
    const p=new THREE.Shape();
    p.moveTo(-x+radius,-y);p.lineTo(x-radius,-y);
    p.quadraticCurveTo(x,-y,x,-y+radius);p.lineTo(x,y-radius);
    p.quadraticCurveTo(x,y,x-radius,y);p.lineTo(-x+radius,y);
    p.quadraticCurveTo(-x,y,-x,y-radius);p.lineTo(-x,-y+radius);
    p.quadraticCurveTo(-x,-y,-x+radius,-y);
    return new THREE.ExtrudeGeometry(p,{depth,bevelEnabled:false,curveSegments:4}).translate(0,0,-depth/2);
  }
  function lowerPanel(parent: THREE.Group, span: number, x: number, z: number, leaf = false) {
    const height = leaf ? .253 : .281;
    const panel = named(box(span,height,.032,ivory,x,.178,z),leaf?"paris_lift_door_kickplate":"paris_lift_plinth");
    parent.add(panel);
    if (span < .12) return;
    const inset=new THREE.Mesh(softlyRounded(span-.042,height-.067,.026,.012),rose);
    inset.name="paris_lift_rose_inset";
    inset.position.set(x,.178,z+.016);parent.add(inset);
  }
  function glazing(geometry: THREE.BufferGeometry, x: number, y: number, z: number) {
    const glass = named(new THREE.Mesh(geometry,m.glassElevator), "paris_lift_clear_lens");
    glass.position.set(x,y,z);
    glass.renderOrder=12;
    glass.userData.glassLayer = "elevator";
    glass.userData.skipVillaPicking = true;
    return glass;
  }
  function plate(floor: number, y: number) {
    const g=new THREE.Group();
    g.name="paris_lift_floor_plaque";
    g.position.set(0,y,.027);
    const rim=new THREE.Mesh(new THREE.SphereGeometry(1,16,9),gold);
    rim.scale.set(.048,.029,.010);
    g.add(rim);
    const medal=new THREE.Mesh(new THREE.SphereGeometry(1,16,9),ivory);
    medal.scale.set(.040,.022,.008);
    medal.position.z=.006;
    g.add(medal);
    for(let i=0;i<floor;i++){
      g.add(box(.005,.019,.005,roseShade,(i-(floor-1)/2)*.011,0,.015));
    }
    return g;
  }
  function entry(parent: THREE.Group, span: number, height: number, floor: number) {
    const g = new THREE.Group();
    const attic = floor === 3;
    g.name = "paris_lift_south_entry";
    g.position.set(cx, 0, el.z1 + .008);
    g.rotation.y = 0;
    g.userData.openingWidth = span;
    g.userData.openingHeight = height;
    const x=span/2, archY=height-.018, rise=attic?.061:.123;
    const headY=archY+rise;
    for(const a of [-1,1]){
      const edge=cyl(.021,.021,archY,ivory,a*x,archY/2,0,10);
      g.add(edge);
      lowerPanel(g,x-.018,a*x/2,.001,true);
      g.add(box(x-.019,.025,.024,ivory,a*x/2,knee,0));
      // Only the pulls are pale brushed gold; the upper pair shares a single cream stile.
      const pull=cyl(.008,.008,.074,gold,a*.037,.744,.025,10);
      g.add(pull);
      for(const py of [.712,.776]) g.add(box(.030,.012,.022,ivory,a*.033,py,.015));
    }
    g.add(named(box(.021, headY-.026,.028,ivory,0,(headY-.026)/2,0),"paris_lift_cream_center_stile"));
    const path=Array.from({length:13},(_,k)=>{
      const t=(k-6)/6;
      return new THREE.Vector3(t*x,archY+rise*(1-t*t),0);
    });
    g.add(named(stroke(path,.019,ivory,24),"paris_lift_shallow_arch"));
    // Very small pink molding set into the arch; no contrasting bars through the glass.
    g.add(stroke(path.map(p=>p.clone().add(new THREE.Vector3(0,.006,.011))),.008,rose,24));
    for(const s of [-1,1]){
      const curl=(a:number,b:number)=>new THREE.Vector3(s*a,b,.019);
      g.add(stroke([curl(.052,headY-.013),curl(.083,headY-.059),
        curl(.112,headY-.072),curl(.137,headY-.058),curl(.129,headY-.040)],.0078,ivory,16));
    }
    g.add(plate(floor,headY-.028));
    const h=knee+.011, e=x-.018, crown=headY-.02;
    const glass=new THREE.Shape();
    glass.moveTo(-e,h);glass.lineTo(e,h);glass.lineTo(e,archY);
    glass.quadraticCurveTo(0,2*crown-archY,-e,archY);glass.lineTo(-e,h);
    g.add(glazing(new THREE.ShapeGeometry(glass,16),0,0,-.014));
    parent.add(g);
  }

  const floors = [
    { name:"elevator_f1", y0:FLOOR_Y.f1, y1:FLOOR_Y.f2 },
    { name:"elevator_f2", y0:FLOOR_Y.f2, y1:FLOOR_Y.f3 },
    { name:"elevator_f3", y0:FLOOR_Y.f3, y1:7.15 },
  ] as const;
  for (const [i,f] of floors.entries()) {
    const g=new THREE.Group(), attic=i===2, h=f.y1-f.y0;
    g.name=f.name;g.position.y=f.y0;
    g.userData={fullH:h,baseY:f.y0,segment:true};
    G[f.name]=g;
    const crownY=attic?h-.055:h-.018;
    for (const [x,z] of [[el.x0,el.z0],[el.x1,el.z0],[el.x0,el.z1],[el.x1,el.z1]] as const) {
      g.add(named(cyl(post/2,post/2,crownY-.08,ivory,x,(crownY+.08)/2,z,10),"paris_lift_painted_post"));
      g.add(cyl(.029,.032,.096,ivory,x,.048,z,10));
      g.add(cyl(.029,.024,.029,ivory,x,crownY-.024,z,10));
    }
    const sides=[
      { x:cx,z:el.z1,angle:0,span:w,door:true },
      { x:el.x1,z:cz,angle:Math.PI/2,span:d,door:false },
      { x:cx,z:el.z0,angle:Math.PI,span:w,door:false },
      { x:el.x0,z:cz,angle:-Math.PI/2,span:d,door:false },
    ];
    for (const face of sides) {
      const side=new THREE.Group();
      side.position.set(face.x,0,face.z);
      side.rotation.y=face.angle;
      const span=face.span-post-.01;
      if(!attic) side.add(box(span,.018,.024,ivory,0,crownY-.004,0));
      if(!face.door){
        lowerPanel(side,span,0,0);
        side.add(box(span,.029,.034,ivory,0,knee,0));
        const upper=crownY-knee-.028;
        side.add(glazing(new THREE.PlaneGeometry(span,upper),0,knee+.015+upper/2,-.009));
      }else{
        const doorW=.70, cheek=(span-doorW)/2;
        if(cheek>.044) for(const s of [-1,1]) lowerPanel(side,cheek-.01,s*(doorW/2+cheek/2),0);
      }
      g.add(side);
    }
    entry(g,.70,attic?1.50:1.85,i+1);
    for(const rx of [.7,1.1]) g.add(box(.016,crownY,.016,ivory,rx,crownY/2,-2.55));
    // Clear landing mat with subtle pearl-silver border defining the elevator threshold buffer.
    const matW=.68, matD=.34;
    const matX=cx, matZ=el.z1+.22;
    const landingRim=box(matW+.03,0.004,matD+.03,gold,matX,0.002,matZ,false);
    const landingMat=box(matW,0.005,matD,ivory,matX,0.0035,matZ,false);
    landingRim.userData.skipVillaPicking=landingMat.userData.skipVillaPicking=true;
    g.add(landingRim,landingMat);
  }

  const car=new THREE.Group();
  car.name="paris_lift_car";
  car.position.set(cx,FLOOR_Y.f1,cz);
  car.userData={neverCut:true,liftCar:true};
  car.add(box(.85,.055,1.20,ivory,0,.028,0));
  // Size the cabin to 1.46m so it clears all chibi figures while tucking cleanly under the 3F 1.531m canopy.
  car.add(box(.77,.026,1.10,ivory,0,1.46,0));
  car.add(cyl(.15,.15,.012,m.lampElevatorCrown,0,1.442,0,14));
  for(const [x,z] of [[-.37,-.55],[.37,-.55],[-.37,.55],[.37,.55]] as const)
    car.add(cyl(.009,.009,1.40,ivory,x,.745,z,8));
  for(const z of [-.55,.55]) car.add(box(.73,.018,.018,ivory,0,.35,z));
  G.elevator_car = car;

  // Single soft-edged lip, with a pink enamel underside instead of two square factory caps.
  const cap=G.elevator_f3!;
  function canopy(mat:THREE.Material,y:number,width:number,depth:number,thickness:number,r:number) {
    const m=new THREE.Mesh(softlyRounded(width,depth,r,thickness),mat);
    m.rotation.x=-Math.PI/2; m.position.set(cx,y,cz);
    return m;
  }
  cap.add(named(canopy(ivory,1.571,.924,1.274,.038,.109),"paris_lift_rounded_cornice"));
  cap.add(canopy(rose,1.543,.876,1.227,.018,.099));
  cap.add(cyl(.075,.075,.015,m.lampElevatorCrown,cx,1.531,cz,12));

  const shaft = new THREE.Group();
  shaft.name = "elevator_shaft";
  shaft.userData = { fullH: 1, baseY: 0, neverCut: true };
  shaft.add(G.elevator_f1!,G.elevator_f2!,G.elevator_f3!,car);
  shaft.traverse(o=>{ if(o instanceof THREE.Mesh) o.castShadow=false; });
  G.elevator_shaft = shaft;
  return G;
}

/** Presentation-only floor at the exposed cross-section, not a physical
 * obstruction in the glass shaft. Kept out of the assembled scene unless
 * the view isolates a storey. */
export function createElevatorCutFloor() {
  const {x0,x1,z0,z1}=ELEVATOR_SLAB_OPENING;
  // Overlap the slab's narrow clearance so oblique views cannot see
  // terrain through the seam. The top remains just below the slab.
  const edge=.005;
  const mat=new THREE.MeshStandardMaterial({color:0xc7b8bb,roughness:.92});
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(x1-x0+2*edge,.024,z1-z0+2*edge),mat);
  mesh.position.set((x0+x1)/2,0,(z0+z1)/2);
  mesh.name="elevator_cutaway_floor";
  mesh.receiveShadow=false;
  mesh.userData.skipVillaPicking=true;
  return mesh;
}
