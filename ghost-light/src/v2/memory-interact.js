import * as THREE from 'three';

const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_c=new THREE.Vector3();
const _dir=new THREE.Vector3(),_bend=new THREE.Vector3(),_elbow=new THREE.Vector3();
const _fwd=new THREE.Vector3(),_right=new THREE.Vector3(),_pole=new THREE.Vector3();
const _target=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
const _curQ=new THREE.Quaternion(),_parQ=new THREE.Quaternion(),_dq=new THREE.Quaternion(),_goalQ=new THREE.Quaternion();

function findBone(root,name){
  let found=null;
  root.traverse(n=>{if(!found&&n.isBone&&n.name===name)found=n;});
  return found;
}

function aimBone(bone,child,desiredWorld,weight){
  if(!bone||!child||weight<=.001)return;
  bone.updateWorldMatrix(true,false);
  child.updateWorldMatrix(true,false);
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _c.subVectors(_b,_a);
  if(_c.lengthSq()<1e-8)return;
  _c.normalize();
  _dir.subVectors(desiredWorld,_a);
  if(_dir.lengthSq()<1e-8)return;
  _dir.normalize();
  _dq.setFromUnitVectors(_c,_dir);
  bone.getWorldQuaternion(_curQ);
  bone.parent.getWorldQuaternion(_parQ);
  _goalQ.copy(_parQ).invert().multiply(_dq.multiply(_curQ));
  bone.quaternion.slerp(_goalQ,THREE.MathUtils.clamp(weight,0,1));
  bone.updateMatrixWorld(true);
}

function solveTwoBoneIK(upper,fore,hand,targetWorld,poleWorld,weight){
  if(!upper||!fore||!hand||weight<=.001)return;
  upper.updateWorldMatrix(true,false);
  fore.updateWorldMatrix(true,false);
  hand.updateWorldMatrix(true,false);
  upper.getWorldPosition(_a);
  fore.getWorldPosition(_b);
  hand.getWorldPosition(_c);
  const L1=_a.distanceTo(_b),L2=_b.distanceTo(_c);
  if(L1<1e-4||L2<1e-4)return;
  _dir.subVectors(targetWorld,_a);
  const rawD=_dir.length();
  if(rawD<1e-5)return;
  _dir.divideScalar(rawD);
  const d=THREE.MathUtils.clamp(rawD,Math.abs(L1-L2)+.02,L1+L2-.012);
  const cosA=THREE.MathUtils.clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1);
  const sinA=Math.sqrt(Math.max(0,1-cosA*cosA));
  _bend.subVectors(poleWorld,_a);
  _bend.addScaledVector(_dir,-_bend.dot(_dir));
  if(_bend.lengthSq()<1e-6)_bend.set(0,-1,0);
  _bend.normalize();
  _elbow.copy(_a).addScaledVector(_dir,L1*cosA).addScaledVector(_bend,L1*sinA);
  aimBone(upper,fore,_elbow,weight);
  aimBone(fore,hand,targetWorld,weight);
}

// Wide, unobstructed full-body side-3/4 camera setups (~3.1 m away) + safe zero-clipping stances
// facing directly toward each prop (when yaw=0, Stage Manager faces +Z).
export const MEMORY_STAGING={
  mirror:{
    pose:[-4.16,0,-.58],
    yaw:-Math.PI/2, // faces -X straight into the dressing mirror glass
    cam:[-1.72,1.54,-2.18],
    camEnd:[-2.02,1.48,-1.82],
    aim:[-4.52,1.12,-.60],
    spot:[-2.35,2.85,-1.55],
  },
  radio:{
    pose:[3.96,0,1.54],
    yaw:Math.PI/2, // faces +X straight at the vintage radio on the trunk (1.16 m clear of velvet chair)
    cam:[1.96,1.44,.28],
    camEnd:[2.24,1.38,.56],
    aim:[4.36,.94,1.58],
    spot:[2.45,2.75,.55],
  },
  photo:{
    pose:[4.62,0,-1.80],
    yaw:Math.PI/2, // faces +X straight at the glowing 1989 framed photo on the right wall
    cam:[1.80,1.54,-.02],
    camEnd:[2.15,1.48,-.36],
    aim:[4.95,1.24,-1.80],
    spot:[2.45,2.85,-.75],
  },
};

