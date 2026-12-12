import { photoPuzzleTool } from './paper-tool.js';
import { mirrorStart,mirrorTool } from './mirror-tool.js';

export const RADIO_TARGET=94.6, LOCK_TIME=1.2;
const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const elem=(tag,className)=>Object.assign(document.createElement(tag),{className});
export const stationProgress=()=>({mirror:mirrorStart(),radio:{value:90.1,hold:0},photo:{placed:Array(6).fill(false)}});
export function coverage(state){
  if(Array.isArray(state.placed))return state.placed.filter(Boolean).length/state.placed.length;
  return (Number(state.leftLocked)+Number(state.rightLocked)+clip(state.dimmer/82))/3;
}

function radioTool(state,onWin,onTune,locale){
  const root=elem('div','tool-frame'),dial=elem('div','radio-dial'),value=elem('output','dial-value');
  const scale=elem('div','dial-scale');scale.append('88','92','96','100','104','108');
  const input=elem('input','frequency');input.id='radio-tuner';input.type='range';input.min=88;input.max=108;input.step=.1;input.value=state.value;
  const strength=elem('meter','dial-strength');strength.max=1;
  const lock=elem('progress','progress');lock.max=LOCK_TIME;
  dial.append(value,input,scale,strength);root.append(dial,lock);
  let finished=false,lang=locale;
  function updateText(){
    input.setAttribute('aria-label',lang==='zh'?'收音机频率（MHz）':'Radio frequency in MHz');
    strength.setAttribute('aria-label',lang==='zh'?'信号强度':'Signal strength');
    lock.setAttribute('aria-label',lang==='zh'?'锁台进度':'Tuning lock progress');
    value.textContent=`${state.value.toFixed(1)} MHz`;
  }
  input.addEventListener('input',()=>{state.value=Number(input.value);updateText();onTune(state.value);});
  function tick(dt){
    if(finished)return;
    const delta=Math.abs(state.value-RADIO_TARGET);
    strength.value=clip(1-delta/.8);state.hold=delta<.15?Math.min(LOCK_TIME,state.hold+dt):0;
    lock.value=state.hold;onTune(state.value);
    if(state.hold>=LOCK_TIME){finished=true;input.disabled=true;onWin();}
  }
  updateText();return {root,tick,setLocale(value){lang=value;updateText();},snapshot:()=>({frequency:state.value,lockSeconds:state.hold,strength:strength.value}),dispose(){}};
}

export function createMemoryTool(kind,data,{onWin,onTune,onSnap,locale,photoURL}){
  if(kind==='radio')return radioTool(data.radio,onWin,onTune,locale);
  if(kind==='photo')return photoPuzzleTool(data.photo,onWin,onSnap,locale,photoURL);
  return mirrorTool(data.mirror,onWin,onSnap,locale,photoURL);
}
