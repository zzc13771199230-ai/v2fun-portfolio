import { photograph, seeded } from '../art.js';
import { phrase } from './words.js';

export const RADIO_TARGET=94.6, LOCK_TIME=1.2;
const GRID_X=30,GRID_Y=24;
const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const stationProgress=()=>({mirror:new Float32Array(GRID_X*GRID_Y),radio:{value:90.1,hold:0},photo:new Float32Array(GRID_X*GRID_Y)});
export function coverage(cells,level=1){let n=0;for(const v of cells)if(v>=level-1e-4)n++;return n/cells.length;}
function brush(cells,u,v,r,aspect,strength){
  const x0=Math.max(0,Math.floor((u-r)*GRID_X)),x1=Math.min(GRID_X-1,Math.ceil((u+r)*GRID_X));
  const y0=Math.max(0,Math.floor((v-r/aspect)*GRID_Y)),y1=Math.min(GRID_Y-1,Math.ceil((v+r/aspect)*GRID_Y));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const dx=((x+.5)/GRID_X-u),dy=((y+.5)/GRID_Y-v)*aspect,d=Math.hypot(dx,dy);
    if(d>=r)continue;
    const i=y*GRID_X+x;
    cells[i]=strength===Infinity?1:clip(cells[i]+strength*clip((1-d/r)*2.4));
  }
}
const elem=(tag,className)=>Object.assign(document.createElement(tag),{className});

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

