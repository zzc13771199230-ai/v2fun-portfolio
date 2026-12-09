import * as THREE from 'three';

export const HIT_RADIUS=.15;
const SAMPLE_HZ=120, R2=HIT_RADIUS**2;
const wrist=new THREE.Vector3(), finger=new THREE.Vector3(), delta=new THREE.Vector3();

export function segmentDistanceSq(point,a,b) {
  delta.subVectors(b,a);
  const d=delta.lengthSq();
  if(d<1e-12)return a.distanceToSquared(point);
  const x=point.x-a.x,y=point.y-a.y,z=point.z-a.z;
  const frac=THREE.MathUtils.clamp((x*delta.x+y*delta.y+z*delta.z)/d,0,1);
  return (x-frac*delta.x)**2+(y-frac*delta.y)**2+(z-frac*delta.z)**2;
}

function points(rig,start,end,hz=SAMPLE_HZ) {
  const n=Math.max(1,Math.ceil((end-start)*hz));
  return Array.from({length:n+1},(_,i)=>{
    const t=THREE.MathUtils.lerp(start,end,i/n);
    rig.sample(t,wrist,finger);
    return {t,wrist:wrist.clone(),finger:finger.clone()};
  });
}

function makeCue(rig,n) {
  const contact=rig.options[`cue${n}Window`];
  const play=rig.options[`cue${n}Playback`] ?? (Array.isArray(contact)?[Math.max(0,contact[0]-1.8),Math.min(rig.clip.duration,contact[1]+.13)]:null);
  if(!Array.isArray(contact)||!Array.isArray(play)||contact.length!==2||play.length!==2||
    ![...play,...contact].every(Number.isFinite)||play[0]<0||contact[0]<=play[0]||contact[1]<=contact[0]||
    contact[1]>play[1]||play[1]>rig.clip.duration+.00002||contact[1]-contact[0]<.10||play[1]-play[0]>5.5)
    throw new Error(`Invalid cue ${n} playback/contact window for clip ${rig.clip.name}`);
  const samples=points(rig,...contact);
  const midpoint=(contact[0]+contact[1])*.5;
  let slowest=1,best=Infinity;
  for(let i=1;i<samples.length-1;i++){
    const prev=samples[i-1],next=samples[i+1];
    const speed=next.wrist.distanceTo(prev.wrist)/(next.t-prev.t);
    if(speed<best-1e-6||Math.abs(speed-best)<=1e-6&&Math.abs(samples[i].t-midpoint)<Math.abs(samples[slowest].t-midpoint)){
      best=speed;slowest=i;
    }
  }
  const anchor=samples[slowest];
  const trace=points(rig,...play,44);
  if(!trace.every(p=>[p.wrist.x,p.wrist.y,p.wrist.z].every(Number.isFinite)) || !trace.some(p=>p.wrist.distanceTo(anchor.wrist)>.10))
    throw new Error(`Cue ${n} does not contain a visible reach`);
  if(anchor.wrist.y<.42||anchor.wrist.y>1.63||Math.abs(anchor.wrist.x)>2||Math.abs(anchor.wrist.z)>1.78)
    throw new Error(`Cue ${n} reach is not inside the interactive set`);
  return {number:n,play,contact,samples,anchor,trace,speed:best};
}

export function pathDistanceSq(cue,point) {
  const s=cue.samples;
  let best=Infinity;
  for(let i=1;i<s.length;i++)best=Math.min(best,segmentDistanceSq(point,s[i-1].finger,s[i].finger));
  return best;
}