export function createMemoryInteractor(rig,scene,glow){
  const bones={
    spine1:findBone(rig.model,'Spine1'),
    spine2:findBone(rig.model,'Spine2'),
    neck:findBone(rig.model,'Neck'),
    head:findBone(rig.model,'Head'),
    rShoulder:findBone(rig.model,'RightShoulder'),
    rArm:findBone(rig.model,'RightArm'),
    rFore:findBone(rig.model,'RightForeArm'),
    rHand:findBone(rig.model,'RightHand'),
    rMid:findBone(rig.model,'RightHandMiddle1'),
  };

  // Subtle magical touch-sparkle emitter right where the Stage Manager's hand meets the prop
  const sparkleCount=26;
  const sPos=new Float32Array(sparkleCount*3),sCol=new Float32Array(sparkleCount*3);
  const sGeo=new THREE.BufferGeometry();
  sGeo.setAttribute('position',new THREE.BufferAttribute(sPos,3).setUsage(THREE.DynamicDrawUsage));
  sGeo.setAttribute('color',new THREE.BufferAttribute(sCol,3).setUsage(THREE.DynamicDrawUsage));
  const sMat=new THREE.PointsMaterial({size:.020,map:glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true,opacity:0});
  const sparkles=new THREE.Points(sGeo,sMat);
  sparkles.frustumCulled=false;sparkles.visible=false;scene.add(sparkles);

  function hideSparkles(){sparkles.visible=false;sMat.opacity=0;}

  function updateSparkles(center,age,intensity){
    sparkles.visible=intensity>.02;
    if(!sparkles.visible)return;
    sMat.opacity=intensity*.55;
    for(let i=0;i<sparkleCount;i++){
      const phase=i*2.39996,life=(age*1.15+(i/sparkleCount))%1;
      const rad=.025+life*.14,o=i*3;
      sPos[o]=center.x+Math.cos(phase+age*1.7)*rad*.65;
      sPos[o+1]=center.y+life*.18+Math.sin(phase)*rad*.35;
      sPos[o+2]=center.z+Math.sin(phase+age*1.7)*rad*.65;
      const fade=Math.sin(life*Math.PI)*intensity;
      sCol[o]=fade*1.1;sCol[o+1]=fade*.82;sCol[o+2]=fade*.38;
    }
    sGeo.attributes.position.needsUpdate=sGeo.attributes.color.needsUpdate=true;
  }

  function apply(stationId,age,world){
    if(!bones.rArm||!bones.rFore||!bones.rHand){hideSparkles();return;}
    const yaw=rig.root.rotation.y;
    _fwd.set(Math.sin(yaw),0,Math.cos(yaw));
    // Character's right side when facing _fwd = _up × _fwd? Wait: (+Z) -> right is -X in right-handed? Let's derive cleanly:
    // In Three.js right-handed Y-up: cross(forward, up) points to character's LEFT when viewed from behind? Wait:
    // forward=(0,0,1), up=(0,1,0): forward × up = (-1,0,0), which is the character's RIGHT side!
    _right.crossVectors(_fwd,_up).normalize();

    const reachIn=THREE.MathUtils.smoothstep(age,.15,1.05);
    const reachOut=1-THREE.MathUtils.smoothstep(age,4.75,5.65);
    const w=reachIn*reachOut;

    if(stationId==='mirror'){
      // Smoothly lean slightly closer & trace 3 clear wiping strokes across the vanity mirror glass
      const p=Math.max(0,age-.85);
      const wipeW=THREE.MathUtils.smoothstep(age,.75,1.25)*reachOut;
      const sweepZ=Math.sin(p*2.65)*.19*wipeW;
      const sweepY=Math.cos(p*1.95)*.11*wipeW;
      // Exact mirror glass front surface is at x ≈ -4.78, z ≈ -0.60, y ≈ 1.36
      _target.set(-4.76,1.36+sweepY,-.60+sweepZ);
      if(bones.spine1)bones.spine1.rotation.x+=.08*w;
      if(bones.spine2)bones.spine2.rotation.x+=.07*w;
      if(bones.head){bones.head.rotation.y+=sweepZ*.55;bones.head.rotation.x+=-.06*w-sweepY*.4;}
      rig.root.updateMatrixWorld(true);
      bones.rArm.getWorldPosition(_pole);
      _pole.addScaledVector(_fwd,-.38).addScaledVector(_right,.36).addScaledVector(_up,-.42);
      solveTwoBoneIK(bones.rArm,bones.rFore,bones.rHand,_target,_pole,w);
      if(bones.rHand)bones.rHand.rotation.z+=Math.sin(p*2.65)*.28*wipeW;
      rig.root.updateMatrixWorld(true);
      updateSparkles(_target,age,wipeW);
    }else if(stationId==='radio'){
      // Lean gently forward toward the vintage radio on the trunk & fine-tune the brass knob!
      const p=Math.max(0,age-.95);
      const tuneW=THREE.MathUtils.smoothstep(age,.80,1.30)*reachOut;
      const dialShift=Math.sin(p*2.3)*.032*tuneW*(1-THREE.MathUtils.smoothstep(age,3.4,4.2));
      // Vintage radio front brass control knobs sit at x ≈ 4.62, y ≈ 0.67, z ≈ 1.54
      _target.set(4.59,.68+Math.sin(p*3.1)*.014*tuneW,1.54+dialShift);
      // Natural forward bow from hips/spine so his hand comfortably reaches the low trunk-top radio
      if(bones.spine1)bones.spine1.rotation.x+=.24*w;
      if(bones.spine2)bones.spine2.rotation.x+=.22*w;
      if(bones.neck)bones.neck.rotation.x-=.14*w;
      if(bones.head){
        // Tilt head softly toward the radio speaker listening as 94.6 FM clears
        bones.head.rotation.z+=.18*THREE.MathUtils.smoothstep(age,1.8,3.2)*reachOut;
        bones.head.rotation.x-=.10*w;
      }
      rig.root.updateMatrixWorld(true);
      bones.rArm.getWorldPosition(_pole);
      _pole.addScaledVector(_fwd,-.32).addScaledVector(_right,.42).addScaledVector(_up,-.35);
      solveTwoBoneIK(bones.rArm,bones.rFore,bones.rHand,_target,_pole,w);
      if(bones.rHand)bones.rHand.rotation.x+=Math.sin(p*4.8)*.36*tuneW;
      // Live sync the 3D radio dial needle on the radio prop with his hand tuning!
      const freq=94.6+(Math.sin(p*2.3)*2.4)*(1-THREE.MathUtils.smoothstep(age,3.2,4.1));
      world.setDial(freq);
      rig.root.updateMatrixWorld(true);
      updateSparkles(_target,age,tuneW);
    }else if(stationId==='photo'){
      // Gaze warmly up at the glowing 1989 framed photo and gently trace fingers along the frame!
      const p=Math.max(0,age-.95);
      const touchW=THREE.MathUtils.smoothstep(age,.85,1.35)*reachOut;
      const traceZ=-1.90+THREE.MathUtils.smoothstep(age,1.1,3.8)*.24;
      const traceY=1.44+Math.sin(p*1.4)*.055*touchW;
      // Framed photo hangs on right wall at x = 5.43, y = 1.60, z = -1.80 -> lower frame front edge at x ≈ 5.26
      _target.set(5.26,traceY,traceZ);
      if(bones.spine1)bones.spine1.rotation.x+=.07*w;
      if(bones.neck)bones.neck.rotation.x-=.12*w;
      if(bones.head){bones.head.rotation.x-=.16*w;bones.head.rotation.z+=.08*w;}
      rig.root.updateMatrixWorld(true);
      bones.rArm.getWorldPosition(_pole);
      _pole.addScaledVector(_fwd,-.36).addScaledVector(_right,.36).addScaledVector(_up,-.44);
      solveTwoBoneIK(bones.rArm,bones.rFore,bones.rHand,_target,_pole,w);
      rig.root.updateMatrixWorld(true);
      updateSparkles(_target,age,touchW*.85);
    }else{
      hideSparkles();
    }
  }

  return {apply,hideSparkles};
}
