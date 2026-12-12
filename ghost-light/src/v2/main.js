import * as THREE from 'three';
import { loadManifest,loadProps,loadRig,releaseAssetDecoder,useFixture } from '../rig.js';
import { HIT_RADIUS,Replay,pathDistanceSq } from '../motion.js';
import { stageAudio } from '../audio.js';
import { HAND_CORD_CLEARANCE,PHOTO_URL,STATIONS,buildTheatre } from './theatre.js';
import { DESK_VIEW,DESK_AIM,DESK_LOOK } from './desk.js';
import { createWalker,shots } from './walker.js';
import { STANDBY_SHOT,keepStandOnFloor,movePerformer,nearbyStandMark,receiverSocket,stageMarks,standSocket } from './marks.js';
import { contactViz,memoryFigure,closestReach } from './memory-figure.js';
import { MEMORY_STAGING,createMemoryInteractor } from './memory-interact.js';
import { createMemoryTool,stationProgress,coverage } from './games.js';
import { theatreHUD } from './hud.js';

const query=new URLSearchParams(location.search);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
// Touch is decided by the primary pointer alone. Touch-screen laptops and headless
// desktop Chrome both report maxTouchPoints>0 while still using mouse and keyboard,
// so consulting it made desktop players see "Tap the floor to walk".
const touch=matchMedia('(pointer: coarse)').matches;
const low=matchMedia('(max-width: 740px)').matches||(touch&&matchMedia('(max-width: 1023px)').matches)||query.get('quality')==='low';
const manifest=await loadManifest();
const loadingText=document.querySelector('#loading p');
const totalAssets=1+(Array.isArray(manifest.enabledProps)?manifest.enabledProps.length:0);
let loadedAssets=0;
const onAssetLoaded=()=>{
  loadedAssets++;
  if(loadingText)loadingText.textContent=`Setting the stage… (${Math.min(loadedAssets,totalAssets)}/${totalAssets})`;
};
let [rig,props]=await Promise.all([loadRig(manifest,onAssetLoaded),loadProps(manifest,onAssetLoaded)]);
releaseAssetDecoder();
let blocking;
try{blocking=stageMarks(rig,manifest);}catch(error){
  if(rig.source==='procedural_test_rig')throw error;
  rig=useFixture(error.message);blocking=stageMarks(rig,manifest);
}
const app=document.getElementById('experience'),host=document.getElementById('stage');
const world=buildTheatre({host,rig,blocking,models:props,low,reduced}),{camera,lantern,pedestal}=world;
const sparks=memoryFigure(world.scene,rig,world.glow,low),viz=contactViz(world.scene,blocking,world.glow);
const interactor=createMemoryInteractor(rig,world.scene,world.glow);
const audio=stageAudio(),shot=shots(camera,reduced);
const gameStations=STATIONS.map(s=>({...s,marker:new THREE.Vector3(s.pos[0],s.pos[1]+.34,s.pos[2])}));
const hallLimits=[0,1.5,-8.3],hallSpawn=[-.85,3.08],hallAim=[-.54,2.36,-2.82],stageLine=-5.32,up=new THREE.Vector3(0,1,0);
const standSpot=new THREE.Vector3(),standTarget=new THREE.Vector3(),standDragPoint=new THREE.Vector3(),hand=new THREE.Vector3(),grasp=new THREE.Vector3(),palmPos=new THREE.Vector3(),bailTop=new THREE.Vector3(),socket=new THREE.Vector3(),holdTip=new THREE.Vector3();
const lampGoal=new THREE.Vector3(),lampPos=new THREE.Vector3(),lampStart=new THREE.Vector3(),lampHandle=new THREE.Vector3(),lampExit=new THREE.Vector3();
const releaseForward=new THREE.Vector3(0,0,1).applyAxisAngle(up,blocking.stage.yaw);
const viewDirection=new THREE.Vector3(),viewRight=new THREE.Vector3();
const trayHeight=world.tray;
const missReach=new THREE.Vector3();
const NEAR_RANGE=1.8;
const childAim=[blocking.stage.base.x-.015,1.06,blocking.stage.base.z-.12];
const nearKid=()=>player.position.distanceToSquared(blocking.child.floor)<=.35**2;
let act=0,mode='desk',age=0,t=0,selected=blocking.initial,diaryMode='first',inspecting='',currentStation=null;
let memory=[false,false,false],photos=[null,null,null,null],gameState=stationProgress(),game=null,pendingPhoto=null;
let avatarT=blocking.cue1.play[0],replay=null,playback=null,standReplay=null,waiting=0,outcome='',outcomeAge=0,stageOffered=false,stagePoseT=blocking.cue2.play[0];
let guide=false,check=false,freeStage=false,nearLast=false,kneelHeld=false,finalAvailable=false,stats=[],gesture=null;
let lampMode='off',previousLamp='off',lampTravel=1,acrossStageLine=false,collectionShot='',introCount=0,memoryStartT=0,memorySpotCfg=null;
let soundEnabled=false,lastCapturePhase='',standDrag=null,standHover=false;
const collisions=()=>{
  const list=[...world.fixed];
  if(act>=2)list.push({x:pedestal.position.x,z:pedestal.position.z,radius:.257});
  // The memory is not a solid wall. Leave a physical child-height approach in
  // front of the planted actor instead of swallowing the old spike mark.
  if(act===3)list.push({x:blocking.stage.base.x,z:blocking.stage.base.z,radius:.106});
  return list;
};
const player=createWalker({obstacles:collisions,gate:()=>world.passable,reduced,stepSound:stage=>audio.event(stage?'stageStep':'step')});
let startLanguage=manifest.language;
try{startLanguage=localStorage.getItem('ghost-light-language')??startLanguage;}catch{}
const propCredit=manifest.propProvenance==='v2fun_ai_3d_modeling'&&Object.values(props).some(Boolean);
const ui=theatreHUD({locale:startLanguage,source:rig.source,propCredit,callbacks:{station:approachStation,
  sound(){const on=audio.toggle();soundEnabled=on;if(!on)audio.endRadio();return on;},check(on){check=on;},kneel:setKneel,
  guide:openGuide,language(lang){world.desk.setDiary(diaryMode,lang);game?.setLocale(lang);}}});

