import * as THREE from 'three';
import { calibrate, HIT_RADIUS, pathDistanceSq } from '../motion.js';

const Y=new THREE.Vector3(0,1,0);
const RECEIVER_REACH=.74;
export const STAND_MIN_RADIUS=.44,STAND_SNAP_RADIUS=.18;
export const STAND_AREA=Object.freeze({minX:-1.95,maxX:1.35,minZ:-3.85,maxZ:-.75});
// Framed so the performer, the stand, its golden floor ring and all three blue tapes sit
// clear of the bottom HUD (controls rail + hint caption) on 16:9, 16:10 and portrait.
export const STANDBY_SHOT=Object.freeze({position:[2.286,2.55,1.373],aim:[-.32,.15,-2.20],wide:48,tall:58});
export function keepStandOnFloor(pos,base,out=new THREE.Vector3()){
  let x=THREE.MathUtils.clamp(pos.x,STAND_AREA.minX,STAND_AREA.maxX),z=THREE.MathUtils.clamp(pos.z,STAND_AREA.minZ,STAND_AREA.maxZ);
  const dx=x-base.x,dz=z-base.z,d=Math.hypot(dx,dz);
  if(d<STAND_MIN_RADIUS){
    if(d<1e-7){x=base.x;z=base.z+STAND_MIN_RADIUS;}
    else{x=base.x+dx/d*STAND_MIN_RADIUS;z=base.z+dz/d*STAND_MIN_RADIUS;}
  }
  return out.set(x,0,z);
}
export function nearbyStandMark(position,marks){
  let match=null,d=STAND_SNAP_RADIUS**2;
  for(const m of marks){const test=position.distanceToSquared(m.floor);if(test<=d){match=m;d=test;}}
  return match;
}
export const standSocket=(position,cue,out=new THREE.Vector3())=>out.set(position.x,cue.anchor.wrist.y,position.z);
function placement(setting,defaultPosition,defaultYaw){
  return {base:new THREE.Vector3(...(setting?.position??defaultPosition)).setY(0),yaw:setting?.yaw??defaultYaw};
}
export function movePerformer(rig,place,time){
  rig.root.position.x=place.base.x;rig.root.position.z=place.base.z;
  rig.root.rotation.y=place.yaw;rig.pose(time);
}
export function stageMarks(rig,manifest,random=Math.random){
  // Calibrate in the verified rehearsal frame. A rigid change of stage blocking
  // then moves every sampled wrist, fingertip and socket into the relevant act.
  const original=placement({position:rig.root.position.toArray(),yaw:rig.root.rotation.y});
  const reference=calibrate(rig,random);
  const hall=placement(manifest.actorAct2,[-.55,0,-2.75],.35);
  const stage=placement(manifest.actorAct3,[0,0,-8.6],0);
  const transform=(v,place)=>v.clone().sub(original.base).applyAxisAngle(Y,place.yaw-original.yaw).add(place.base);
  const moveCue=(cue,place)=>{
    const key=s=>({...s,wrist:transform(s.wrist,place),finger:transform(s.finger,place)});
    return {...cue,anchor:key(cue.anchor),samples:cue.samples.map(key),trace:cue.trace.map(key)};
  };
  const cue1=moveCue(reference.cue1,hall),cue2=moveCue(reference.cue2,stage);
  const anchor=cue1.anchor.wrist;
  const front=new THREE.Vector3(0,0,1).applyAxisAngle(Y,hall.yaw);
  const nearEnough=(x,z)=>x>=STAND_AREA.minX&&x<=STAND_AREA.maxX&&z>=STAND_AREA.minZ&&z<=STAND_AREA.maxZ;
  const choices=[anchor.clone()];
  // Two distinct decoys sit in the same reachable floor patch, not in the wings.
  for(const [dx,dz] of [[-.47,.47],[.53,.27],[.62,.54],[-.57,.22],[.27,.63],[-.73,.75]]){
    const candidate=anchor.clone().add(new THREE.Vector3(dx,0,dz)),offset=candidate.clone().sub(hall.base).setY(0);
    if(!nearEnough(candidate.x,candidate.z)||offset.length()<STAND_MIN_RADIUS+.06||offset.dot(front)<.24||
      choices.some(value=>candidate.distanceTo(value)<.45)||pathDistanceSq(cue1,candidate)<=.22**2)continue;
    choices.push(candidate);if(choices.length===3)break;
  }
  if(choices.length!==3)throw new Error('Unable to stage three clear reference marks');
  for(let i=choices.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[choices[i],choices[j]]=[choices[j],choices[i]];}
  const marks=choices.map((socket,i)=>({id:'ABC'[i],kind:'blue',socket,floor:socket.clone().setY(0)}));
  const start=[[.91,.96],[.02,1.18],[-.84,.86],[1.13,.45]]
    .map(([x,z])=>anchor.clone().add(new THREE.Vector3(x,0,z)))
    .find(p=>nearEnough(p.x,p.z)&&Math.hypot(p.x-hall.base.x,p.z-hall.base.z)>=.48&&
      marks.every(m=>p.distanceTo(m.socket)>=.45)&&pathDistanceSq(cue1,p)>=.55**2);
  if(!start)throw new Error('Unable to find a distinct, visible starting position');
  const initial={id:'initial',kind:'unmarked',socket:start,floor:start.clone().setY(0)};
  const forward=new THREE.Vector3(0,0,1).applyAxisAngle(Y,stage.yaw);
  const child={id:'kid',kind:'child',socket:cue2.anchor.wrist.clone()};
  // A full reaching distance keeps the eye outside the performer's torso.
  // The wrist target remains the same calibrated world position.
  child.floor=child.socket.clone().setY(0).addScaledVector(forward,RECEIVER_REACH);
  const correct=marks.filter(m=>pathDistanceSq(cue1,m.socket)<=HIT_RADIUS**2);
  if(correct.length!==1)throw new Error('Three marks must include exactly one geometric match');
  return {original,hall,stage,cue1,cue2,marks,initial,child,standbyYaw:original.yaw};
}

export function receiverSocket(player,child,out=new THREE.Vector3()){
  const near=player.position.distanceToSquared(child.floor)<=.35**2;
  return near?out.copy(child.socket).setY(player.eye-.35)
    :out.set(player.position.x+Math.sin(player.yaw)*RECEIVER_REACH,player.eye-.35,player.position.z-Math.cos(player.yaw)*RECEIVER_REACH);
}
