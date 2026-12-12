import { phrase } from './words.js';
import { seeded } from '../art.js';

const W=520,H=280,LEFT=171,RIGHT=349,TOP=48,BOTTOM=212;
const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
const element=(tag,cls='')=>Object.assign(document.createElement(tag),{className:cls});
export const mirrorStart=()=>({left:-34,right:38,dimmer:15,leftLocked:false,rightLocked:false});
export const mirrorReady=s=>s.leftLocked&&s.rightLocked&&s.dimmer>=82;
export function mirrorAdjust(state,id,input){
  if(id==='dimmer'){state.dimmer=clamp(Math.round(input),0,100);return false;}
  const key=`${id}Locked`;
  if(state[key])return false;
  const value=clamp(Math.round(input),-45,45);
  state[id]=Math.abs(value)<=4?0:value;
  if(state[id]===0){state[key]=true;return true;}
  return false;
}

export function mirrorTool(state,onWin,onSnap,locale,photoURL){
  const root=element('div','tool-frame mirror-tool'),canvas=element('canvas','work-surface folding-mirror');
  canvas.id='mirror-surface';canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d'),rail=element('div','mirror-rail'),rows={};root.append(canvas,rail);
  const plate=element('canvas');plate.width=W;plate.height=H;
  const p=plate.getContext('2d');
  const backdrop=p.createRadialGradient(257,139,28,258,143,311);
  backdrop.addColorStop(0,'#4A2F26');backdrop.addColorStop(.53,'#2E1E18');backdrop.addColorStop(1,'#1A1412');
  p.fillStyle=backdrop;p.fillRect(0,0,W,H);
  const rand=seeded(881);
  for(let i=0;i<620;i++){
    const x=rand()*W,y=rand()*H;p.beginPath();p.moveTo(x,y);p.quadraticCurveTo(x+48,y+rand()*8,x+90,y+2);
    p.strokeStyle=rand()<.55?'#170E0E45':'#C69E6216';p.lineWidth=.26+rand()*.58;p.stroke();
  }
  p.strokeStyle='#A480514D';p.lineWidth=1;p.strokeRect(9.5,9.5,W-19,H-19);
  const reflecting=element('canvas');reflecting.width=404;reflecting.height=168;
  const r=reflecting.getContext('2d');let dirty=true,disposed=false,language=locale,drag=null,sweep=-1,won=false;
  const flashes={left:0,right:0};
  let shake=0,shakeT=0,warmth=0,sheen=0,sheenClock=0;
  const art=new Image();art.onload=()=>{reflection();dirty=true;};if(photoURL)art.src=photoURL;
  function reflection(){
    const w=reflecting.width,h=reflecting.height;
    const g=r.createLinearGradient(0,0,0,h);g.addColorStop(0,'#34404F');g.addColorStop(.58,'#3F4647');g.addColorStop(1,'#1A242F');r.fillStyle=g;r.fillRect(0,0,w,h);
    if(art.complete&&art.naturalWidth){
      const cw=Math.min(art.width,art.height*w/h),ch=cw*h/w;
      r.save();r.translate(w,0);r.scale(-1,1);r.filter='blur(1.4px) saturate(.68)';r.globalAlpha=.72;
      r.drawImage(art,(art.width-cw)*.5,(art.height-ch)*.43,cw,ch,0,0,w,h);r.restore();
    }
    // The silvered reflection and the taped, folded cue both cross the hinges.
    // The canvas slices shift with the two wings, not with a completion flag.
    const note=r.createLinearGradient(107,113,144,153);note.addColorStop(0,'#DFC79D');note.addColorStop(1,'#B8986D');
    r.fillStyle='#11090672';r.fillRect(82,117,240,37);
    r.fillStyle=note;r.beginPath();r.moveTo(80,111);r.lineTo(318,111);r.lineTo(324,146);r.lineTo(83,149);r.closePath();r.fill();
    r.fillStyle='#506FA6';r.beginPath();r.moveTo(90,104);r.lineTo(326,105);r.lineTo(317,116);r.lineTo(88,115);r.closePath();r.fill();
    r.strokeStyle='#BACCEC80';r.lineWidth=1;r.beginPath();r.moveTo(92,106);r.lineTo(321,108);r.stroke();
    r.fillStyle='#291D19';r.font=language==='zh'?'italic 20px KaiTi, serif':'italic bold 19px Georgia, serif';
    r.textAlign='center';r.textBaseline='middle';r.fillText(language==='zh'?'蓝胶带 —— W.':'BLUE TAPE — W.',202,134);
    // Soft ink bleed so the cue reads as a real handwritten note, not a label.
    r.fillStyle='#5A463633';r.fillText(language==='zh'?'蓝胶带 —— W.':'BLUE TAPE — W.',203,135.4);
  }
  for(const id of ['left','right','dimmer']){
    const label=element('label','mirror-control'),name=element('span'),value=element('output'),input=element('input');
    input.id=`mirror-${id}`;input.type='range';input.min=id==='dimmer'?0:-45;input.max=id==='dimmer'?100:45;input.step=1;
    label.htmlFor=input.id;value.htmlFor=input.id;label.append(name,input,value);rail.append(label);rows[id]={label,name,value,input};
    input.addEventListener('input',()=>setValue(id,Number(input.value)));
  }
  const labels={left:['Left wing','左镜翼'],right:['Right wing','右镜翼'],dimmer:['Warm light','暖光']};
  function sync(){
    const l=language==='zh'?1:0;
    canvas.setAttribute('aria-label',phrase('mirrorHint',language));
    for(const [id,{label,name,value,input}] of Object.entries(rows)){
      const lock=Boolean(state[`${id}Locked`]);
      const s=state[id];input.value=s;input.disabled=lock||sweep>=0;label.classList.toggle('locked',lock);
      name.textContent=labels[id][l];input.setAttribute('aria-label',labels[id][l]);
      value.textContent=lock?(l?'0° · 已对齐':'0° · set'):id==='dimmer'?`${s}%`:`${s>0?'+':''}${s}°`;
      input.setAttribute('aria-valuetext',value.textContent);
    }
  }
  function setValue(id,s){
    if(sweep>=0)return;
    if(mirrorAdjust(state,id,s)){
      flashes[id]=1;shake=1;shakeT=0;onSnap?.('hinge');
    }
    dirty=true;sync();
  }
  const coords=e=>{
    const b=canvas.getBoundingClientRect(),sx=b.width/canvas.offsetWidth,sy=b.height/canvas.offsetHeight;
    return [(e.clientX-b.left-canvas.clientLeft*sx)*W/(canvas.clientWidth*sx),(e.clientY-b.top-canvas.clientTop*sy)*H/(canvas.clientHeight*sy)];
  };
  const controlAt=(x,y)=>y>232&&y<268&&x>163&&x<359?'dimmer':y>=26&&y<=231?(x>31&&x<LEFT?'left':x>RIGHT&&x<489?'right':''):'';
  canvas.addEventListener('pointerdown',e=>{
    const [x,y]=coords(e),id=controlAt(x,y);
    if(!id||state[`${id}Locked`]||sweep>=0||e.button!==0||drag)return;
    drag={id,pointer:e.pointerId,x,start:state[id]};canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
    if(id==='dimmer')setValue(id,(x-171)/178*100);
  });
  canvas.addEventListener('pointermove',e=>{
    const [x,y]=coords(e);
    if(!drag){const id=controlAt(x,y);canvas.style.cursor=id&&!state[`${id}Locked`]?'grab':'default';return;}
    if(e.pointerId!==drag.pointer)return;
    if(drag.id==='dimmer')setValue(drag.id,(x-171)/178*100);
    else setValue(drag.id,drag.start+(x-drag.x)*.81);
  });
  const release=e=>{if(drag?.pointer===e.pointerId){drag=null;canvas.style.cursor='grab';}};
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,release);
  function outline(q){ctx.beginPath();for(let i=0;i<q.length;i++)i?ctx.lineTo(...q[i]):ctx.moveTo(...q[i]);ctx.closePath();}
  function wing(which,ang){
    const rad=ang*Math.PI/180,v=Math.sin(rad),span=113*Math.cos(rad);
    if(which==='left')return [[LEFT-span,TOP+v*33],[LEFT,TOP],[LEFT,BOTTOM],[LEFT-span,BOTTOM-v*27]];
    if(which==='right')return [[RIGHT,TOP],[RIGHT+span,TOP-v*33],[RIGHT+span,BOTTOM+v*27],[RIGHT,BOTTOM]];
    return [[LEFT,TOP],[RIGHT,TOP],[RIGHT,BOTTOM],[LEFT,BOTTOM]];
  }
  const bulbs=[[.025,.16],[.025,.76],[.975,.16],[.975,.76],[.28,-.06],[.426,-.062],[.574,-.062],[.72,-.06]];
  // Each bulb has its own tungsten warm-up lag, so the row blooms like real filaments.
  const bloom=bulbs.map(()=>0);
  function render(){
    const light=state.dimmer/100;
    ctx.setTransform(1,0,0,1,0,0);
    // Bleed the backdrop a few pixels so a shivering frame never exposes the canvas edge.
    ctx.drawImage(plate,-3,0,W+6,H);
    // A wing clicking flat gives the whole frame one tiny, damped shiver.
    const shiver=shake>.01?Math.sin(shakeT*64)*shake*1.5:0;
    ctx.setTransform(1,0,0,1,shiver,0);
    // Draw the wood frames and use strip projection for folded glass, so both
    // image scale and height visibly change with the wings' orientation.
    const sections=[{id:'left',q:wing('left',state.left),column:0,width:113,angle:state.left},
      {id:'centre',q:wing('centre',0),column:113,width:178,angle:0},
      {id:'right',q:wing('right',state.right),column:291,width:113,angle:state.right}];
    for(const {id,q,column,width,angle} of sections){
      // Warm walnut casing (never a black outline, so a moving wing has no dark frame).
      outline(q);ctx.lineJoin='round';ctx.strokeStyle='#3A261A';ctx.lineWidth=19;ctx.stroke();
      ctx.strokeStyle='#6B4A35';ctx.lineWidth=13;ctx.stroke();ctx.strokeStyle='#A68057';ctx.lineWidth=4;ctx.stroke();
      ctx.save();ctx.clip();ctx.fillStyle='#293743';ctx.fillRect(40,17,440,214);
      const offset=Math.sin(angle*Math.PI/180)*53;
      const yOffset=Math.sin(angle*Math.PI/180)*8;
      // Copy integer strips to avoid seams, allowing a visible reflected shift.
      const count=Math.round(q[1][0]-q[0][0]);
      for(let i=0;i<count;i++){
        const t=i/count,dst=q[0][0]+i,top=q[0][1]*(1-t)+q[1][1]*t,bottom=q[3][1]*(1-t)+q[2][1]*t;
        const u=clamp(column+t*width+offset,0,reflecting.width-2);
        ctx.drawImage(reflecting,u,Math.max(0,yOffset),Math.min(2,reflecting.width-u),reflecting.height-Math.abs(yOffset),dst,top,1.24,bottom-top+.6);
      }
      // Folded wings dim only slightly, so a moving wing never reads as a dark panel.
      ctx.fillStyle=`rgba(25,36,61,${(.70-light*.66)+(id==='centre'?0:Math.abs(angle)*.0009)})`;ctx.fillRect(40,17,440,214);
      const amber=ctx.createRadialGradient(260,97,14,260,118,252);
      amber.addColorStop(0,`rgba(255,203,133,${warmth*.30})`);amber.addColorStop(1,'#70432100');ctx.fillStyle=amber;ctx.fillRect(40,17,440,214);
      // Slow silvered-glass sheen that drifts across the bevelled surface.
      const sx=70+sheen*380,sheenGrad=ctx.createLinearGradient(sx-46,20,sx+46,200);
      sheenGrad.addColorStop(0,'#FFFFFF00');sheenGrad.addColorStop(.5,`rgba(255,244,222,${.045+warmth*.05})`);sheenGrad.addColorStop(1,'#FFFFFF00');
      ctx.fillStyle=sheenGrad;ctx.fillRect(40,17,440,214);
      if(sweep>=0){const x=31+sweep/.65*455,g=ctx.createLinearGradient(x-52,64,x+52,188);
        g.addColorStop(0,'#FFF2C700');g.addColorStop(.5,'#FFF2C771');g.addColorStop(1,'#FFF2C700');ctx.fillStyle=g;ctx.fillRect(40,17,440,214);}
      ctx.restore();
      // Bevelled antique mirror edge: a warm inner lip, then a bright cut-glass catch-light.
      outline(q);ctx.lineJoin='round';ctx.strokeStyle='rgba(74,52,34,.55)';ctx.lineWidth=6;ctx.stroke();
      outline(q);ctx.strokeStyle=`rgba(233,210,164,${.28+warmth*.22})`;ctx.lineWidth=4.2;ctx.stroke();
      outline(q);ctx.strokeStyle='#EBD2A976';ctx.lineWidth=1.3;ctx.stroke();
    }
    for(const [id,x] of [['left',LEFT],['right',RIGHT]]){
      const vivid=flashes[id],set=state[`${id}Locked`];
      for(const y of [78,180]){
        // Brass hinge: knuckle, shadow line and a warm specular bead.
        ctx.fillStyle='#2A1B11';ctx.fillRect(x-7,y-10,14,21);
        ctx.fillStyle='#4F3A25';ctx.fillRect(x-6,y-9,12,19);
        const brass=ctx.createLinearGradient(x-4,0,x+4,0);
        brass.addColorStop(0,'#6E5231');brass.addColorStop(.45,vivid?'#FFF0C2':'#D9B071');brass.addColorStop(1,'#7A5A36');
        ctx.fillStyle=brass;ctx.fillRect(x-3,y-10,6,21);
        ctx.fillStyle='#1C120B';ctx.fillRect(x-3,y-.6,6,1.2);
        ctx.fillStyle=vivid?'#FFF8E0':set?'#E6C48A':'#B99668';ctx.fillRect(x-1.3,y-8,1.5,5);
        if(vivid){const g=ctx.createRadialGradient(x,y,1,x,y,34);g.addColorStop(0,`rgba(255,216,130,${vivid*.78})`);g.addColorStop(1,'#F7C77800');ctx.fillStyle=g;ctx.fillRect(x-34,y-34,68,68);}
      }
    }
    const outerA=sections[0].q[0][0],outerB=sections[2].q[1][0];
    for(const [i,[u,v]] of bulbs.entries()){
      const x=outerA+(outerB-outerA)*u,y=TOP+(BOTTOM-TOP)*v;
      // Tungsten bloom: the filament takes a moment to reach full amber.
      const a=bloom[i];
      if(a>.01){const g=ctx.createRadialGradient(x,y,3,x,y,38);
        g.addColorStop(0,`rgba(255,214,150,${a*.66})`);g.addColorStop(.45,`rgba(255,170,92,${a*.20})`);g.addColorStop(1,'#FFC07A00');ctx.fillStyle=g;ctx.fillRect(x-39,y-39,78,78);}
      ctx.beginPath();ctx.arc(x,y,10.1,0,6.283);ctx.fillStyle='#84623E';ctx.fill();
      ctx.beginPath();ctx.arc(x,y,7.4,0,6.283);ctx.fillStyle=a>.55?'#FFE2A4':a>.02?'#B48A55':'#555B60';ctx.fill();
      if(a>.08){const core=ctx.createRadialGradient(x,y,.5,x,y,7.2);core.addColorStop(0,`rgba(255,248,226,${a})`);core.addColorStop(1,'#FFE2A400');ctx.fillStyle=core;ctx.fill();}
      ctx.fillStyle=a>.55?'#FFF0D6':'#BDC2BC66';ctx.beginPath();ctx.arc(x-2,y-2,2.25,0,6.283);ctx.fill();
    }
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#0F0C10';ctx.fillRect(164,240,192,17);ctx.strokeStyle='#95724C';ctx.lineWidth=1;ctx.strokeRect(164.5,240.5,191,16);
    ctx.fillStyle='#C49865';ctx.fillRect(171,246,178*light,4);ctx.fillStyle='#EAC284';ctx.beginPath();ctx.arc(171+178*light,248,7,0,6.283);ctx.fill();
  }
  function tick(dt){
    if(disposed||won)return;
    for(const id of ['left','right'])if(flashes[id]>0){flashes[id]=Math.max(0,flashes[id]-dt*2.5);dirty=true;}
    if(shake>0){shakeT+=dt;shake=Math.max(0,shake-dt*3.4);dirty=true;}
    // Warm-up follows the dimmer with a slow thermal lag; the glass sheen drifts on.
    const target=state.dimmer/100,lag=1-Math.exp(-dt*(target>warmth?3.2:5.5));
    if(Math.abs(target-warmth)>.002){warmth+=(target-warmth)*lag;dirty=true;}
    else warmth=target;
    for(let i=0;i<bulbs.length;i++){
      const threshold=i===7?.82:.25+i*.082,want=clamp((target-threshold+.033)/.029),rate=1-Math.exp(-dt*(2.1+i*.45));
      if(Math.abs(want-bloom[i])>.002){bloom[i]+=(want-bloom[i])*rate;dirty=true;}
      else bloom[i]=want;
    }
    // A slow silvered-glass sheen drifts across the bevelled surface at a calm cadence.
    sheenClock+=dt;
    if(sheenClock>.085){sheenClock=0;sheen=(sheen+.085*.085)%1.4;dirty=true;}
    if(sweep<0&&mirrorReady(state)){sweep=0;sync();}
    if(sweep>=0){sweep=Math.min(.65,sweep+dt);dirty=true;}
    if(dirty){render();dirty=false;}
    if(sweep>=.65){won=true;onWin();}
  }
  bloom.forEach((_,i)=>{bloom[i]=clamp((state.dimmer/100-(i===7?.82:.25+i*.082)+.033)/.029);});
  warmth=state.dimmer/100;
  reflection();sync();render();
  return {root,tick,setLocale(next){language=next;reflection();sync();dirty=true;},snapshot:()=>({...state}),dispose(){disposed=true;art.onload=null;}};
}