const canvas=world.renderer.domElement;
const locked=()=>!touch&&document.pointerLockElement===canvas;
function releasePointer(){if(document.pointerLockElement)try{document.exitPointerLock?.();}catch{}}
function renderMissionCard(t){
  const box=document.createElement('div');box.className='mission-card';
  const h=document.createElement('h3');h.textContent=t('guideHead');
  const ol=document.createElement('ol');
  for(const k of ['guideStep1','guideStep2','guideStep3']){const li=document.createElement('li');li.textContent=t(k);ol.append(li);}
  const keys=document.createElement('p');keys.className='keys';keys.textContent=t(touch?'guideControlsTouch':'guideControlsDesktop');
  box.append(h,ol,keys);return box;
}
function openGuide(){
  if(mode==='inspect'||mode==='memory')return;
  audible();releasePointer();
  ui.show({title:'guideTitle',body:'',renderTool:renderMissionCard,onClose:()=>ui.dismiss()});
}
function syncObjective(){
  if(mode==='desk')ui.setObjective('objDesk');
  else if(mode==='walk'||mode==='approach'){const n=memory.filter(Boolean).length;ui.setObjective(n===0?'objWalk0':n===1?'objWalk1':'objWalk2');}
  else if(mode==='standby'||mode==='cue1')ui.setObjective('objStandby');
  else if(mode==='stage'){
    if(player.position.z>stageLine)ui.setObjective('objStageWalk');
    else if(!nearKid())ui.setObjective('objStageKid');
    else ui.setObjective('objStageKneel');
  }else if(mode==='epilogue')ui.setObjective('objEpilogue');
  else ui.setObjective('');
}
function audible(){soundEnabled=audio.engage();ui.setSound(soundEnabled);}
function transition(name,nextAct=act){
  if(!['walk','stage'].includes(name))releasePointer();
  if(name!=='standby'){standDrag=null;standHover=false;canvas.style.cursor='';}
  act=nextAct;mode=name;age=0;ui.phase(act,mode);refreshRail();syncObjective();
}
function action(id,onClick,options={}){return {id,onClick,...options};}
function refreshRail(){
  let list=[],kind=mode;
  if(mode==='desk'||mode==='epilogue'){
    kind='desk';
    if(mode==='epilogue')list.push(action('again',reset,{className:'key'}));
    else list.push(action('desk',openDiary,{className:'key'}));
    list.push(...['clock','turntable','plan','polaroids','glasses'].map(id=>action(id,()=>openObject(id))));
  }else if(mode==='walk'||mode==='approach'){
    list=gameStations.map((s,i)=>action(s.id,()=>approachStation(s.id),{className:memory[i]?'station-seen':'',disabled:mode==='approach'&&currentStation===s}));
  }else if(mode==='standby'){
    list=[{id:'standbyText',key:'cue1',divider:true},...blocking.marks.map(m=>action(m.id,()=>chooseMark(m),{raw:m.id,kind:m.kind,pressed:selected===m,aria:`${m.id} · ${m.kind}`})),action('go',playStand,{className:'key'})];
    if(freeStage)list.push(action('recenter',standby));
  }else if(mode==='stage'){
    if(player.position.z>stageLine)list.push(action('toStage',walkOntoStage,{className:'key'}));
    else if(!nearKid())list.push(action('toKid',walkToKid,{className:'key'}));
    // Keep the hold action distinct from navigation; its target is a real height.
  }else if(mode==='final'&&finalAvailable)list=[action('return',returnToDesk,{className:'key'})];
  ui.setRail(kind,list);
}
function deskShot(seconds=0,after=null,ending=mode==='epilogue'){
  const portrait=camera.aspect<1;
  const pos=[...DESK_VIEW],aim=[...DESK_AIM];
  // Portrait pulls back and widens so all six desk objects (including the reading
  // glasses at the far left) stay inside the frame and remain tappable.
  if(portrait){pos[0]+=.13;pos[1]+=.32;pos[2]+=.21;aim[0]+=.14;}
  // The epilogue view tilts down and pulls back a little so the open diary and the four
  // developed prints both clear the closing caption band on 16:9, 16:10 and portrait.
  if(ending){pos[0]+=.14;pos[2]+=.20;aim[0]+=.16;aim[1]-=.20;}
  const halfWidth=portrait?.38:.42;
  const fov=Math.max(39,THREE.MathUtils.radToDeg(2*Math.atan(halfWidth/camera.aspect)));
  shot.move(pos,aim,fov,seconds,after);
}
function showDesk(next='desk'){
  ui.dismiss();inspectOff();ui.showAlbum(false);ui.help('');ui.showCredits(next==='epilogue');
  transition(next,next==='epilogue'?3:0);ui.say(next==='epilogue'?'final2':'deskHint',next==='epilogue'?'keyline':'note');
}
function openObject(id){
  if(!['desk','epilogue'].includes(mode))return;
  audible();const back=mode;
  transition('deskObject');
  // Aim points come from the desk itself, so the close-ups follow the staged props.
  // In the epilogue the four prints fan out on the clear front-right apron.
  const target=id==='polaroids'&&back==='epilogue'?DESK_LOOK.polaroidsEpilogue:(DESK_LOOK[id]??DESK_AIM);
  const view=[target[0]+.03,target[1]+.64,Math.min(4.23,target[2]+.50)];
  shot.move(view,target,41,.76,()=>{
    let tool=null;
    if(id==='polaroids'&&photos.some(Boolean)){
      tool=document.createElement('div');tool.className='album-sheet';
      for(const photo of photos.filter(Boolean)){
        const img=document.createElement('img');img.className='memory-card';img.alt=ui.t('developed');img.src=photo.toDataURL('image/jpeg',.84);tool.append(img);
      }
    }
    ui.show({title:id,body:id==='polaroids'&&photos.some(Boolean)?'developed':`${id}Text`,klass:'page',tool,
      onClose:()=>{ui.dismiss();deskShot(.8,()=>showDesk(back),back==='epilogue');}});
  });
}
function openDiary(){
  if(mode!=='desk')return;
  audible();diaryMode='open';world.desk.setDiary(diaryMode,ui.locale);transition('diary',0);
  shot.move([DESK_LOOK.diary[0]+.03,DESK_LOOK.diary[1]+.80,DESK_LOOK.diary[2]+.53],DESK_LOOK.diary,42,.65);
  ui.say('');ui.show({title:'chapter',body:'diary',klass:'page',renderTool:renderMissionCard,actions:[action('enter',enterHall,{className:'key'})],
    onClose:()=>{ui.dismiss();diaryMode='first';world.desk.setDiary(diaryMode,ui.locale);transition('returning',0);deskShot(.64,()=>showDesk());}});
}
function enterHall(){
  if(mode!=='diary')return;
  audible();ui.dismiss();transition('entering',1);ui.say('welcome');ui.showAlbum(true);
  player.set(...hallSpawn,hallAim);
  shot.move([hallSpawn[0],1.60,hallSpawn[1]],hallAim,55,3.5,()=>{
    transition('walk');ui.help(touch?'touchHelp':'walkHelp');introCount++;
  },.57);
}
function inspectOff(){if(game){game.dispose();game=null;}audio.endRadio();inspecting='';currentStation=null;collectionShot='';}
function approachStation(id){
  if(mode!=='walk'&&mode!=='approach')return;
  const s=gameStations.find(v=>v.id===id);if(!s)return;
  audible();currentStation=s;
  const ok=player.go(...s.approach,()=>inspectStation(s),{routeAround:true});
  if(ok){transition('approach');ui.say('pending','note');}
  else{currentStation=null;transition('walk');ui.say('walkHelp','note');}
}
function inspectStation(s){
  player.stop();currentStation=s;inspecting=s.id;transition('inspect');ui.help('');ui.say('');
  shot.move(s.camera,s.aim,s.fov,1.0,()=>{
    if(mode!=='inspect'||currentStation!==s)return;
    if(memory[s.photo]){showMemoryPage(s,false);return;}
    game=createMemoryTool(s.id,gameState,{onWin:()=>recover(s),onTune:f=>{world.setDial(f);audio.tune(f);},
      onSnap:kind=>audio.event(kind==='paper'?'paper':'hinge'),locale:ui.locale,photoURL:PHOTO_URL});
    ui.show({title:s.id,body:`${s.id}Hint`,tool:game.root,station:s.id,onClose:leaveInspection});
  });
}
function memoryClip(s){return s.id==='photo'?blocking.cue2:blocking.cue1;}
function memoryClipName(s){return s.id==='mirror'?'V2Fun_Memory_Mirror':s.id==='radio'?'V2Fun_Memory_Radio':'V2Fun_Memory_Photo';}
function recover(s){
  if(mode!=='inspect'||memory[s.photo])return;
  memory[s.photo]=true;audio.endRadio();audio.event(s.id==='radio'?'radio':'contact');
  if(game){game.dispose();game=null;}
  ui.dismiss();transition('memory');collectionShot=s.id;
  // Wide unobstructed side-3/4 camera (~3.1 m away) + zero-clipping stance facing straight into each prop,
  // paired with live 2-bone arm IK (wipe mirror, tune radio knob, trace 1989 photo frame).
  const cfg=MEMORY_STAGING[s.id]??MEMORY_STAGING.mirror;
  const cue=memoryClip(s);
  memoryStartT=blocking.cue1.play[0];
  avatarT=memoryStartT;
  lampMode='off';
  memorySpotCfg={pos:cfg.spot,target:cfg.aim,end:cfg.camEnd};
  movePerformer(rig,{base:new THREE.Vector3(...cfg.pose),yaw:cfg.yaw},avatarT);
  interactor.apply(s.id,0,world);
  shot.move(cfg.cam,cfg.aim,camera.aspect<.75?56:48,.85,()=>{
    if(mode==='memory'&&memorySpotCfg)shot.move(memorySpotCfg.end,cfg.aim,camera.aspect<.75?54:46,4.8);
  });
  ui.say(s.id==='radio'?'radioAct':s.id==='photo'?'photoAct':'mirrorAct','note');
}
function showMemoryPage(s,recovered){
  const body=s.id==='radio'?'radioDone':s.id==='photo'?'photoDone':'mirrorDone';
  const detail=s.id==='mirror'?'blue':s.id==='photo'?'photoMark':'radioBroadcast';
  const tool=photos[s.photo]?new Image():null;
  if(tool){tool.className='memory-card';tool.alt=ui.t('developed');tool.src=photos[s.photo].toDataURL('image/jpeg',.82);}
  if(recovered)transition('memoryPage');
  ui.show({title:s.id,body,detail,tag:'ready',klass:'page',tool,station:s.id,
    actions:[action('continue',leaveInspection,{className:'key'})],onClose:leaveInspection});
}
function leaveInspection(){
  if(!['inspect','memory','memoryPage'].includes(mode))return;
  ui.dismiss();inspectOff();interactor.hideSparkles();lampMode='off';memorySpotCfg=null;
  if(memory.every(Boolean)){beginCueOne();return;}
  transition('leaving');
  const pos=[player.position.x,1.60,player.position.z],look=[0,1.06,-2.43];
  player.lookAt(...look);
  shot.move(pos,look,55,.76,()=>{transition('walk');ui.help(touch?'touchHelp':'walkHelp');ui.say('hallHint','note');});
}
function beginCueOne(){
  selected=blocking.initial;standSpot.copy(selected.floor);pedestal.position.copy(standSpot);
  avatarT=blocking.cue1.play[0];movePerformer(rig,blocking.hall,avatarT);
  outcome='';guide=false;ui.help('');lampMode='hand';previousLamp='off';
  transition('gather',2);ui.say('arrives');
  standbyShot(2.35,standby);
}
function standbyShot(duration,after=null){
  const portrait=camera.aspect<.9;
  const fov=portrait?Math.max(STANDBY_SHOT.tall,THREE.MathUtils.radToDeg(2*Math.atan(.31/camera.aspect))):STANDBY_SHOT.wide;
  shot.move(STANDBY_SHOT.position,STANDBY_SHOT.aim,Math.min(80,fov),duration,after);
}
function standby(){
  freeStage=false;player.stop();transition('standby',2);
  standbyShot(.97);
  if(outcome!=='miss')ui.say('standHint','note');
}
function chooseMark(m){
  if(mode!=='standby')return;
  audible();setStand(m.floor,m);audio.event('place');
}
function setStand(point,mark){
  selected=mark;standSpot.copy(point);pedestal.position.copy(point);ui.setSelected(mark?.id??'');
}
function updateDrag(e,snap=false){
  if(!standDrag||e.pointerId!==standDrag.id)return;
  const point=world.onFloor(e.clientX,e.clientY);
  if(!point)return;
  keepStandOnFloor(point.add(standDrag.offset),blocking.hall.base,standDragPoint);
  const mark=snap?nearbyStandMark(standDragPoint,blocking.marks):null;
  if(snap){setStand(mark?.floor??standDragPoint,mark);if(mark)audio.event('place');}
  else{standSpot.copy(standDragPoint);if(selected){selected=null;ui.setSelected('');}}
}
function playStand(){
  if(mode!=='standby'||standDrag)return;
  audible();player.stop();guide=false;outcome='';lampMode='hand';
  standSocket(pedestal.position,blocking.cue1,standTarget);
  standReplay=new Replay(rig,blocking.cue1,standTarget);transition('cue1',2);ui.say('');
  shot.move([1.92,1.66,.96],[-.25,1.06,-2.23],camera.aspect<.75?52:39,.75);
}
function record(cue,result,extra={}){
  stats.push({cue,hit:result.hit,hitTime:result.hitTime,closest:result.closest,animation:rig.clip.name,...extra});
  if(stats.length>55)stats.shift();
}
function firstCueTick(dt){
  playback=standReplay.advance(dt,reduced);avatarT=playback.t;
  if(playback.hit&&outcome!=='hit'&&memory[1]){outcome='hit';outcomeAge=0;lampMode='stand';audio.event('contact');}
  if(!playback.done)return;
  record(1,playback,{mark:selected?.id??null,socket:standTarget.toArray()});
  standReplay=null;const result=playback;playback=null;
  if(!result.hit||!memory[1]){
    outcome='miss';outcomeAge=0;guide=true;audio.event('miss');
    // Remember the exact spot his real 61-bone right hand reached on this cue.
    missReach.copy(closestReach(blocking.cue1,standTarget));
    standby();ui.say(result.hit?'noPower':'miss','cool');return;
  }
  world.open(true);audio.event('reveal');transition('opening',2);ui.say('cueDone','note');
  shot.move([.08,1.82,.58],[0,1.59,-12],camera.aspect<.75?59:45,3.9);
}
function takeStage(){
  transition('crossing',3);ui.say('walkStage');avatarT=blocking.cue2.play[0];lampMode='off';
}
function finishCrossing(){
  movePerformer(rig,blocking.stage,blocking.cue2.play[0]);previousLamp='off';lampMode='hand';
  player.set(.07,.43,[0,1.38,-10.5]);player.view(camera);camera.fov=55;camera.updateProjectionMatrix();
  acrossStageLine=false;transition('stage',3);waiting=.22;stageOffered=false;stagePoseT=blocking.cue2.play[0];nearLast=false;outcome='';guide=false;ui.help(touch?'touchHelp':'walkHelp');
}
function walkOntoStage(){if(mode==='stage'){audible();player.go(.34,-6.12,()=>{player.lookAt(...hallLimits);refreshRail();},{routeAround:true});}}
function walkToKid(){if(mode!=='stage')return;audible();const m=blocking.child.floor;player.go(m.x,m.z,()=>player.lookAt(...childAim),{routeAround:true});}
function setKneel(yes){
  if(mode!=='stage'){kneelHeld=false;return;}
  if(yes&&!kneelHeld&&nearKid()){audible();audio.event('kneel');}
  kneelHeld=yes;
}
function stageTick(dt){
  const isNear=nearKid();
  player.update(dt,kneelHeld&&isNear?blocking.cue2.anchor.wrist.y+.35:null);
  const near=nearKid();
  if(near&&!gesture?.drag&&(kneelHeld||!nearLast))player.settleLook(...childAim,dt);
  player.view(camera);
  const fov=near?(camera.aspect<.75?66:62):55;
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
  if(near!==nearLast){nearLast=near;refreshRail();syncObjective();if(near)ui.say(touch?'holdTouch':'hold','note');}
  ui.kneel(near,kneelHeld&&near);
  receiverSocket(player,blocking.child,socket);
  // Stand completely still and serene while the player approaches across the stage (no repeating loops!).
  if(!near){
    replay=null;playback=null;stageOffered=false;waiting=.22;
    stagePoseT=THREE.MathUtils.damp(stagePoseT,blocking.cue2.play[0],3.8,dt);
    avatarT=stagePoseT;rig.pose(stagePoseT);
    return;
  }
  // Once the player reaches the old mark, extend the Ghost Light ONCE smoothly to the child's height,
  // then hold steadily there (zero snapping back or looping) until the player kneels to meet his hand.
  if(!stageOffered){
    if(!replay){
      waiting-=dt;
      stagePoseT=THREE.MathUtils.damp(stagePoseT,blocking.cue2.play[0],4.5,dt);
      avatarT=stagePoseT;rig.pose(stagePoseT);
      if(waiting<=0){replay=new Replay(rig,blocking.cue2,socket);playback=null;}
      return;
    }
    replay.socket.copy(socket);playback=replay.advance(dt,reduced);avatarT=stagePoseT=playback.t;
    if(playback.hit){record(2,playback,{height:socket.y,eye:player.eye,feet:player.position.toArray(),kneeling:kneelHeld});acceptLamp();return;}
    if(playback.done||replay.time>=blocking.cue2.contact[1]){
      record(2,playback,{height:socket.y,eye:player.eye,feet:player.position.toArray(),kneeling:kneelHeld});
      replay=null;playback=null;stageOffered=true;outcome='miss';outcomeAge=0;
      if(player.eye>1.39){ui.say('smaller','cool');audio.event('miss');}
    }
    return;
  }
  // Hold peacefully still at the child-height handover pose; lowering into real 15 cm hand contact completes the handover.
  stagePoseT=THREE.MathUtils.damp(stagePoseT,blocking.cue2.anchor.t,4.5,dt);
  avatarT=stagePoseT;rig.sample(stagePoseT,hand,holdTip);
  const d=holdTip.distanceTo(socket);
  if(d<=HIT_RADIUS){
    record(2,{hit:true,hitTime:stagePoseT,closest:d},{height:socket.y,eye:player.eye,feet:player.position.toArray(),kneeling:kneelHeld});
    acceptLamp();
  }
}
function acceptLamp(){
  replay=null;playback=null;outcome='hit';outcomeAge=0;lampMode='player';audio.event('contact');audio.event('final');
  player.stop();ui.kneel(false,false);ui.help('');finalAvailable=false;transition('final',3);ui.say('');world.finale(true);
  const eye=player.eye,pos=[player.position.x,eye,player.position.z];
  shot.move(pos,[pos[0]+.29,eye+.66,pos[2]-13.7],camera.aspect<.75?60:52,1.04);
  lastCapturePhase='true-handoff';
}
function returnToDesk(){
  if(mode!=='final'||!finalAvailable)return;
  audible();transition('returning',3);ui.cover(true);ui.say('');lampMode='off';
}
function reset(){
  game?.dispose();game=null;audio.endRadio();audio.event('reset');inspectOff();interactor.hideSparkles();
  memory=[false,false,false];photos=[null,null,null,null];gameState=stationProgress();pendingPhoto=null;stats.length=0;guide=false;outcome='';
  replay=null;standReplay=null;playback=null;stageOffered=false;stagePoseT=blocking.cue2.play[0];selected=blocking.initial;standSpot.copy(selected.floor);pedestal.position.copy(standSpot);
  lampMode='off';previousLamp='off';lampTravel=1;kneelHeld=false;finalAvailable=false;freeStage=false;
  diaryMode='first';world.desk.setDiary(diaryMode,ui.locale);world.reset();ui.cover(false);ui.kneel(false,false);
  for(let i=0;i<4;i++){ui.picture(i,null);world.desk.showPhoto(i,null,t);}
  player.set(...hallSpawn,hallAim);avatarT=blocking.cue1.play[0];movePerformer(rig,blocking.hall,avatarT);
  introCount=0;acrossStageLine=false;nearLast=false;lastCapturePhase='';
  deskShot();showDesk();
}
function lampTick(dt){
  const show=lampMode!=='off';lantern.group.visible=show;
  if(!show){previousLamp='off';lantern.updateCord?.(false);return;}
  const yaw=rig.root.rotation.y-blocking.standbyYaw;
  lantern.group.rotation.y=yaw;
  lampHandle.copy(lantern.handle).applyAxisAngle(up,yaw);
  const stageCarry=act===3&&lampMode==='hand';
  if(lampMode==='stand')lampGoal.copy(pedestal.position).y=trayHeight;
  else if(lampMode==='player'){
    camera.getWorldDirection(viewDirection);viewRight.crossVectors(viewDirection,up).normalize();
    // Carry the lamp on the viewer's side of the handoff plane, not through
    // the performer. Keep it framed on both portrait and landscape screens.
    lampGoal.copy(camera.position).addScaledVector(viewDirection,.44).addScaledVector(viewRight,THREE.MathUtils.clamp(camera.aspect*.109,.071,.194));
    lampGoal.y=camera.position.y-.343;
  }else{
    rig.grip.getWorldPosition(grasp);
    lampGoal.copy(grasp).sub(lampHandle);
    // A short visible carrying loop keeps the rigid lamp clear of the fingers
    // in both acts. The stand surface is measured from the same suspension.
    lampGoal.y-=HAND_CORD_CLEARANCE;
  }
  if(previousLamp!==lampMode){
    lampStart.copy(lampPos);lampTravel=previousLamp==='off'?1:0;
    if(lampMode==='player')lampExit.copy(lampStart).addScaledVector(releaseForward,.235);
    previousLamp=lampMode;
  }
  lampTravel=Math.min(1,lampTravel+dt/(lampMode==='player'?.47:.23));
  if(lampMode==='player'){
    // Withdraw toward the receiving player before raising the lamp. A direct
    // diagonal lift would carry the glass and cap back through the hand.
    const forward=viewDirection.subVectors(lampGoal,lampExit).dot(releaseForward);
    if(forward<0)lampGoal.addScaledVector(releaseForward,-forward);
    if(lampTravel<.44)lampPos.lerpVectors(lampStart,lampExit,THREE.MathUtils.smoothstep(lampTravel,0,.44));
    else lampPos.lerpVectors(lampExit,lampGoal,THREE.MathUtils.smoothstep(lampTravel,.44,1));
  }else lampPos.lerpVectors(lampStart,lampGoal,THREE.MathUtils.smoothstep(lampTravel,0,1));
  lantern.group.position.copy(lampPos);
  const lit=lampMode==='stand'||lampMode==='player'||(act===3&&world.passable);
  const level=lit?1:memory[1]?.32:0;
  const carried=lampMode==='player',approach=stageCarry;
  // Keep the braided carrying cord & wrapped hand loop physically locked between his palm and the brass bail whenever carried.
  if(lampMode==='hand'){
    rig.wrist.getWorldPosition(hand);
    rig.palm.getWorldPosition(palmPos);
    bailTop.copy(lampPos).add(lampHandle);
    lantern.updateCord?.(true,hand,palmPos,bailTop,approach?1.2:1.0);
    lantern.setBailGlow?.(approach?.22:.18);
  }else{
    lantern.updateCord?.(false);
    lantern.setBailGlow?.(carried?.04:.12);
  }
  lantern.light.intensity=(carried?2.55:approach?4.85:.40+level*8.6)*(1+.027*Math.sin(t*3.23));
  lantern.filament.material.color.set(0xFFF1D6).multiplyScalar(carried?1.22:approach?1.63:.97+level*1.81);
  lantern.sprite.material.opacity=carried?.14:approach?.36:.33+level*.24;
  lantern.sprite.scale.setScalar(carried?.23:.34);
  for(const m of lantern.emissiveMats)m.emissiveIntensity=carried?.59:approach?.89:.15+level*1.51;
}
function nearbyStation(){
  if(mode!=='walk')return null;
  let best=null,bestD=NEAR_RANGE;
  for(const s of gameStations){
    const d=Math.hypot(player.position.x-s.pos[0],player.position.z-s.pos[2]);
    if(d<bestD){best=s;bestD=d;}
  }
  return best;
}
function pointerClick(e){
  if(mode==='desk'||mode==='epilogue'){
    const id=world.pick(e.clientX,e.clientY,'desk');if(id==='diary'&&mode==='desk')openDiary();else if(id&&id!=='diary')openObject(id);return;
  }
  if(mode==='standby'){
    const mark=blocking.marks.find(m=>m.id===world.pick(e.clientX,e.clientY,'marks'));
    if(mark){chooseMark(mark);return;}
    if(!freeStage)return;
  }
  if(mode==='walk'||mode==='approach'){
    const id=world.pick(e.clientX,e.clientY,'station');
    if(id){
      if(!touch){const s=gameStations.find(v=>v.id===id);if(s){audible();inspectStation(s);return;}}
      else{approachStation(id);return;}
    }
  }
  if(mode==='stage'&&world.pick(e.clientX,e.clientY,'kid')){if(touch)walkToKid();return;}
  if(['walk','stage'].includes(mode)){
    if(!touch){
      // Desktop: keyboard-only movement; clicking the scene enters smooth FPS mouse-look.
      audible();
      if(canvas.requestPointerLock&&!locked())try{canvas.requestPointerLock();}catch{}
      return;
    }
    const p=world.onFloor(e.clientX,e.clientY);if(!p)return;
    audible();player.go(p.x,p.z,null,{routeAround:true});
  }
}
document.addEventListener('pointerlockchange',()=>{
  const isLocked=locked()&&['walk','stage'].includes(mode);
  ui.reticle(isLocked);
  if(['walk','stage'].includes(mode)&&!touch)ui.help(isLocked?'walkLockedHelp':'walkHelp');
});
document.addEventListener('mousemove',e=>{
  if(locked()&&['walk','stage'].includes(mode))player.drag(e.movementX,e.movementY,false);
});
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||standDrag)return;
  if(mode==='standby'&&world.pickStand(e.clientX,e.clientY)){
    const floor=world.onFloor(e.clientX,e.clientY);
    if(floor){
      audible();player.stop();standHover=true;
      standDrag={id:e.pointerId,offset:pedestal.position.clone().sub(floor),x:e.clientX,y:e.clientY,moved:false};
      canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';return;
    }
  }
  if(locked()){ 
    const s=nearbyStation();
    if(s){releasePointer();audible();inspectStation(s);}
    return;
  }
  gesture={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,drag:false};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(standDrag?.id===e.pointerId){
    if(standDrag.moved||Math.hypot(e.clientX-standDrag.x,e.clientY-standDrag.y)>3){standDrag.moved=true;updateDrag(e);}
    return;
  }
  if(mode==='standby'&&!gesture&&e.pointerType==='mouse'){
    standHover=world.pickStand(e.clientX,e.clientY);canvas.style.cursor=standHover?'grab':'';
  }
  if(locked()||!gesture||gesture.id!==e.pointerId)return;
  const moved=Math.hypot(gesture.startX-e.clientX,gesture.startY-e.clientY);
  if(['walk','stage','approach'].includes(mode)||mode==='standby'&&freeStage){
    if(gesture.drag||moved>9){
      gesture.drag=true;player.drag(e.clientX-gesture.x,e.clientY-gesture.y,e.pointerType==='touch');
      if(mode==='approach'){currentStation=null;player.stop();transition('walk');}
    }
  }
  gesture.x=e.clientX;gesture.y=e.clientY;
});
canvas.addEventListener('pointerup',e=>{
  if(standDrag?.id===e.pointerId){
    if(standDrag.moved)updateDrag(e,true);
    standDrag=null;standHover=world.pickStand(e.clientX,e.clientY);canvas.style.cursor=standHover?'grab':'';return;
  }
  const down=gesture;gesture=null;if(down&&down.id===e.pointerId&&!down.drag&&Math.hypot(down.startX-e.clientX,down.startY-e.clientY)<10)pointerClick(e);
});
function cancelGesture(){
  gesture=null;
  if(standDrag){standDrag=null;standHover=false;canvas.style.cursor='';standSpot.copy(pedestal.position);}
}
canvas.addEventListener('pointercancel',cancelGesture);
canvas.addEventListener('lostpointercapture',cancelGesture);
canvas.addEventListener('pointerleave',()=>{if(!standDrag){standHover=false;canvas.style.cursor='';}});
const moveKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']);
window.addEventListener('keydown',e=>{
  if(e.target?.matches('input,textarea,select,#mirror-surface,#photo-surface'))return;
  if(e.code==='Escape'){if(locked()){releasePointer();return;}if(mode==='inspect'||mode==='memoryPage')leaveInspection();else if(mode==='standby')standby();return;}
  if(e.code==='KeyE'&&mode==='walk'&&!e.repeat){const s=nearbyStation();if(s){releasePointer();audible();inspectStation(s);return;}}
  if(e.code==='Space'&&mode==='stage'){e.preventDefault();if(!e.repeat)setKneel(true);return;}
  if(moveKeys.has(e.code)&&['walk','approach','stage','standby'].includes(mode)){
    e.preventDefault();if(mode==='standby'&&!freeStage){freeStage=true;player.set(2.48,1.07,[-.22,.84,-2.64]);refreshRail();}
    if(mode==='approach'){currentStation=null;transition('walk');}
    if(!e.repeat)audible();player.keys.add(e.code);
  }
});
window.addEventListener('keyup',e=>{player.keys.delete(e.code);if(e.code==='Space')setKneel(false);});
window.addEventListener('blur',()=>{player.keys.clear();cancelGesture();setKneel(false);});
window.addEventListener('resize',()=>{world.resize();if(mode==='desk'||mode==='epilogue')deskShot();else if(mode==='standby'&&!freeStage)standbyShot(0);});
let last=performance.now();document.addEventListener('visibilitychange',()=>{last=performance.now();audio.visibility(document.hidden);});

