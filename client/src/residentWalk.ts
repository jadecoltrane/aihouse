import * as T from "three";

/**
 * The original Gemini cycle keeps both knees flexed relative to Gemini's Idle.
 * Bake a sagittal two-link correction once when decoding that particular model,
 * leaving both shoes' authored world positions/orientations and all other tracks
 * intact. Source GLB, bone lengths, morph targets, and skirt/hair tracks stay as-is.
 * Call before attaching the parsed model to a world-rotated resident holder.
 */
function refineResidentWalk(member:string, source:T.AnimationClip, model:T.Object3D):T.AnimationClip{
  if(member!=="gemini"||source.name!=="Walk"||model.parent||source.duration<1||source.duration>1.4)return source;
  const hip=model.getObjectByName("Hip");
  const legs=["L","R"].map(s=>["Thigh","Calf","Foot"].map(k=>model.getObjectByName(s+"_"+k)));
  if(!hip?.parent||legs.some(([a,b,c])=>!a?.parent||!b||!c||b.parent!==a||c.parent!==b))return source;
  const chains=legs as [T.Object3D,T.Object3D,T.Object3D][];
  const outputs=new Map<string,number[]>();
  const names=["Hip.position",...chains.flat().map(o=>o.name+".quaternion")];
  const originals=names.map(name=>source.tracks.find(t=>t.name===name));
  const times=originals[0]?.times;
  if(!times||times.length!==37||originals.some(t=>!t||t.times.length!==times.length||t.times.some((x,i)=>x!==times[i])))return source;
  for(const name of names)outputs.set(name,[]);
  const mix=new T.AnimationMixer(model);
  const action=mix.clipAction(source).setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  const p=(o:T.Object3D)=>o.getWorldPosition(new T.Vector3());
  const q=(o:T.Object3D)=>o.getWorldQuaternion(new T.Quaternion());
  const axis=new T.Vector3(1,0,0),rad=(degrees:number)=>degrees*Math.PI/180;
  const ang=(v:T.Vector3)=>Math.atan2(v.z,v.y);
  const delta=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  const worldToJoint=(o:T.Object3D,value:T.Quaternion)=>{
    if(o.parent)o.quaternion.copy(q(o.parent).invert().multiply(value));
  };
  const maxTurn=rad(26),minimumBend=rad(12);
  try{
    for(const t of times){
      mix.setTime(t);model.updateMatrixWorld(true);
      const data=chains.map(([thigh,knee,foot])=>{
        const h=p(thigh),k=p(knee),a=p(foot),u=k.clone().sub(h),v=a.clone().sub(k);
        const l1=Math.hypot(u.y,u.z),l2=Math.hypot(v.y,v.z);
        const z=a.z-h.z,y=h.y-a.y;
        const limit=Math.sqrt(Math.max(0,l1*l1+l2*l2+2*l1*l2*Math.cos(minimumBend)-z*z))-y;
        const bend=Math.sign((a.y-h.y)*(k.z-h.z)-(a.z-h.z)*(k.y-h.y));
        return {thigh,knee,foot,h,a,u,v,l1,l2,limit,bend,footWorld:q(foot)};
      });
      // Reject unexpected assets/world frames instead of applying guessed axes.
      if(data.some(o=>o.l1<.21||o.l1>.27||o.l2<.145||o.l2>.19||o.bend!==-1||o.limit<.002))return source;
      const phase=t/source.duration;
      const pulse=(from:number,to:number,x:number)=>x<=from||x>=to?0:Math.sin(Math.PI*(x-from)/(to-from))**2;
      // Only the swept-tested contact windows: outside these phases the skirt
      // has little clearance and the authored leg posture is left unchanged.
      const seam=phase>.5?phase-1:phase;
      const desired=.0095*pulse(-.055,.085,seam)+.0085*pulse(.245,.555,phase)+.007*pulse(.61,.835,phase);
      const lift=Math.min(desired,...data.map(o=>o.limit-.00035));
      if(!Number.isFinite(lift)||lift<0)return source;
      if(lift===0){
        outputs.get("Hip.position")!.push(...hip.position.toArray());
        for(const [i,bone] of chains.flat().entries()){
          const track=originals[i+1]!, idx=outputs.get(bone.name+".quaternion")!.length;
          outputs.get(bone.name+".quaternion")!.push(...Array.from(track.values.slice(idx,idx+4)));
        }
        continue;
      }
      const raised=p(hip);raised.y+=lift;
      hip.position.copy(hip.parent.worldToLocal(raised));outputs.get("Hip.position")!.push(...hip.position.toArray());
      model.updateMatrixWorld(true);
      for(const leg of data){
        const {thigh,knee,foot,a,u,l1,l2,bend,footWorld}=leg;
        const base=p(thigh),to=a.clone().sub(base),span=Math.hypot(to.y,to.z);
        const cos=(l1*l1+span*span-l2*l2)/(2*l1*span);
        if(!(cos>=-1&&cos<=1))return source;
        const ideal=ang(to)+bend*Math.acos(cos);
        const d1=delta(ideal,ang(u));
        if(Math.abs(d1)>maxTurn)return source;
        worldToJoint(thigh,new T.Quaternion().setFromAxisAngle(axis,d1).multiply(q(thigh)));
        model.updateMatrixWorld(true);
        const kneePos=p(knee),moved=p(foot).sub(kneePos);
        const d2=delta(ang(a.clone().sub(kneePos)),ang(moved));
        if(Math.abs(d2)>maxTurn)return source;
        worldToJoint(knee,new T.Quaternion().setFromAxisAngle(axis,d2).multiply(q(knee)));
        model.updateMatrixWorld(true);
        worldToJoint(foot,footWorld);
        model.updateMatrixWorld(true);
        if(p(foot).distanceTo(a)>.0003||1-Math.abs(q(foot).dot(footWorld))>1e-6)return source;
        for(const bone of [thigh,knee,foot]){
          const out=outputs.get(bone.name+".quaternion")!;
          if(out.length){
            const before=new T.Quaternion().fromArray(out,out.length-4);
            if(bone.quaternion.dot(before)<0)bone.quaternion.set(-bone.quaternion.x,-bone.quaternion.y,-bone.quaternion.z,-bone.quaternion.w);
          }
          out.push(...bone.quaternion.toArray());
        }
      }
    }
    const tracks=source.tracks.map(track=>{
      const values=outputs.get(track.name);
      if(!values)return track; // preserved by reference; tracks are not mutated
      return track.name==="Hip.position"?new T.VectorKeyframeTrack(track.name,times,values):
        new T.QuaternionKeyframeTrack(track.name,times,values);
    });
    return new T.AnimationClip(source.name,source.duration,tracks,source.blendMode);
  }finally{
    mix.stopAllAction();mix.uncacheRoot(model);model.updateMatrixWorld(true);
  }
}

