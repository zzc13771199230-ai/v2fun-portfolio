const $=id=>document.getElementById(id);

export function interfaceFor(rig,actions,propCredit='') {
  const app=$('experience'),caption=$('caption'),controls=$('controls'),marks=$('marks'),go=$('go');
  const cue=$('cue-label'),sound=$('sound'),check=$('stage-check'),note=$('check-note'),ending=$('ending');
  const fixture=rig.source==='procedural_test_rig',captured=rig.source==='v2fun_video_mocap';
  const library=rig.source==='v2fun_motion_library';
  const source=fixture?'Preview · authored skeleton':captured?'V2Fun · recorded motion':library?'V2Fun · motion library':'V2Fun · workbench animation';
  $('asset-label').textContent=[source,propCredit].filter(Boolean).join(' / ');
  const movementCredit=fixture?'Preview uses an authored test rig':captured
    ? `${rig.performer?`Performed by ${rig.performer} · `:''}V2Fun video motion capture and rigging`
    : library?'Two V2Fun Motion Library BVH captures retargeted onto a V2Fun auto-rigged character'
    : 'V2Fun workbench animation and rigging';
  $('credits').textContent=[movementCredit,propCredit,'Built with Three.js'].filter(Boolean).join(' · ');
  note.textContent=`${fixture?'Preview':captured?'Recorded':library?'Library':'Animated'} wrist path vs. mark · hit radius 15 cm`;
  app.dataset.assetSource=rig.source;
  let checked=false;
  go.addEventListener('click',actions.go);
  $('again').addEventListener('click',actions.reset);
  sound.addEventListener('click',()=>setSound(actions.sound()));
  check.addEventListener('click',()=>{
    checked=!checked;check.setAttribute('aria-pressed',String(checked));note.hidden=!checked;actions.check(checked);
  });
  function setSound(on){sound.setAttribute('aria-pressed',String(on));sound.textContent=on?'Sound on':'Sound off';}
  function speak(text='',kind=''){
    if(caption.textContent===text&&caption.dataset.kind===kind)return;
    caption.textContent=text;caption.dataset.kind=kind;
    caption.className=`caption${text?' said':''}${kind?' '+kind:''}`;
  }
  function selected(mark){
    for(const b of marks.children)b.setAttribute('aria-pressed',String(b.dataset.id===mark.id));
    app.dataset.mark=mark.id;
  }
  function standby(n,available,current){
    cue.textContent=`Cue ${n} — Standby`;
    marks.setAttribute('aria-label',n===1?'Stand placement marks':'Your light placement marks');
    marks.replaceChildren(...available.map(mark=>{
      const b=document.createElement('button');b.type='button';b.className='mark';b.dataset.id=mark.id;
      if(mark.child)b.dataset.child='true';
      b.textContent=mark.child?'Kid mark':mark.id;
      b.setAttribute('aria-label',mark.child?'Move your light to the old kid mark':`${n===1?'Place the stand':'Move your light'} at mark ${mark.id}`);
      b.addEventListener('click',()=>actions.choose(mark));return b;
    }));
    selected(current);controls.hidden=false;go.disabled=false;
  }
  function phase(name,n){
    app.dataset.phase=name;app.dataset.cue=String(n);
    controls.hidden=name!=='placement';go.disabled=controls.hidden;
    ending.hidden=name!=='ended';
  }
  return {phase,speak,standby,selected,setSound,get checked(){return checked;},
    outcome(value){app.dataset.lastOutcome=value;},
    ready(){check.hidden=false;sound.hidden=false;$('loading').hidden=true;}};
}
