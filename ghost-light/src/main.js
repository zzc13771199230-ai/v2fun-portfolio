import * as THREE from 'three';
import { loadManifest,loadProps,loadRig,releaseAssetDecoder,useFixture } from './rig.js';
import { calibrate,pathDistanceSq,Replay } from './motion.js';
import { createStage } from './scene.js';
import { direct } from './camera.js';
import { stageAudio } from './audio.js';
import { interfaceFor } from './ui.js';

const query=new URLSearchParams(location.search);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const low=query.get('quality')==='low'||matchMedia('(max-width: 620px), (pointer: coarse)').matches;
const manifest=await loadManifest();
let [rig,props]=await Promise.all([loadRig(manifest),loadProps(manifest)]);
releaseAssetDecoder();
let layout;
try{layout=calibrate(rig);}catch(error){
  if(rig.source==='procedural_test_rig')throw error;
  rig=useFixture(error.message);layout=calibrate(rig);
}
const art={photo:'./assets/backstage_photo.jpg',backdrop:'./assets/stage_backdrop.jpg',...manifest.art};
const host=document.getElementById('stage');
const stage=createStage({host,rig,layout,props,art,reduced,low});
const camera=direct(stage.camera,stage.renderer.domElement,reduced),audio=stageAudio();
const outcomes=[];
let phase='intro',cue=layout.cue1,available=layout.marks,selected=layout.initial,age=0,dAwake=0,dMiss=0,dHit=0,
  replay=null,replayPreview=false,lampAt='hand',replayCount=0,captionBeat=0,contactAt=null,touchStart=null;

const propCredit=manifest.propProvenance==='v2fun_ai_3d_modeling'&&Object.values(props).some(Boolean)
  ? 'Props: V2Fun AI 3D Modeling' : '';
const ui=interfaceFor(rig,{go,reset,choose,sound:audio.toggle,check:stage.check},propCredit);
function transition(next){phase=next;age=0;captionBeat=0;ui.phase(next,cue.number);}
function choose(mark){
  if(phase!=='placement'||!available.includes(mark))return;
  ui.setSound(audio.engage());
  if(selected!==mark){audio.event('place');selected=mark;stage.choose(mark,{final:cue.number===2});ui.selected(mark);}
  ui.speak(cue.number===1?'Call GO to replay the reach.':'See if the light meets his hand.','instruction');
}
function go(){
  if(phase!=='placement')return;
  ui.setSound(audio.engage());stage.choose(selected,{final:cue.number===2,snap:true});begin(false);
}
function begin(preview){
  replayPreview=preview;replay=new Replay(rig,cue,selected.socket);contactAt=null;
  dMiss=0;dHit=0;transition('replay');
  if(!preview){
    ui.speak('');camera.set(cue.number===1?'replay':'handoff',{socket:selected.socket});
  }
  stage.trace(replay.time);
}
function standby(){
  transition('placement');camera.set('standby');ui.standby(cue.number,available,selected);
  if(!performance.getEntriesByName('ghost-light:first-standby').length)performance.mark('ghost-light:first-standby');
}
function touchDown(hitTime){
  contactAt=hitTime;dHit=1;lampAt=cue.number===1?'stand':'child';
  stage.feedback('hit');audio.event('contact');
}
function finishReplay(result){
  const landed=result.hit;
  ui.outcome(landed?'hit':'miss');
  outcomes.push({cue:cue.number,mark:selected.id,hit:landed,preview:replayPreview,closest:result.closest,
    hitTime:contactAt,finishedAt:result.t,clip:rig.clip.name});
  if(outcomes.length>40)outcomes.shift();
  replay=null;
  if(!landed){
    stage.feedback('miss');dMiss=1;audio.event('miss');replayCount++;
    standby();
    if(replayPreview){
      ui.speak(cue.number===1?'This rehearsal room comes down tomorrow.':'One reach is left. Nothing in the boxes fits it.');
    }else ui.speak(cue.number===1?'His hand reached the same place. Move the stand.':'The hand still waits. Try another mark.','miss');
    return;
  }
  stage.trace();
  if(cue.number===1){
    stage.open(1);audio.event('reveal');camera.set('reveal');
    transition('reveal');ui.speak('Cue 1 — Complete','instruction');
  }else{
    stage.open(2);audio.event('final');camera.set('finale');
    transition('finale');ui.speak('');
  }
}
function second(){
  cue=layout.cue2;available=layout.finalMarks;selected=available[0];replayCount=0;lampAt='hand';
  stage.setCue(2);stage.choose(selected,{final:true,snap:true});audio.event('second');
  camera.set('handoff');ui.speak('One reach is left.');begin(true);
  if(cue.play[0]-layout.cue1.play[1]>.20)stage.recallLamp();
}
function reset(){
  cue=layout.cue1;available=layout.marks;selected=layout.initial;replay=null;contactAt=null;
  replayCount=0;dAwake=0;dMiss=0;dHit=0;lampAt='hand';outcomes.length=0;
  audio.event('reset');stage.reset();camera.reset();rig.pose(cue.play[0]);
  ui.outcome('');ui.selected(selected);ui.speak('');transition('intro');
}

