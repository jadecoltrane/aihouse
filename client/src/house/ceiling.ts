import * as T from "three";
import { box, type Materials } from "./materials";
import { FLOOR_Y, westLowRoofY } from "./villaConfig";

// 法式奥斯曼叠级石膏线吊顶与雕花灯盘：与吊灯同挂剖视层，零遮挡小人且仰望/俯视均精致。
type Panel=[number,number,number,number];
export function ceilingPanels(parent:T.Group,m:Materials,y:number,upper=false,custom?:Panel[]){
  const panels:Panel[]=custom??(upper
    ? [[1.48,3.42,-2.70,2.70],[.30,1.33,-1.22,2.70]]
    : [[-3.35,-1.29,-2.65,.24],[-1.09,1.35,-1.14,1.04],
       [1.55,3.36,-2.65,1.04],[-1.08,3.36,1.25,2.66],[-1.08,.25,-2.65,-1.35]]);
  const cornerGeo=new T.CylinderGeometry(.044,.052,.024,10);
  const cornerDotGeo=new T.SphereGeometry(.018,7,5);
  for(const [l,r,n,s] of panels){
    const x=(l+r)/2,z=(n+s)/2;
    // 外圈宽石膏叠级顶线 → 中圈柔和奶油内框 → 内圈极细奶白石膏压线
    for(const [gap,w,h,mat] of ([
      [0,.078,.044,m.ceilingTrim],
      [.068,.034,.028,m.ceilingTrim],
      [.118,.014,.018,m.ceilingTrim],
    ] as const)){
      const width=r-l-2*gap,depth=s-n-2*gap;
      if(width<=.24||depth<=.24)continue;
      for(const sign of [-1,1]){
        const horizontal=box(width,h,w,mat,x,y-h/2-.002,z+sign*(depth-w)/2,false);
        const vertical=box(w,h,depth-2*w,mat,x+sign*(width-w)/2,y-h/2-.002,z,false);
        horizontal.receiveShadow=vertical.receiveShadow=false;
        parent.add(horizontal,vertical);
      }
    }
    // 四角雕花石膏角花＋小奶白石膏珠点缀
    const cxOff=(r-l)/2-.125, czOff=(s-n)/2-.125;
    if(cxOff>.18&&czOff>.18){
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const rosette=new T.Mesh(cornerGeo,m.ceilingTrim);
        rosette.position.set(x+sx*cxOff,y-.016,z+sz*czOff);
        rosette.receiveShadow=false;
        parent.add(rosette);
        const bead=new T.Mesh(cornerDotGeo,m.ceilingTrim);
        bead.scale.set(1,.55,1);
        bead.position.set(x+sx*cxOff,y-.028,z+sz*czOff);
        bead.receiveShadow=false;
        parent.add(bead);
      }
    }
  }
}

// 2F study is under its own pitched roof, not the attic slab. Apply
// exactly the same moulding recipe to the solid north and west-south
// roof panels, in their local plane; leave the glazed skylight untouched.
export function studioCeilingPanels(parent:T.Group,m:Materials){
  for(const [l,r,n,s] of [[-3.38,-.18,-2.70,-1.42],[-3.38,-1.76,-1.08,.22]] as Panel[]){
    const mid=(n+s)/2,angle=Math.atan2(westLowRoofY(n)-westLowRoofY(s),s-n);
    const plane=new T.Group();
    plane.name="studio_matching_plaster_moulding";
    plane.position.set(0,westLowRoofY(mid)-.13-FLOOR_Y.f2,mid);
    plane.rotation.x=angle;
    parent.add(plane);
    const depth=(s-n)/Math.cos(angle);
    ceilingPanels(plane,m,0,false,[[l,r,-depth/2,depth/2]]);
  }
}

export function ceilingRose(parent:T.Group,m:Materials,x:number,y:number,z:number){
  const g=new T.Group();g.name="plaster_ceiling_rose";g.position.set(x,y,z);parent.add(g);
  // 叠级车旋法式石膏主盘（中心留空对接吊灯座）
  const profile:[number,number][]=[
    [.048,-.028],[.085,-.040],[.118,-.026],[.165,-.016],
    [.205,-.036],[.240,-.034],[.272,-.018],[.295,0],
  ];
  g.add(new T.Mesh(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),28),m.ceilingTrim));
  // 双圈细奶白石膏浮雕环
  for(const [rIn,rOut,dy] of [[.120,.134,-.027],[.276,.292,-.010]] as const){
    const rim=new T.Mesh(new T.RingGeometry(rIn,rOut,32),m.ceilingTrim);
    rim.rotation.x=Math.PI/2;rim.position.y=dy;g.add(rim);
  }
  // 16 片法式放射状雕花花瓣＋外圈微珍珠珠边
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const leaf=new T.Mesh(new T.SphereGeometry(1,6,5),m.ceilingTrim);
    leaf.scale.set(.024,.012,.068);leaf.rotation.y=a;
    leaf.position.set(.176*Math.sin(a),-.025,.176*Math.cos(a));g.add(leaf);
    if(i%2===0){
      const pearl=new T.Mesh(new T.SphereGeometry(.012,6,4),m.ceilingTrim);
      pearl.position.set(.248*Math.sin(a),-.030,.248*Math.cos(a));g.add(pearl);
    }
  }
}