/** Keep Gemini's authored skirt skin motion while refining the legs beneath it.
 * Six follower bones belong to the skirt's skeleton only. All posed clips are
 * mirrored onto the followers so this is also transparent in seated/sleep poses.
 */
export function prepareResidentMotion(member:string, clips:readonly T.AnimationClip[], model:T.Object3D):readonly T.AnimationClip[]{
  if(member!=="gemini"||model.parent)return clips;
  const walk=clips.find(c=>c.name==="Walk");
  const skirt=model.getObjectByName("Outer_Skirt");
  if(!walk||!(skirt instanceof T.SkinnedMesh))return clips;
  const bones=new Map<T.Bone,T.Bone>();
  for(const side of ["L","R"]){
    for(const suffix of ["Thigh","ThighTwist01","ThighTwist02"]){
      const name=side+"_"+suffix,input=model.getObjectByName(name);
      if(!(input instanceof T.Bone)||!input.parent||model.getObjectByName("ResidentSkirt_"+name))return clips;
      const output=input.clone(false);
      output.name="ResidentSkirt_"+name;
      bones.set(input,output);
    }
  }
  const indices=new Set<number>();
  for(const [i,bone] of skirt.skeleton.bones.entries()){
    if(bones.has(bone))indices.add(i);
  }
  if(indices.size!==bones.size)return clips;
  const better=refineResidentWalk(member,walk,model);
  if(better===walk)return clips;
  // A second bind table only for the skirt, without any retessellation or new
  // draw. The original legs continue to drive the body skin, never the hem.
  for(const [a,b] of bones)(bones.get(a.parent as T.Bone)??a.parent)!.add(b);
  model.updateMatrixWorld(true);
  const dressed=new T.Skeleton(skirt.skeleton.bones.map(b=>bones.get(b)??b),skirt.skeleton.boneInverses);
  skirt.bind(dressed,skirt.bindMatrix.clone());
  const remap=new Map(Array.from(bones,([a,b])=>[a.name,b.name]));
  return clips.map(clip=>{
    const copies:T.KeyframeTrack[]=[];
    for(const track of clip.tracks){
      const i=track.name.lastIndexOf("."), name=remap.get(track.name.slice(0,i));
      if(name){
        const dup=track.clone();dup.name=name+track.name.slice(i);copies.push(dup);
      }
    }
    return new T.AnimationClip(clip.name,clip.duration,[...(clip===walk?better.tracks:clip.tracks),...copies],clip.blendMode);
  });
}
