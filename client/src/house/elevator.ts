import * as THREE from "three";
import { FLOOR_Y, LAYOUT } from "./villaConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 老巴黎客梯：保留原井道尺寸、三层停靠和开门朝向。
 * 细哑铜骨架、奶油色下围板与开敞玻璃，浅拱门楣只出现在入口面。
 */
export function buildElevator(m: Materials): GroupMap {
  const G: GroupMap = {};
  const el = LAYOUT.elevator;
  const cx = (el.x0 + el.x1) / 2;
  const cz = (el.z0 + el.z1) / 2;
  const w = el.x1 - el.x0, d = el.z1 - el.z0;
  // This material belongs to this villa's lift only; keep the scene's other brass intact.
  const metal = m.elevatorTrim;
  metal.color.setHex(0xa49680);
  metal.roughness = .84;
  metal.metalness = 0;
  const ivory = m.trim;
  const post = .035;
  const knee = .35;

  const tube = (pts: THREE.Vector3[], r: number, mat: THREE.Material, segments = 20) => {
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments, r, 6, false), mat);
  };

  function lowerPanel(parent: THREE.Group, span: number, x: number, y: number, z: number, leaf = false) {
    const height = leaf ? .251 : .279;
    const panel = box(span, height, .032, ivory, x, y, z);
    panel.name = leaf ? "paris_lift_door_kickplate" : "paris_lift_plinth";
    parent.add(panel);
    // Slim raised surround on the outward face; no duplicate coplanar planes.
    for (const s of [-1, 1]) {
      if (span < .065) continue;
      parent.add(box(span - .054, .012, .009, ivory, x, y + s * (height / 2 - .034), z + .017));
      parent.add(box(.012, height - .08, .009, ivory, x + s * (span / 2 - .032), y, z + .017));
    }
  }

  function entry(parent: THREE.Group, span: number, height: number, isEast: boolean) {
    const g = new THREE.Group();
    g.name = isEast ? "paris_lift_east_entry" : "paris_lift_south_entry";
    g.position.set(isEast ? el.x1 + .008 : cx, 0, isEast ? cz : el.z1 + .008);
    g.rotation.y = isEast ? Math.PI / 2 : 0;
    g.userData.openingWidth = span;
    g.userData.openingHeight = height;
    const half = span / 2;
    const headY = height - .018;
    const rise = isEast ? .065 : .115;
    for (const x of [-half, half]) {
      g.add(box(.022, headY, .023, metal, x, headY / 2, 0));
    }
    // Two leaves, with their vintage upper grilles meeting at a fine centre seam.
    for (const s of [-1, 1]) {
      const x = s * half / 2;
      lowerPanel(g, half - .024, x, .178, 0, true);
      g.add(box(half - .020, .021, .023, metal, x, knee, .001));
      g.add(box(.012, .27, .023, metal, s * .011, .158, .001));

      // Echo the arch on each half of the grille without a wall of vertical bars.
      const step = half * .27;
      const endY = headY + rise * (1 - (x / half) ** 2);
      g.add(box(.012, endY - knee - .016, .014, metal, x, (knee + endY) / 2 + .006, 0));
      const p = (xx: number, yy: number) => new THREE.Vector3(x + s * xx, yy, .004);
      g.add(tube([p(-step, knee + .015), p(-step, knee + .21),
        p(-step * .73, knee + .30), p(0, knee + .34), p(step * .42, knee + .29)], .0075, metal, 12));
      // Rounded, understated pull; distinct at the two inner door edges.
      g.add(box(.013, headY + rise - knee, .016, metal, s * .019, (knee + headY + rise) / 2, 0));
      g.add(box(.027, .064, .014, metal, s * .029, .744, .011));
    }

    // A segmental arch (narrower on the low attic landing), not a rectangular beam.
    const crown = (side: number, offset: number) => {
      const pts = Array.from({length: 9}, (_, i) => {
        const t = (i - 4) / 4;
        return new THREE.Vector3(t * (half + side), headY + rise * (1 - t * t) + offset, 0);
      });
      return pts;
    };
    g.add(tube(crown(.002, 0), .014, metal, 22));
    g.add(tube(crown(.018, .031), .011, ivory, 22));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(span - .036, headY - knee - .015), m.glassElevator);
    glass.position.set(0, (headY + knee) / 2, -.014);
    glass.renderOrder = 12;
    glass.userData.glassLayer = "elevator";
    g.add(glass);
    parent.add(g);
  }

  const floors = [
    { name: "elevator_f1", y0: FLOOR_Y.f1, y1: FLOOR_Y.f2 },
    { name: "elevator_f2", y0: FLOOR_Y.f2, y1: FLOOR_Y.f3 },
    { name: "elevator_f3", y0: FLOOR_Y.f3, y1: 7.15 },
  ] as const;
  for (const f of floors) {
    const g = new THREE.Group();
    const h = f.y1 - f.y0;
    g.name = f.name;
    g.position.y = f.y0;
    g.userData = { fullH: h, baseY: f.y0, segment: true };
    G[f.name] = g;
    const attic = f.name === "elevator_f3";
    const crownY = attic ? h - .06 : h - .014;
    for (const [x, z] of [[el.x0,el.z0],[el.x1,el.z0],[el.x0,el.z1],[el.x1,el.z1]] as const) {
      g.add(box(post, crownY - .08, post, metal, x, (crownY + .08) / 2, z));
      g.add(box(.060, .096, .060, ivory, x, .048, z));
      g.add(box(.051, .026, .051, ivory, x, crownY - .019, z));
    }
    const sides = [
      { x:cx,z:el.z1,angle:0,span:w,door:!attic },
      { x:el.x1,z:cz,angle:Math.PI/2,span:d,door:attic },
      { x:cx,z:el.z0,angle:Math.PI,span:w,door:false },
      { x:el.x0,z:cz,angle:-Math.PI/2,span:d,door:false },
    ];
    for (const face of sides) {
      const side = new THREE.Group();
      side.position.set(face.x, 0, face.z);
      side.rotation.y = face.angle;
      const span = face.span - post - .012;
      side.add(box(span,.020,.028,metal,0,crownY-.004,0));
      if (!face.door) {
        lowerPanel(side, span, 0, .172, 0);
        side.add(box(span,.023,.025,metal,0,knee,0));
        const upper = crownY - knee - .023;
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(span,upper),m.glassElevator);
        glass.position.set(0,knee+.011+upper/2,-.009);
        glass.renderOrder=12;
        glass.userData.glassLayer="elevator";
        side.add(glass);
      } else {
        const doorW=attic?.75:.70;
        const cheeks=(span-doorW)/2;
        if(cheeks>.04)for(const s of [-1,1]) {
          lowerPanel(side,cheeks-.01,s*(doorW/2+cheeks/2),.172,0);
        }
      }
      g.add(side);
    }
    entry(g,attic?.75:.70,attic?1.50:1.85,attic);
    // Original two north guides remain tucked just inside the wall of the shaft.
    for (const rx of [.7,1.1]) g.add(box(.016,crownY,.016,ivory,rx,crownY/2,-2.55));
  }

  // The car keeps the same position and outer envelope/flange clearance as before.
  const car = new THREE.Group();
  car.name = "paris_lift_car";
  car.position.set(cx, 0, cz);
  car.add(box(.85,.06,1.2,ivory,0,.03,0));
  car.add(box(.85,.04,1.2,ivory,0,1.88,0));
  for (const [x,z] of [[-.37,-.55],[.37,-.55],[-.37,.55],[.37,.55]] as const) {
    car.add(box(.018,1.80,.018,ivory,x,.962,z));
  }
  for (const z of [-.55,.55]) car.add(box(.73,.017,.019,metal,0,.35,z));
  G.elevator_f1!.add(car);

  // An inset ivory canopy with a shallow edge in lieu of the heavy stacked cap.
  const cap = G.elevator_f3!;
  cap.add(box(.88,.026,1.23,ivory,cx,1.567,cz));
  for (const z of [el.z0 + .026,el.z1 - .026]) cap.add(box(.864,.026,.026,metal,cx,1.534,z));
  for (const x of [el.x0 + .026,el.x1 - .026]) cap.add(box(.026,.026,1.168,metal,x,1.534,cz));
  cap.add(cyl(.080,.080,.018,m.lampElevatorCrown,cx,1.543,cz,12));

  const shaft = new THREE.Group();
  shaft.name = "elevator_shaft";
  shaft.userData = { fullH: 1, baseY: 0, neverCut: true };
  shaft.add(G.elevator_f1!,G.elevator_f2!,G.elevator_f3!);
  shaft.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
  G.elevator_shaft = shaft;
  return G;
}