function tick(now){
  const dt=THREE.MathUtils.clamp((now-last)/1000,0,.19);last=now;
  if(document.hidden){requestAnimationFrame(tick);return;}
  t+=dt;age+=dt;outcomeAge+=dt;
  shot.update(dt);
  if(mode==='walk'||mode==='approach'||mode==='standby'&&freeStage){
    player.update(dt);if(mode==='walk'||mode==='approach'||mode==='standby'&&freeStage){player.view(camera);if(camera.fov!==55){camera.fov=55;camera.updateProjectionMatrix();}}
    if(mode==='walk'&&age>10&&introCount===1){introCount++;ui.say('hallHint','note');}
  }
  if(mode==='inspect')game?.tick(dt);
  if(mode==='memory'){
    // Stationary grounded stance (zero foot drift into furniture) + live 2-bone arm IK touching each prop
    rig.pose(blocking.cue1.play[0]+.06*(.5+.5*Math.sin(age*1.4)));
    interactor.apply(currentStation.id,age,world);
    if(age>=2.75&&!photos[currentStation.photo]&&pendingPhoto===null){pendingPhoto=currentStation.photo;lastCapturePhase=`restored-${currentStation.id}`;}
    if(age>=5.85)showMemoryPage(currentStation,true);
  }
  if(mode==='memoryPage'){
    rig.pose(blocking.cue1.play[0]+.04*(.5+.5*Math.sin(t*1.2)));
    // Keep the age past the end of the reach so the arm stays withdrawn and the
    // radio needle stays on 94.6 while the recovered memory page is open.
    interactor.apply(currentStation.id,6.2,world);
  }
  if(mode==='standby')rig.pose(blocking.cue1.play[0]+.12*(.5+.5*Math.sin(t*1.2)));
  if(mode==='cue1')firstCueTick(dt);
  if(mode==='opening'&&world.passable&&!shot.busy)takeStage();
  if(mode==='crossing'){
    const p=THREE.MathUtils.smoothstep(age,0,reduced?1.4:2.8);
    const base=blocking.hall.base.clone().lerp(blocking.stage.base,p);const yaw=THREE.MathUtils.lerp(blocking.hall.yaw,blocking.stage.yaw,p);
    movePerformer(rig,{base,yaw},avatarT);
    if(age>=(reduced?1.45:2.85))finishCrossing();
  }
  if(mode==='stage'){
    stageTick(dt);
    const nowAcross=player.position.z<=stageLine;
    if(mode==='stage'&&nowAcross!==acrossStageLine){acrossStageLine=nowAcross;if(nowAcross&&!nearKid())ui.say('someone');refreshRail();syncObjective();}
  }
  if(mode==='final'){
    avatarT=Math.min(blocking.cue2.play[1],avatarT+dt*.36);rig.pose(avatarT);
    if(age>=.47&&!photos[3]&&pendingPhoto===null)pendingPhoto=3;
    if(age>=1.48&&age-dt<1.48){
      const pos=[player.position.x+.23,player.eye+.045,player.position.z+.57];
      shot.move(pos,[.34,2.35,-20.8],camera.aspect<.75?61:53,2.69);
    }
    if(age>=1.16&&age-dt<1.16)ui.say('final1','keyline');
    if(age>=3.53&&age-dt<3.53)ui.say('final2','keyline');
    if(age>=(reduced?4.1:6.0)&&!finalAvailable){finalAvailable=true;refreshRail();}
  }
  if(mode==='returning'&&act===3&&age>.58){
    diaryMode='last';world.desk.setDiary(diaryMode,ui.locale);deskShot(0,null,true);world.desk.finish(true);ui.cover(false);showDesk('epilogue');
  }
  if(mode==='epilogue'&&age>=1.25&&age-dt<1.25){audio.event('clock');audio.event('needle');}
  const stationView=mode==='memory'||mode==='memoryPage';
  const visible=stationView||['gather','standby','cue1','opening','crossing','stage','final'].includes(mode);
  const finale=mode==='final'?THREE.MathUtils.smoothstep(age,.65,4.50):0;
  const fadeMiss=outcome==='miss'?Math.max(0,1-outcomeAge/.83):0,fadeHit=outcome==='hit'?Math.max(0,1-outcomeAge/1.1):0;
  const awak=mode==='gather'?THREE.MathUtils.smoothstep(age,.08,2):1;
  rig.look(awak,fadeMiss,fadeHit);
  sparks.update(t,{visible,check:check&&!stationView&&mode!=='crossing'&&mode!=='final',showcase:stationView,awake:awak,miss:fadeMiss,hit:fadeHit,dissolve:finale,
    backlight:act===3&&mode!=='crossing'?1:0,
    stream:mode==='crossing'?Math.sin(Math.min(1,age/(reduced?1.45:2.85))*Math.PI):mode==='gather'?1-awak:0,reduced});
  if(mode==='standby'&&standDrag){
    pedestal.position.lerp(standSpot,1-Math.exp(-dt*24));keepStandOnFloor(pedestal.position,blocking.hall.base,pedestal.position);
  }
  lampTick(dt);
  rig.wrist.getWorldPosition(hand);
  const trackCue=act===3?2:1;
  const liveStand=standSocket(pedestal.position,blocking.cue1,standDragPoint);
  const reachAlpha=outcome==='miss'?THREE.MathUtils.smoothstep(outcomeAge,0,.30)*(1-THREE.MathUtils.smoothstep(outcomeAge,1.7,2.9)):0;
  viz.update(camera,{cue:trackCue,socket:act===3?mode==='stage'?socket:null:liveStand,wrist:hand,
    time:mode==='cue1'?playback?.t??null:mode==='stage'?(stageOffered?stagePoseT:playback?.t??null):null,visible:mode==='standby'||mode==='cue1',check:check&&(act===2||mode==='stage'),
    guide:mode==='standby'&&guide,outcome:outcomeAge<2.0?outcome:'',reach:outcome==='miss'&&act===2?missReach:null,reachAlpha});
  const measuring=act===2||mode==='stage';
  ui.showEvidence(measuring);
  if(check&&measuring)ui.evidence(trackCue,mode==='stage'?socket.y:liveStand.y,playback?.closest);
  ui.updatePins(gameStations,world,player,mode==='walk'||mode==='approach',memory);
  const nearSt=mode==='walk'?nearbyStation():null;
  ui.setPrompt(nearSt?nearSt.id:null,touch);
  world.update(t,dt,{act,selected,memory,inspect:inspecting,desk:['desk','diary','deskObject','epilogue'].includes(mode),opening:mode==='crossing',memorySpot:stationView?memorySpotCfg:null,
    dragging:Boolean(standDrag?.moved),standHover,dragEnabled:mode==='standby'});
  audio.tick();world.render(dt);
  if(pendingPhoto!==null){
    const picture=world.capture(),i=pendingPhoto;pendingPhoto=null;photos[i]=picture;
    ui.picture(i,picture);world.desk.showPhoto(i,picture,t);
  }
  requestAnimationFrame(tick);
}
reset();ui.ready();performance.mark('ghost-light:desk-ready');requestAnimationFrame(tick);

