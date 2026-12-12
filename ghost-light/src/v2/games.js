import { photoPuzzleTool } from './paper-tool.js';
import { mirrorStart,mirrorTool } from './mirror-tool.js';
import { phrase } from './words.js';

export const RADIO_TARGET=94.6, LOCK_TIME=1.2;
const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const elem=(tag,className)=>Object.assign(document.createElement(tag),{className});
export const stationProgress=()=>({mirror:mirrorStart(),radio:{value:90.1,hold:0},photo:{placed:Array(6).fill(false)}});
export function coverage(state){
  if(Array.isArray(state.placed))return state.placed.filter(Boolean).length/state.placed.length;
  return (Number(state.leftLocked)+Number(state.rightLocked)+clip(state.dimmer/82))/3;
}

// Vintage 94.6 FM set: a warm amber glass dial whose needle carries real damping
// inertia, a soft glow that follows the signal, and a gentle broadcast fade on lock.
function radioTool(state,onWin,onTune,locale){
  const root=elem('div','tool-frame radio-tool'),dial=elem('div','radio-dial'),value=elem('output','dial-value');
  const track=elem('div','dial-track'),glass=elem('i','dial-glass'),needle=elem('i','dial-needle');
  const scale=elem('div','dial-scale');scale.append('88','92','96','100','104','108');
  const input=elem('input','frequency');input.id='radio-tuner';input.type='range';input.min=88;input.max=108;input.step=.1;input.value=state.value;
  const strength=elem('meter','dial-strength');strength.max=1;
  const status=elem('p','dial-status');
  const lock=elem('progress','progress');lock.max=LOCK_TIME;
  track.append(glass,needle,input);dial.append(value,track,scale,strength,status);root.append(dial,lock);
  let finished=false,lang=locale,shown=state.value,lag=state.value,glow=0,phase='search';
  function updateText(){
    input.setAttribute('aria-label',lang==='zh'?'收音机频率（兆赫）':'Radio frequency in MHz');
    strength.setAttribute('aria-label',lang==='zh'?'信号强度':'Signal strength');
    lock.setAttribute('aria-label',lang==='zh'?'锁台进度':'Tuning lock progress');
    value.textContent=`${state.value.toFixed(1)} MHz`;
    const text=phrase(phase==='locked'?'radioLocked':phase==='hold'?'radioHold':'radioSearching',lang);
    status.textContent=text;
    root.dataset.tuning=phase;
  }
  input.addEventListener('input',()=>{state.value=Number(input.value);updateText();onTune(state.value);});
  function tick(dt){
    if(finished)return;
    const delta=Math.abs(state.value-RADIO_TARGET);
    strength.value=clip(1-delta/.8);state.hold=delta<.15?Math.min(LOCK_TIME,state.hold+dt):0;
    lock.value=state.hold;onTune(state.value);
    // Two cascaded low-pass stages: the needle eases in, carries a little weight, and settles.
    lag+=(state.value-lag)*(1-Math.exp(-dt*9));
    shown+=(lag-shown)*(1-Math.exp(-dt*5.5));
    glow+=(strength.value-glow)*(1-Math.exp(-dt*4.2));
    root.style.setProperty('--needle',`${clip((shown-88)/20)*100}%`);
    root.style.setProperty('--signal',glow.toFixed(3));
    const next=state.hold>=LOCK_TIME?'locked':delta<.15?'hold':'search';
    if(next!==phase){phase=next;updateText();}
    if(state.hold>=LOCK_TIME){finished=true;input.disabled=true;updateText();onWin();}
  }
  updateText();return {root,tick,setLocale(value){lang=value;updateText();},snapshot:()=>({frequency:state.value,lockSeconds:state.hold,strength:strength.value}),dispose(){}};
}

export function createMemoryTool(kind,data,{onWin,onTune,onSnap,locale,photoURL}){
  if(kind==='radio')return radioTool(data.radio,onWin,onTune,locale);
  if(kind==='photo')return photoPuzzleTool(data.photo,onWin,onSnap,locale,photoURL);
  return mirrorTool(data.mirror,onWin,onSnap,locale,photoURL);
}