function imageTool(kind,state,onWin,onBrush,locale,photoURL){
  const mirror=kind==='mirror',root=elem('div','tool-frame'),canvas=elem('canvas','work-surface'+(mirror?'':' exposure'));
  canvas.id=mirror?'mirror-surface':'photo-surface';canvas.width=mirror?485:340;canvas.height=mirror?315:371;canvas.tabIndex=0;
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,aspect=h/w,threshold=mirror?.65:.70;
  const meter=elem('progress','progress');meter.max=threshold;root.append(canvas,meter);
  const base=elem('canvas','');base.width=w;base.height=h;
  const paper=base.getContext('2d');
  if(mirror){
    const g=paper.createLinearGradient(0,0,w,h);
    g.addColorStop(0,'#15222f');g.addColorStop(.46,'#6a6056');g.addColorStop(.68,'#324453');g.addColorStop(1,'#161825');
    paper.fillStyle=g;paper.fillRect(0,0,w,h);
    paper.lineWidth=5;paper.strokeStyle='#cfad7651';paper.strokeRect(6,6,w-12,h-12);
    const tint=paper.createRadialGradient(w*.55,h*.44,10,w*.55,h*.44,w*.46);
    tint.addColorStop(0,'#E2B99040');tint.addColorStop(.57,'#C58D5A20');tint.addColorStop(1,'#080B1A9F');
    paper.fillStyle=tint;paper.fillRect(0,0,w,h);
  }else{
    const fallback=photograph();paper.drawImage(fallback.image,0,0,w,h);fallback.dispose();
    const image=new Image();image.onload=()=>{
      const sw=Math.min(image.width,image.height*w/h),sh=sw*h/w;
      paper.drawImage(image,(image.width-sw)*.5,(image.height-sh)*.5,sw,sh,0,0,w,h);dirty=true;
    };image.src=photoURL;
  }
  const dust=elem('canvas','');dust.width=w;dust.height=h;
  if(mirror){
    const d=dust.getContext('2d'),rand=seeded(17);
    d.fillStyle='#8F8573';d.fillRect(0,0,w,h);
    for(let i=0;i<4800;i++){
      d.fillStyle=rand()>.45?'#77695829':'#C8B69430';d.fillRect(rand()*w,rand()*h,.35+rand()*2.3,.45+rand()*2.6);
    }
    for(let i=0;i<17;i++){
      d.strokeStyle='#D9C2A626';d.lineWidth=rand()+.8;const y=rand()*h;
      d.beginPath();d.moveTo(rand()*w*.25,y);d.lineTo(w*.53+rand()*w*.43,y+(rand()-.5)*17);d.stroke();
    }
  }
  let position=null,prev=null,held=false,keyboard=false,dirty=true,finished=false,lastNoise=0,elapsed=0,lang=locale;
  const keys=new Set();
  function accessibility(){
    canvas.setAttribute('aria-label',phrase(mirror?'mirrorHint':'photoHint',lang));
    meter.setAttribute('aria-label',lang==='zh'?'显影进度':'Restoration progress');
  }
  const pos=e=>{const r=canvas.getBoundingClientRect();return [clip((e.clientX-r.left)/r.width),clip((e.clientY-r.top)/r.height)];};
  function scrub(from,to){
    const n=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/.029));
    for(let i=0;i<=n;i++)brush(state,from[0]+(to[0]-from[0])*i/n,from[1]+(to[1]-from[1])*i/n,.106,aspect,Infinity);
    if(elapsed-lastNoise>.058){lastNoise=elapsed;onBrush();}
    dirty=true;
  }
  canvas.addEventListener('pointerdown',e=>{
    held=true;keyboard=false;position=pos(e);prev=position;canvas.setPointerCapture(e.pointerId);if(mirror)scrub(prev,position);
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'&&!held)return;
    keyboard=false;position=pos(e);if(mirror&&held)scrub(prev??position,position);prev=position;dirty=true;
  });
  const release=()=>{held=false;prev=null;position=null;dirty=true;};
  canvas.addEventListener('pointercancel',release);canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointerleave',()=>{if(!held)release();});
  canvas.addEventListener('keydown',e=>{
    if(!['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
    e.preventDefault();e.stopPropagation();keys.add(e.code);keyboard=true;position??=[.5,.5];
  });
  canvas.addEventListener('keyup',e=>{keys.delete(e.code);e.stopPropagation();});canvas.addEventListener('blur',()=>{keys.clear();});
  function draw(){
    ctx.clearRect(0,0,w,h);ctx.globalAlpha=mirror?1:.13;ctx.drawImage(base,0,0);ctx.globalAlpha=1;
    const dw=w/GRID_X,dh=h/GRID_Y;
    for(let i=0;i<state.length;i++){
      const mask=mirror?1-state[i]:state[i];if(mask<.003)continue;
      const x=Math.floor((i%GRID_X)*dw),y=Math.floor(Math.floor(i/GRID_X)*dh);
      const sw=Math.min(w-x,Math.ceil(dw+1)),sh=Math.min(h-y,Math.ceil(dh+1));
      ctx.globalAlpha=mask*(mirror?.94:1);ctx.drawImage(mirror?dust:base,x,y,sw,sh,x,y,sw,sh);
    }
    ctx.globalAlpha=1;
    if(position&&!mirror){
      const [u,v]=position,x=u*w,y=v*h,r=w*.18;
      const halo=ctx.createRadialGradient(x,y,r*.12,x,y,r);
      halo.addColorStop(0,'#FFD59A65');halo.addColorStop(.54,'#FFBD6230');halo.addColorStop(1,'#FFBC5C00');
      ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,r*2,r*2);
    }else if(position&&keyboard){ctx.strokeStyle='#DEB173';ctx.lineWidth=2;ctx.beginPath();ctx.arc(position[0]*w,position[1]*h,w*.10,0,6.28);ctx.stroke();}
  }
  function tick(dt){
    if(finished)return;elapsed+=dt;
    if(position&&keyboard){
      const old=[...position];position[0]=clip(position[0]+(Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')))*dt*.48);
      position[1]=clip(position[1]+(Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp')))*dt*.48);
      if(mirror&&keys.has('Space'))scrub(old,position);dirty=true;
    }
    if(position&&!mirror){brush(state,...position,.191,aspect,dt*.96);dirty=true;}
    if(!dirty)return;
    const fraction=coverage(state,mirror?1:.82);meter.value=fraction;
    draw();dirty=false;
    if(fraction>=threshold){finished=true;onWin();}
  }
  accessibility();draw();return {root,tick,setLocale(value){lang=value;accessibility();},snapshot:()=>({coverage:coverage(state,mirror?1:.82),threshold}),dispose(){}};
}

export function createMemoryTool(kind,data,{onWin,onTune,onBrush,locale,photoURL}){
  return kind==='radio'?radioTool(data.radio,onWin,onTune,locale):imageTool(kind,data[kind],onWin,onBrush,locale,photoURL);
}