export function calibrate(rig, random=Math.random) {
  const cue1=makeCue(rig,1),cue2=makeCue(rig,2);
  if(cue1.play[1]>cue2.play[0]||cue1.anchor.wrist.distanceTo(cue2.anchor.wrist)<.16)
    throw new Error('The two separate reaches need distinct stops and non-overlapping cuts');
  const correct=cue1.anchor.wrist.clone(),second=cue2.anchor.wrist.clone();
  if(correct.y<.47||correct.y-second.y<.05)
    throw new Error('The stand reach needs room for its lamp and the final handoff must be at least 5 cm lower');
  const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  if(horizontal(correct,rig.root.position)<.42)throw new Error('Stand would be too close to performer');
  const candidates=[correct];
  const offsets=[[.55,-.40],[.50,.50],[-.55,.46],[-.64,-.38],[.76,.06],[-.85,.17],[.14,.74],[.17,-.78]];
  for (const [x,z] of offsets) {
    const p=correct.clone().add(new THREE.Vector3(x,0,z));
    if(Math.abs(p.x)>2.25||Math.abs(p.z)>1.93||horizontal(p,rig.root.position)<.51||
      candidates.some(c=>horizontal(c,p)<.45)||pathDistanceSq(cue1,p)<(.19**2))continue;
    candidates.push(p);
    if(candidates.length===3) break;
  }
  if(candidates.length!==3||pathDistanceSq(cue1,correct)>R2||pathDistanceSq(cue2,second)>R2)
    throw new Error('Cannot make a reliable hit and two misses for these reaches');
  const sorted=candidates.map(socket=>({socket}));
  for(let i=sorted.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[sorted[i],sorted[j]]=[sorted[j],sorted[i]];}
  const marks=sorted.map(({socket},i)=>({id:'ABC'[i],socket,floor:new THREE.Vector3(socket.x,0,socket.z)}));
  const misses=marks.filter(m=>pathDistanceSq(cue1,m.socket)>R2);
  const initial=misses[Math.floor(random()*misses.length)];
  const child={id:'kid',socket:second, floor:new THREE.Vector3(second.x,0,second.z),child:true};
  const childMisses=marks.filter(m=>m.socket!==correct)
    .map(m=>({...m,socket:m.socket.clone().setY(second.y)}))
    .filter(m=>pathDistanceSq(cue2,m.socket)>(.18**2)&&horizontal(m.floor,child.floor)>.23);
  if(!childMisses.length)throw new Error('Second reach overlaps all unused marks');
  return {cue1,cue2,marks,initial,finalMarks:[...childMisses,child],child};
}

// A replay has no winning mark ID. Its only input from a placement is a fixed
// world-space socket. At display time, seek the real skeleton at fixed contact
// steps, including both boundaries, and sweep the fingertip proxy between steps.
export class Replay {
  constructor(rig,cue,socket) {
    this.rig=rig; this.cue=cue; this.socket=socket.clone(); this.time=cue.play[0];
    this.segments=Math.max(1,Math.ceil((cue.contact[1]-cue.contact[0])*SAMPLE_HZ));
    this.step=0;this.prev=null;this.closestSq=Infinity;this.hitTime=null;
    this.hand=new THREE.Vector3();this.tip=new THREE.Vector3();
    this.rig.sample(this.time,this.hand,this.tip);
  }
  advance(dt,reduced=false) {
    const {play,contact}=this.cue;
    const slow=!reduced&&this.time>=contact[0]-.18&&this.time<=contact[0]+.30&&this.tip.distanceToSquared(this.socket)<.30**2;
    this.time=Math.min(play[1],this.time+dt*(slow ? .35 : 1));
    while(this.step<=this.segments){
      const t=THREE.MathUtils.lerp(contact[0],contact[1],this.step/this.segments);
      if(t>this.time+1e-8) break;
      this.rig.sample(t,this.hand,this.tip);
      const d=this.prev?segmentDistanceSq(this.socket,this.prev,this.tip):this.tip.distanceToSquared(this.socket);
      this.closestSq=Math.min(this.closestSq,d);
      if(this.hitTime===null&&d<=R2)this.hitTime=t;
      if(this.prev)this.prev.copy(this.tip);else this.prev=this.tip.clone();
      this.step++;
    }
    this.rig.sample(this.time,this.hand,this.tip);
    return {done:this.time>=play[1],hit:this.hitTime!==null,hitTime:this.hitTime,progress:(this.time-play[0])/(play[1]-play[0]),
      closest:Math.sqrt(this.closestSq), t:this.time};
  }
}
