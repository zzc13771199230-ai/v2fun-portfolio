import * as THREE from 'three';
import { calibrate, HIT_RADIUS, pathDistanceSq } from '../motion.js';

const Y=new THREE.Vector3(0,1,0);
const RECEIVER_REACH=.74;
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
  const blue=reference.marks.map(m=>({kind:'blue',socket:transform(m.socket,hall)}));
  const anchor=cue1.anchor.wrist;
  const white=[];
  for(const [x,z] of [[1.50,1.47],[-1.49,1.10],[1.63,-1.01],[-1.81,-.28],[2.00,.10]]){
    const socket=anchor.clone().add(new THREE.Vector3(x,0,z));
    if(Math.abs(socket.x)>4.5||socket.z< -3.95||socket.z>3.6||[...blue,...white].some(m=>m.socket.distanceTo(socket)<.45))continue;
    if(pathDistanceSq(cue1,socket)>.33**2)white.push({kind:'white',socket});
    if(white.length===3)break;
  }
  if(white.length!==3)throw new Error('Unable to stage six independent marks');
  const marks=[...blue,...white];
  for(let i=marks.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[marks[i],marks[j]]=[marks[j],marks[i]];}
  marks.forEach((m,i)=>{m.id='ABCDEF'[i];m.floor=m.socket.clone().setY(0);});
  const whites=marks.filter(m=>m.kind==='white'),initial=whites[Math.min(2,Math.floor(random()*3))];
  const forward=new THREE.Vector3(0,0,1).applyAxisAngle(Y,stage.yaw);
  const child={id:'kid',kind:'child',socket:cue2.anchor.wrist.clone()};
  // A full reaching distance keeps the eye outside the performer's torso.
  // The wrist target remains the same calibrated world position.
  child.floor=child.socket.clone().setY(0).addScaledVector(forward,RECEIVER_REACH);
  const correct=marks.filter(m=>pathDistanceSq(cue1,m.socket)<=HIT_RADIUS**2);
  if(correct.length!==1||correct[0].kind!=='blue')throw new Error('Six marks must include exactly one geometric match');
  return {original,hall,stage,cue1,cue2,marks,initial,child,standbyYaw:original.yaw};
}

export function receiverSocket(player,child,out=new THREE.Vector3()){
  const near=player.position.distanceToSquared(child.floor)<=.35**2;
  return near?out.copy(child.socket).setY(player.eye-.35)
    :out.set(player.position.x+Math.sin(player.yaw)*RECEIVER_REACH,player.eye-.35,player.position.z-Math.cos(player.yaw)*RECEIVER_REACH);
}