stage.renderer.domElement.addEventListener('pointerdown',e=>{touchStart={x:e.clientX,y:e.clientY,id:e.pointerId};});
stage.renderer.domElement.addEventListener('pointercancel',()=>{touchStart=null;});
stage.renderer.domElement.addEventListener('pointerup',e=>{
  const start=touchStart;touchStart=null;
  if(phase!=='placement'||e.button!==0||!start||e.pointerId!==start.id||Math.hypot(start.x-e.clientX,start.y-e.clientY)>9)return;
  const hit=stage.pick(e.clientX,e.clientY,available);if(hit)choose(hit);
});
window.addEventListener('resize',()=>{stage.resize();camera.resize();});
let last=performance.now();
document.addEventListener('visibilitychange',()=>{last=performance.now();audio.visibility(document.hidden);});
reset();
ui.ready();

function render(now){
  const dt=THREE.MathUtils.clamp((now-last)/1000,0,.20);last=now;
  if(!document.hidden){
    age+=dt;
    if(phase==='intro'){
      if(age>.37&&captionBeat===0){captionBeat=1;ui.speak('Every theatre leaves one light on for its ghosts.');}
      if(age>(reduced?1.12:1.75))begin(true);
    }
    if(phase==='replay'&&replay){
      const result=replay.advance(dt,reduced);
      stage.trace(result.t);
      if(result.hit&&contactAt===null)touchDown(result.hitTime);
      if(result.done)finishReplay(result);
    }
    if(phase==='placement'){
      if(replayCount===1&&age>2.65&&captionBeat===0){
        captionBeat=1;
        ui.speak(cue.number===1?'Move the stand to a mark. Then call GO.':'Move your light to a mark. Then call GO.','instruction');
      }
      if(cue.number===2&&age>11&&captionBeat===1){captionBeat=2;ui.speak('Some marks were never meant for props.');}
    }
    if(phase==='reveal'&&age>(reduced?1.72:3.36))second();
    if(phase==='finale'){
      if(age>(reduced?.86:2.2)&&captionBeat===0){captionBeat=1;ui.speak('Rooms vanish. The body remembers.');}
      if(age>(reduced?2.3:4.0)&&captionBeat===1){captionBeat=2;ui.speak('Now the light is yours.');}
      if(age>(reduced?3.14:5.94))transition('ended');
    }
    dAwake=THREE.MathUtils.damp(dAwake,phase==='intro'?0:1,5.0,dt);
    dMiss=THREE.MathUtils.damp(dMiss,0,1.5,dt);dHit=THREE.MathUtils.damp(dHit,0,2.1,dt);
    rig.look(dAwake,dMiss,dHit);
    camera.tick(dt,replay?.hand);
    stage.update(dt,{lampAt,showTarget:phase==='placement'||(phase==='replay'&&!replayPreview)});
    audio.tick();stage.render(dt);
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);

if(query.has('qa')){
  // Read-only diagnostics for local QA. No alternate game logic or skipped cues.
  Object.defineProperty(window,'ghostLightQA',{value:()=>({
    phase,cue:cue.number,mark:selected.id,source:rig.source,fallbackReason:rig.fallbackReason??'',
    lampAt,contactAt,firstInteractiveMs:performance.getEntriesByName('ghost-light:first-standby')[0]?.startTime,
    cameraPosition:stage.camera.position.toArray(), placementSettled:camera.placementSettled,
    lampBaseY:stage.lampBaseY, trayHeight:stage.trayHeight,
    wrist:rig.wrist.name,clip:rig.clip.name,props:Object.keys(props).filter(key=>props[key]),doorAngle:stage.doorAngle,
    legs:new THREE.Box3().setFromObject(rig.root,true).min.y,
    anchors:[layout.cue1,layout.cue2].map(c=>({time:c.anchor.t,position:c.anchor.wrist.toArray()})),
    markers:available.map(m=>{
      const point=m.floor.clone().setY(.004).project(stage.camera);
      const bounds=stage.renderer.domElement.getBoundingClientRect();
      return {id:m.id,distance:Math.sqrt(pathDistanceSq(cue,m.socket)),position:m.floor.toArray(),
        screen:[bounds.left+(point.x+1)*bounds.width/2,bounds.top+(1-point.y)*bounds.height/2]};
    }),
    outcomes:outcomes.map(o=>({...o}))
  })});
}
