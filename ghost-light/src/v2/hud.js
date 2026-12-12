import { phrase, sourceKey } from './words.js';

const $=q=>document.getElementById(q);
const NEAR_PIN=1.8;
export function theatreHUD({locale='en',source,propCredit,callbacks}){
  const app=$('experience'),controls=$('controls'),caption=$('caption'),album=$('album'),credits=$('credits');
  const pins=$('pins'),note=$('stage-check-note'),panel=$('panel'),kneel=$('kneel'),close=$('panel-close'),help=$('help');
  const objective=$('objective'),reticle=$('reticle'),prompt=$('interact-prompt');
  let rail=[],railName='',currentPanel=null,currentCaption=['',''],lang=locale==='zh'?'zh':'en',check=false,soundOn=false,helpKey='',objKey='',promptInfo=null,promptTouch=false;
  const t=(id)=>phrase(id,lang);
  const photos=Array.from({length:4},(_,i)=>{
    const slot=document.createElement('figure');slot.className='unseen';slot.style.setProperty('--tilt',`${[-7,4,-3,7][i]}deg`);
    slot.dataset.photo=String(i+1);slot.append(document.createElement('i'));album.append(slot);return slot;
  });
  const stationButtons=new Map(['mirror','radio','photo'].map(id=>{
    const b=document.createElement('button');b.type='button';b.className='pin';b.dataset.station=id;b.hidden=true;
    b.addEventListener('click',()=>callbacks.station(id));pins.append(b);return [id,b];
  }));
  function button(item){
    const el=document.createElement('button');el.type='button';el.dataset.action=item.id;
    el.textContent=item.raw??t(item.key??item.id);el.disabled=Boolean(item.disabled);
    if(item.className)el.className=item.className;
    if(item.kind)el.dataset.markKind=item.kind;
    if(item.pressed!==undefined)el.setAttribute('aria-pressed',String(item.pressed));
    if(item.aria)el.setAttribute('aria-label',item.aria);
    el.addEventListener('click',item.onClick);return el;
  }
  function renderRail(){
    controls.dataset.kind=railName;
    controls.replaceChildren(...rail.map(item=>{
      if(!item.divider)return button(item);
      const label=document.createElement('span');label.className='divider';label.textContent=t(item.key);return label;
    }));
  }
  function phase(act,name){app.dataset.act=act;app.dataset.phase=name;}
  function say(key,style=''){
    const value=key?t(key):'';
    currentCaption=[key,style];
    if(caption.textContent!==value||caption.className!==`caption ${style}`){caption.className=`caption ${style}`;caption.textContent=value;}
  }
  function labelPanel(){
    if(!currentPanel)return;
    const {title,body,detail,tag,actions,klass}=currentPanel;
    $('panel-title').textContent=t(title);$('panel-body').textContent=body?t(body):'';
    $('panel-body').className=klass??'';$('panel-detail').textContent=detail?t(detail):'';
    $('panel-detail').classList.toggle('broadcast',detail==='radioBroadcast');
    $('panel-kicker').textContent=tag?t(tag):t('kicker');$('panel-actions').replaceChildren(...(actions??[]).map(button));
    if(currentPanel.renderTool)$('panel-tool').replaceChildren(currentPanel.renderTool(t));
  }
  function show(data){
    currentPanel=data;panel.dataset.station=data.station??'';panel.hidden=false;app.dataset.panel='open';
    $('panel-tool').replaceChildren(...(data.tool?[data.tool]:[]));labelPanel();close.focus({preventScroll:true});
  }
  function dismiss(){currentPanel=null;panel.hidden=true;panel.dataset.station='';app.dataset.panel='';$('panel-tool').replaceChildren();}
  // On narrow screens the sound toggle becomes a single note glyph with a full label
  // for assistive tech, so it keeps a real 44px target instead of a 0px text box.
  const compact=matchMedia('(max-width: 620px)').matches;
  function setSound(on){
    soundOn=on;const label=t(on?'soundOn':'soundOff');
    $('sound').textContent=compact?'♪':label;$('sound').setAttribute('aria-label',label);$('sound').setAttribute('aria-pressed',String(on));
  }
  function setObjective(key){objKey=key;objective.hidden=!key;objective.textContent=key?t(key):'';}
  function setPrompt(info,touch=false){
    promptInfo=info;promptTouch=touch;
    prompt.hidden=!info;
    prompt.classList.toggle('touch',touch);
    if(info)prompt.textContent=`${t(touch?'tapInspect':'pressE')}${t(info)}`;
  }
  function language(next){
    lang=next==='zh'?'zh':'en';document.documentElement.lang=lang;
    try{localStorage.setItem('ghost-light-language',lang);}catch{}
    document.querySelectorAll('[data-i]').forEach(el=>{el.textContent=t(el.dataset.i);});
    for(const id of ['language','panel-language']){
      $(id).textContent=lang==='zh'?'中文 | EN':'EN | 中文';
      $(id).setAttribute('aria-label',lang==='zh'?'切换语言':'Change language');
    }
    $('stage-check').title=t('checkHint');$('guide').title=t('guideHint');
    setSound(soundOn);caption.textContent=currentCaption[0]?t(currentCaption[0]):'';
    $('credit-motion').textContent=t(sourceKey(source));$('credit-models').textContent=propCredit?t('propSource'):'';
    help.textContent=helpKey?t(helpKey):'';
    objective.textContent=objKey?t(objKey):'';
    if(promptInfo)prompt.textContent=`${t(promptTouch?'tapInspect':'pressE')}${t(promptInfo)}`;
    renderRail();labelPanel();callbacks.language(lang);
  }
  const switchLanguage=()=>language(lang==='zh'?'en':'zh');
  $('language').addEventListener('click',switchLanguage);
  $('panel-language').addEventListener('click',switchLanguage);
  $('sound').addEventListener('click',()=>setSound(callbacks.sound()));
  $('guide').addEventListener('click',()=>callbacks.guide?.());
  $('stage-check').addEventListener('click',()=>{
    check=!check;$('stage-check').setAttribute('aria-pressed',String(check));note.hidden=!check;callbacks.check(check);
  });
  close.addEventListener('click',()=>currentPanel?.onClose?.());
  kneel.addEventListener('pointerdown',e=>{e.preventDefault();kneel.setPointerCapture(e.pointerId);callbacks.kneel(true);});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])kneel.addEventListener(type,()=>callbacks.kneel(false));
  kneel.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopPropagation();callbacks.kneel(true);}});
  kneel.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();e.stopPropagation();callbacks.kneel(false);}});
  // World-space beacons: a soft amber diamond from 4.8 m, solid with a clear label up close.
  function updatePins(stations,world,player,enabled,seen){
    stations.forEach((s,i)=>{
      const button=stationButtons.get(s.id),x=player.position.x-s.pos[0],z=player.position.z-s.pos[2],dist=Math.hypot(x,z);
      const point=enabled&&dist<4.8?world.project(s.marker):null;
      button.hidden=!point?.visible;
      if(!button.hidden){button.style.left=`${point.x}px`;button.style.top=`${point.y-6}px`;
        const near=dist<NEAR_PIN;
        button.classList.toggle('near',near);button.classList.toggle('far',!near);
        const label=`${seen[i]?'✓':near?'◆':'◇'}`;
        button.textContent=near?`${label} ${t(s.id)}`:label;
        button.setAttribute('aria-label',`${t(s.id)}${seen[i]?` · ${t('ready')}`:''}`);}
    });
  }
  function picture(index,canvas){
    const slot=photos[index];slot.classList.toggle('unseen',!canvas);
    slot.dataset.developed=String(Boolean(canvas));
    if(canvas){const img=document.createElement('img');img.alt=`${t('developed')} ${index+1}`;img.src=canvas.toDataURL('image/jpeg',.83);slot.replaceChildren(img);}
    else slot.replaceChildren(document.createElement('i'));
  }
  language(lang);
  app.dataset.assetSource=source;
  return {phase,say,show,dismiss,updatePins,picture,button,setSound,setObjective,setPrompt,t,get locale(){return lang;},get checked(){return check;},
    setRail(name,items){railName=name;rail=items;renderRail();},
    setSelected(id){for(const b of controls.querySelectorAll('button[data-mark-kind]'))b.setAttribute('aria-pressed',String(b.dataset.action===id));},
    help(key){helpKey=key;help.hidden=!key;help.textContent=key?t(key):'';},
    reticle(show){reticle.hidden=!show;},
    showAlbum(show){album.hidden=!show;},showCredits(show){credits.hidden=!show;},
    kneel(show,held){kneel.hidden=!show;app.dataset.kneel=show?'visible':'';kneel.setAttribute('aria-pressed',String(held));},
    showEvidence(show){note.hidden=!check||!show;},
    evidence(cue,height,closest){const line=`${t('check')} · ${t('evidence')}  ·  C${cue}${height===undefined?'':`  /  ${height.toFixed(2)} m`}${!Number.isFinite(closest)?'':`  /  Δ ${Math.round(closest*100)} cm`}`;if(note.textContent!==line)note.textContent=line;},
    cover(on){$('fade').classList.toggle('active',on);},ready(){$('loading').hidden=true;}
  };
}
