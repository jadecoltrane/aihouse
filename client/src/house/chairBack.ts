import * as T from "three";

// Two-sided sculpted backs stay behind the original sitter clearance.
type Owner="chii"|"gemini"|"gpt"|"grok";
export function chairBack(owner:Owner,frame:T.Material,cloth:T.Material,gilt:T.Material){
  const back=new T.Group();
  back.name="chair_back_"+owner;
  back.position.set(0,.368,-.148);
  function place(geo:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);back.add(mesh);return mesh;
  }
  function rail(x:number,y:number,u:number,v:number,w:number,mat:T.Material,z=0){
    const bar=place(new T.BoxGeometry(Math.hypot(u-x,v-y),w,.013),mat,(x+u)/2,(y+v)/2,z);
    bar.rotation.z=Math.atan2(v-y,u-x);
  }
  function pearl(x:number,y:number,rx:number,ry:number,depth:number,mat:T.Material){
    const bead=place(new T.SphereGeometry(1,10,6),mat,x,y);
    bead.scale.set(rx,ry,depth);return bead;
  }
  for(const s of [-1,1]){
    const post=place(new T.CylinderGeometry(.010,.012,.184,7),frame,s*.132,-.047,.009);
    post.rotation.x=-.106;
  }
  if(owner==="chii"){
    for(const s of [-1,1]){
      const bow=new T.Shape();
      bow.moveTo(0,0);bow.bezierCurveTo(.099,.080,.139,.083,.137,.030);
      bow.bezierCurveTo(.135,-.035,.087,-.026,0,0);
      const loop=place(new T.ExtrudeGeometry(bow,{depth:.016,bevelEnabled:false,curveSegments:6}),cloth,0,.009,-.008);
      loop.scale.x=s;
      rail(0,.009,s*.075,-.057,.023,frame,.003);
    }
    pearl(0,.009,.022,.024,.016,gilt);
  }else if(owner==="gemini"){
    for(let i=-2;i<=2;i++){
      const petal=pearl(i*.046,.005-.008*Math.abs(i),.037,.071-.006*Math.abs(i),.013,cloth);
      petal.rotation.z=-i*.32;
    }
    rail(-.137,-.047,.137,-.047,.014,frame);
    pearl(0,-.044,.031,.019,.016,gilt);
  }else if(owner==="gpt"){
    rail(-.136,0,.136,0,.019,frame);
    const rim=place(new T.TorusGeometry(.098,.009,5,22),gilt);
    rim.scale.y=.68;
    pearl(0,0,.095,.064,.017,cloth);
    pearl(0,0,.010,.010,.021,gilt);
  }else{
    for(const s of [-1,1]){
      rail(s*.128,.039,0,.073,.019,frame);
      rail(s*.135,-.044,0,-.066,.016,frame);
      rail(s*.121,.039,-s*.049,-.056,.013,cloth,s*.002);
      rail(s*.121,-.044,-s*.049,.058,.012,gilt,s*.002+.007);
    }
    pearl(0,.070,.017,.014,.012,gilt);
  }
  return back;
}
