import * as T from "three";
import { archRingMesh, archShape, box, type Materials } from "./materials";
import { LAYOUT } from "./villaConfig";

// The dormer faces away from the key light. Bake the diffuse contrast into
// the existing opaque vertex-colour batch rather than adding a light.
function paint(hex:number,gain:number){
  const material=new T.MeshStandardMaterial({color:hex,roughness:.81});
  material.color.multiplyScalar(gain);
  return material;
}

/** One carved opening. Local x follows world z, +depth points out to the west. */
export function frenchDormer(m:Materials){
  const dm=LAYOUT.dormer;
  const group=new T.Group();
  group.name="lucarne_west";
  group.rotation.y=-Math.PI/2;
  group.position.set(dm.x0,0,(dm.z0+dm.z1)/2);
  const ivory=paint(0xffefda,1.25), white=paint(0xfffdfa,1.73);
  const half=(dm.z1-dm.z0)/2, sill=6.74, top=7.397, r=.47;
  const wall=new T.Shape();
  wall.moveTo(-half,dm.sillY);
  wall.lineTo(half,dm.sillY);
  wall.lineTo(half,dm.eaveY);
  wall.lineTo(0,dm.ridgeY);
  wall.lineTo(-half,dm.eaveY);
  wall.closePath();
  const opening=new T.Path();
  opening.moveTo(-r,sill);opening.lineTo(-r,top-r);
  opening.absarc(0,top-r,r,Math.PI,0,true);
  opening.lineTo(r,sill);opening.closePath();wall.holes.push(opening);
  const face=new T.Mesh(new T.ExtrudeGeometry(wall,{depth:.12,curveSegments:10,bevelEnabled:false}),ivory);
  face.position.z=-.12;face.name="lucarne_gable";face.castShadow=face.receiveShadow=true;
  const pane=new T.Mesh(new T.ShapeGeometry(archShape(2*r+.016,top-sill+.016),10),m.glass);
  pane.position.set(0,(top+sill)/2,-.018);pane.name="lucarne_pane";pane.renderOrder=10;
  pane.userData.glassLayer="outer";
  const frame=archRingMesh(2*r+.122,sill-.043,top+.061,2*r-.048,sill+.024,top-.024,.068,white,10);
  frame.name="lucarne_relief";frame.position.z=-.004;
  group.add(face,pane,frame);
  const block=(x:number,y:number,d:number,w:number,h:number,t:number,mat:T.Material=white)=>
    group.add(box(w,h,t,mat,x,y,d,false));
  // Arched transom and paired French casements. End each bar at the next
  // rather than laying opaque faces on top of one another.
  const join=top-r+.038;
  block(0,join,.018,.893,.022,.031);
  const low=sill+.024, upper=top-.024;
  block(0,(low+join-.011)/2,.018,.021,join-.011-low,.031);
  block(0,(join+.011+upper)/2,.018,.021,upper-join-.011,.031);
  block(0,top+.033,.081,.109,.083,.036);
  // Trough anchored to the solid sill; its back edge and bottom clear the tiles.
  block(0,6.657,.117,.998,.083,.236,white);
  block(0,6.696,.134,1.032,.029,.235,ivory);
  const rose=paint(0xff5795,1.38), blush=paint(0xffb4d1,1.48);
  const batches=new Map<T.Material,number[]>();
  const part=(mat:T.Material,...pts:number[])=>{
    let a=batches.get(mat);if(!a){a=[];batches.set(mat,a);}a.push(...pts);
  };
  for(let i=0;i<9;i++){
    const x=(i-4)*.105,y=6.729+.009*Math.sin(i*2.4),d=.208+.014*Math.cos(i);
    for(const s of [-1,1]){
      const u=x+s*.078;
      part(i%2?m.leaf:m.mintLeaf,x-.035,6.692,d-.018,x+.035,6.692,d-.018,u,y+.036,d-.006);
    }
    const rim=(j:number)=>{
      const a=i*1.87+j*Math.PI/5,l=j%2?.036:.053;
      return [x+l*Math.cos(a),y+l*.82*Math.sin(a),d];
    };
    for(let k=0;k<10;k++)part(k%4===1||i%3===0?blush:rose,x,y,d+.031,...rim(k),...rim(k+1));
  }
  for(const [mat,p] of batches){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(p,3));
    g.setAttribute("uv",new T.BufferAttribute(new Float32Array(p.length/3*2),2));
    g.computeVertexNormals();group.add(new T.Mesh(g,mat));
  }
  return group;
}

/** A single construction plane for glass, sill, head and glazing bars.
 * w and length are true lengths along that plane, not horizontal projections. */
export function roofLight(
  parent:T.Group,m:Materials,cx:number,cy:number,cz:number,w:number,length:number,angle:number,
){
  const pitched=angle!==0;
  const trim=paint(0xfffaed,1.32);
  const side=pitched?.089:.056, end=pitched?.092:.058;
  const bottom=pitched?-.034:0, top=pitched?.115:.094;
  const paneY=top-.041;
  const add=(mesh:T.Mesh)=>{
    mesh.position.applyAxisAngle(new T.Vector3(1,0,0),angle);
    mesh.position.x+=cx;mesh.position.y+=cy;mesh.position.z+=cz;
    mesh.rotation.x+=angle;
    parent.add(mesh);
  };
  const glass=new T.Mesh(new T.PlaneGeometry(w-side,length-end),m.glass);
  glass.name=pitched?"west_rooflight_pane":"orangery_pane";
  glass.rotation.x=-Math.PI/2;glass.position.y=paneY;
  glass.renderOrder=10;glass.userData.glassLayer="outer";add(glass);
  const iw=w-2*side, il=length-2*end;
  const beam=(x:number,z:number,b:number,d:number,isBar=false)=>{
    const y0=isBar?paneY-.008:bottom, y1=isBar?top-.011:top;
    add(box(b,y1-y0,d,trim,x,(y0+y1)/2,z,false));
  };
  for(const s of [-1,1]){
    beam(0,s*(length-end)/2,w,end);
    beam(s*(w-side)/2,0,side,il);
  }
  const bar=.026, pitch=(iw+bar)/3;
  for(const s of [-1,1])beam(s*pitch/2,0,bar,il,true);
  const rows=pitched?2:4;
  for(let i=1;i<rows;i++){
    for(const s of [-1,0,1])beam(s*pitch,il*(i/rows-.5),pitch-bar,bar,true);
  }
}