if(query.has('qa'))Object.defineProperty(window,'ghostLightQA',{value:()=>({
  act,phase:mode,timeInPhase:age,source:rig.source,clip:rig.clip.name,clips:rig.clips,wrist:rig.wrist.name,fallbackReason:rig.fallbackReason??'',locale:ui.locale,
  models:Object.keys(props).filter(k=>props[k]),memory:[...memory],fractions:[coverage(gameState.mirror),gameState.radio.hold,coverage(gameState.photo)],
  station:inspecting,tool:game?.snapshot()??null,frequency:gameState.radio.value,photos:photos.map(p=>p&&[p.width,p.height]),lastCapturePhase,
  desk:{clock:world.desk.clock,spread:world.desk.spread},
  deskBoxes:world.desk.proxies.map(p=>{const b=new THREE.Box3().setFromObject(p),c=b.getCenter(new THREE.Vector3());return {id:p.userData.id,size:b.getSize(new THREE.Vector3()).toArray(),projection:world.project(c)};}),
  lanternProjection:world.project(lantern.group.getWorldPosition(new THREE.Vector3()).setY(lantern.group.position.y+lantern.height*.5)),
  lanternTop:lantern.group.position.y+lantern.height,
  feet:player.position.toArray(),eye:player.eye,yaw:player.yaw,moving:player.moving,kneeling:kneelHeld,nearKid:nearKid(),kid:blocking.child.floor.toArray(),
  hand:hand.toArray(),grip:rig.grip.getWorldPosition(new THREE.Vector3()).toArray(),lamp:lampMode,lanternBase:lantern.group.position.toArray(),trayHeight,
  particleCount:sparks.count,particleSource:sparks.sourceMeshes,figureMode:sparks.mode,rigPosition:rig.root.position.toArray(),
  playerSocket:socket.toArray(),door:world.doorFactor,passable:world.passable,mark:selected?.id??null,
  standPosition:pedestal.position.toArray(),standDragging:Boolean(standDrag?.moved),standDistance:Math.sqrt(pathDistanceSq(blocking.cue1,standSocket(pedestal.position,blocking.cue1))),
  standProjection:world.project(pedestal.position.clone().setY(.065)),standFloorProjection:world.project(pedestal.position),
  initialStand:{position:blocking.initial.floor.toArray(),distance:Math.sqrt(pathDistanceSq(blocking.cue1,blocking.initial.socket))},
  standbySettled:mode==='standby'&&!shot.busy&&!freeStage,
  marks:blocking.marks.map(m=>({id:m.id,kind:m.kind,position:m.floor.toArray(),distance:Math.sqrt(pathDistanceSq(blocking.cue1,m.socket)),projection:world.project(m.floor)})),
  anchors:[blocking.cue1,blocking.cue2].map(c=>({time:c.anchor.t,position:c.anchor.wrist.toArray()})),attempts:stats.map(o=>({...o})),
  camera:{position:camera.position.toArray(),fov:camera.fov},stageCheck:check,renderer:{...world.renderer.info.memory},firstInteractiveMs:performance.getEntriesByName('ghost-light:desk-ready')[0]?.startTime
})});
