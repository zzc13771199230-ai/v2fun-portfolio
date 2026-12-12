import { photograph, seeded } from '../art.js';
import { phrase } from './words.js';
import { BOARD,PRINT,SNAP_DISTANCE,placeInTray,tornPrint } from './paper.js';

const {width:W,height:H}=BOARD,{x:BX,y:BY,width:BW,height:BH}=PRINT;
const range=(x,min,max)=>Math.min(max,Math.max(min,x));
const elem=(tag,cls='')=>Object.assign(document.createElement(tag),{className:cls});

export function photoPuzzleTool(state,onWin,onSnap,locale,photoURL){
  const root=elem('div','tool-frame'),canvas=elem('canvas','work-surface puzzle paper-puzzle');
  canvas.id='photo-surface';canvas.width=W;canvas.height=H;canvas.tabIndex=0;
  const ctx=canvas.getContext('2d'),meter=elem('progress','progress');meter.max=6;root.append(canvas,meter);
  const board=elem('canvas');board.width=W;board.height=H;
  const bc=board.getContext('2d');
  const wood=bc.createLinearGradient(0,0,W,H);wood.addColorStop(0,'#352319');wood.addColorStop(.65,'#1D130F');wood.addColorStop(1,'#110D0C');
  bc.fillStyle=wood;bc.fillRect(0,0,W,H);
  const rng=seeded(1911);
  for(let i=0;i<720;i++){
    const x=rng()*W,y=rng()*H;bc.beginPath();bc.moveTo(x,y);bc.quadraticCurveTo(x+50,y+(rng()-.5)*12,x+72+rng()*108,y+3);
    bc.lineWidth=.25+rng()*.9;bc.strokeStyle=rng()<.5?'#AC8C5F14':'#09050631';bc.stroke();
  }
  bc.fillStyle='#17110EA0';bc.fillRect(267,15,277,320);bc.strokeStyle='#7D6344';bc.strokeRect(267.5,15.5,276,319);
  bc.strokeStyle='#9C7E57';bc.strokeRect(BX-4.5,BY-4.5,BW+9,BH+9);
  bc.fillStyle='#0E0C0B';bc.fillRect(BX,BY,BW,BH);
  const print=elem('canvas');print.width=BW;print.height=BH;
  const printCtx=print.getContext('2d');
  const fallback=photograph();printCtx.drawImage(fallback.image,0,0,BW,BH);fallback.dispose();
  function border(){
    printCtx.strokeStyle='#D8C7A994';printCtx.lineWidth=4;printCtx.strokeRect(2,2,BW-4,BH-4);
    printCtx.fillStyle='#ECC68E0D';printCtx.fillRect(0,0,BW,BH);
  }
  border();
  let dirty=true,disposed=false;
  const image=new Image();image.onload=()=>{
    const cropHeight=Math.min(image.height*.91,image.width*BH/BW),cropWidth=cropHeight*BW/BH;
    printCtx.drawImage(image,(image.width-cropWidth)*.5,(image.height-cropHeight)*.52,cropWidth,cropHeight,0,0,BW,BH);
    border();pieces.forEach((p,i)=>bakeSprite(p,i));dirty=true;
  };if(photoURL)image.src=photoURL;
  const fragments=tornPrint(),tray=placeInTray(fragments);
  // Each torn fragment is baked once: a deckled white paper core shows along every
  // torn edge, with a few loose fibres, so the pieces read as real ripped photo paper.
  const PAD=7;
  function bakeSprite(p,i){
    const {l,r,t,b}=p.bounds,w=Math.ceil(r-l)+PAD*2,h=Math.ceil(b-t)+PAD*2;
    p.sprite=elem('canvas');p.sprite.width=w;p.sprite.height=h;
    const sc=p.sprite.getContext('2d');sc.translate(PAD-l,PAD-t);
    sc.lineJoin='round';
    sc.strokeStyle='#EFE5CF';sc.lineWidth=3.2;sc.stroke(p.path);
    sc.save();sc.clip(p.path);
    sc.drawImage(print,0,0);
    sc.strokeStyle='#F6EEDD';sc.lineWidth=4.4;sc.stroke(p.path);
    sc.strokeStyle='#D9C9AC';sc.lineWidth=1.1;sc.stroke(p.path);
    const frng=seeded(4100+i*17);
    for(let k=0;k<p.polygon.length;k+=2){
      const [x,y]=p.polygon[k],[nx,ny]=p.polygon[(k+1)%p.polygon.length];
      const len=Math.hypot(nx-x,ny-y)||1,ox=(ny-y)/len,oy=-(nx-x)/len;
      for(let n=0;n<3;n++){
        const d=1.4+frng()*3.6,px=x+(nx-x)*frng(),py=y+(ny-y)*frng();
        sc.fillStyle=frng()<.5?'#FBF5E8CC':'#E3D4B8AA';
        sc.fillRect(px+ox*d,py+oy*d,.9+frng()*1.3,.9+frng()*1.3);
      }
    }
    sc.restore();
    p.spriteOrigin=[l-PAD,t-PAD];
  }
  const pieces=fragments.map((f,i)=>{
    const path=new Path2D();f.polygon.forEach(([x,y],j)=>j?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
    const home=tray[i],tx=BX+f.centre[0],ty=BY+f.centre[1],locked=Boolean(state.placed[i]);
    const piece={...f,path,sprite:null,spriteOrigin:[0,0],home,tx,ty,x:locked?tx:home.x,y:locked?ty:home.y,
      rotation:locked?0:home.rotation,scale:locked?1:home.scale,locked,returning:false,flash:0};
    bakeSprite(piece,i);
    return piece;
  });
  const zOrder=pieces.map(p=>p.id);
  const count=()=>pieces.filter(p=>p.locked).length;
  let drag=null,selected=null,ending=false,remaining=0,healed=false,lang=locale;
  // Soft warm-gold ripples that spread from a fragment the moment it settles home.
  const ripples=[];
  const raise=p=>{zOrder.splice(zOrder.indexOf(p.id),1);zOrder.push(p.id);};
  const toCanvas=e=>{
    const r=canvas.getBoundingClientRect(),sx=r.width/canvas.offsetWidth,sy=r.height/canvas.offsetHeight;
    return [(e.clientX-r.left-canvas.clientLeft*sx)*W/(canvas.clientWidth*sx),(e.clientY-r.top-canvas.clientTop*sy)*H/(canvas.clientHeight*sy)];
  };
  function atPiece(x,y,p){
    const dx=(x-p.x)/p.scale,dy=(y-p.y)/p.scale,c=Math.cos(p.rotation),s=Math.sin(p.rotation);
    return [dx*c+dy*s+p.centre[0],dy*c-dx*s+p.centre[1]];
  }
  function hit(x,y){
    // First try visible paper, and only then allow a narrow touch margin.
    for(const test of ['isPointInPath','isPointInStroke'])for(let i=zOrder.length-1;i>=0;i--){
      const p=pieces[zOrder[i]];if(p.locked)continue;
      const [u,v]=atPiece(x,y,p);ctx.lineWidth=6;
      if(ctx[test](p.path,u,v))return {piece:p,u,v};
    }
    return null;
  }
  function lock(p){
    Object.assign(p,{x:p.tx,y:p.ty,rotation:0,scale:1,locked:true,returning:false,flash:1});
    state.placed[p.id]=true;selected=null;dirty=true;onSnap?.('paper');
    ripples.push({x:p.tx,y:p.ty,age:0});
    if(count()===pieces.length&&!ending){ending=true;remaining=.64;}
  }
  function place(p,x,y){
    if(Math.hypot(x-p.tx,y-p.ty)>SNAP_DISTANCE)return false;
    lock(p);return true;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(ending||e.button!==0||drag)return;
    const [x,y]=toCanvas(e),h=hit(x,y);
    if(h){
      if(selected&&selected!==h.piece&&!selected.locked)selected.returning=true;
      selected=h.piece;selected.returning=false;raise(selected);
      drag={id:e.pointerId,p:selected,x,y,dx:h.u-selected.centre[0],dy:h.v-selected.centre[1],moved:false};
      canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';dirty=true;
    }else if(selected&&x>=BX-7&&y>=BY-7&&x<=BX+BW+7&&y<=BY+BH+7){
      if(!place(selected,x,y)){selected.flash=.28;selected.returning=true;selected=null;dirty=true;}
    }else if(selected){selected.returning=true;selected=null;dirty=true;}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const [x,y]=toCanvas(e);
    if(!drag.moved&&Math.hypot(x-drag.x,y-drag.y)<4)return;
    drag.moved=true;
    Object.assign(drag.p,{x:range(x-drag.dx,-12,W+12),y:range(y-drag.dy,-12,H+12),rotation:0,scale:1});
    dirty=true;
  });
  function end(e,cancel=false){
    if(!drag||drag.id!==e.pointerId)return;
    const {p,moved}=drag;drag=null;canvas.style.cursor='grab';
    if(cancel||(moved&&!place(p,p.x,p.y))){p.returning=true;selected=null;}
    dirty=true;
  }
  canvas.addEventListener('pointerup',end);
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>end(e,true));
  canvas.addEventListener('keydown',e=>{
    if(ending||!['Space','Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
    e.preventDefault();e.stopPropagation();
    if(e.code==='Escape'){if(selected)selected.returning=true;selected=null;dirty=true;return;}
    if((e.code==='Enter'||e.code==='Space')&&!selected){selected=pieces.find(p=>!p.locked);if(selected)raise(selected);dirty=true;return;}
    if(!selected)return;
    if(e.code==='Enter'||e.code==='Space'){if(!place(selected,selected.x,selected.y)){selected.flash=.32;dirty=true;}return;}
    const step=e.shiftKey?22:10;
    selected.x=range(selected.x+(Number(e.code==='ArrowRight')-Number(e.code==='ArrowLeft'))*step,5,W-5);
    selected.y=range(selected.y+(Number(e.code==='ArrowDown')-Number(e.code==='ArrowUp'))*step,5,H-5);
    selected.rotation=0;selected.scale=1;selected.returning=false;dirty=true;
  });
  function paintPiece(p){
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rotation);ctx.scale(p.scale,p.scale);ctx.translate(-p.centre[0],-p.centre[1]);
    if(!p.locked){
      // A lifted fragment casts a soft, wide shadow; a resting one only a thin contact shadow.
      const lifted=selected===p||(drag&&drag.p===p);
      ctx.save();ctx.shadowColor=lifted?'#000000C4':'#00000090';ctx.shadowBlur=lifted?19:7;ctx.shadowOffsetY=lifted?12:4;
      ctx.fillStyle='#E6D8BC';ctx.fill(p.path);ctx.restore();
    }
    // Seated pieces show the bare print clipped to their own outline (no white torn
    // lip, so neighbours meet cleanly) plus a faint shadow line where the paper joined.
    if(p.locked){
      ctx.save();ctx.clip(p.path);ctx.drawImage(print,0,0);
      ctx.strokeStyle='#1B130C40';ctx.lineWidth=1.1;ctx.stroke(p.path);ctx.restore();
    }
    else ctx.drawImage(p.sprite,p.spriteOrigin[0],p.spriteOrigin[1]);
    if(p.flash>0||selected===p){ctx.strokeStyle=p.flash>0?`rgba(255,222,151,${p.flash})`:'#E9B871';ctx.lineWidth=2.4;ctx.stroke(p.path);}
    ctx.restore();
  }
  function draw(){
    ctx.drawImage(board,0,0);
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.font=lang==='zh'?'10px serif':'10px "Plex Mono", monospace';
    ctx.fillStyle='#C9A97B';ctx.fillText(lang==='zh'?'相纸托盘':'FRAGMENTS',405,21);
    ctx.fillStyle='#F6D9A6';ctx.fillText(`${count()} / 6`,BX+BW*.5,12);
    ctx.globalAlpha=.15;ctx.drawImage(print,BX,BY);ctx.globalAlpha=1;
    if(ending){
      // A single print draw removes even subpixel antialias seams once healed.
      ctx.drawImage(print,BX,BY);
      const x=BX-43+(1-remaining/.64)*(BW+86);
      const light=ctx.createLinearGradient(x-44,BY,x+44,BY+38);
      light.addColorStop(0,'#FFD89200');light.addColorStop(.5,'#FFE6AE65');light.addColorStop(1,'#FFD89200');
      ctx.fillStyle=light;ctx.fillRect(BX,BY,BW,BH);
      paintRipples();return;
    }
    ctx.save();ctx.translate(BX,BY);ctx.lineWidth=.8;ctx.setLineDash([3,4]);
    for(const p of pieces)if(!p.locked){ctx.strokeStyle=selected===p?'#EAC183D0':'#C9A37340';ctx.stroke(p.path);}
    ctx.restore();for(const id of zOrder)paintPiece(pieces[id]);
    paintRipples();
  }
  // Gentle golden ripple where each fragment just settled into the frame.
  function paintRipples(){
    for(const ripple of ripples){
      const k=ripple.age/.72;if(k>=1)continue;
      const ease=1-(1-k)**3,alpha=(1-k)**1.6;
      const glow=ctx.createRadialGradient(ripple.x,ripple.y,2,ripple.x,ripple.y,26+ease*54);
      glow.addColorStop(0,`rgba(255,226,164,${alpha*.46})`);glow.addColorStop(1,'#FFD89200');
      ctx.fillStyle=glow;ctx.fillRect(ripple.x-90,ripple.y-90,180,180);
      ctx.beginPath();ctx.arc(ripple.x,ripple.y,10+ease*58,0,6.283);
      ctx.strokeStyle=`rgba(255,224,160,${alpha*.72})`;ctx.lineWidth=1.6;ctx.stroke();
    }
  }
  function access(){
    canvas.setAttribute('aria-label',phrase('photoHint',lang));
    meter.setAttribute('aria-label',lang==='zh'?'碎片拼接进度':'Fragment assembly progress');
  }
  function tick(dt){
    if(disposed)return;
    for(const p of pieces){
      if(p.flash>0){p.flash=Math.max(0,p.flash-dt*2.6);dirty=true;}
      if(!p.returning)continue;
      const k=1-Math.exp(-dt*12);
      for(const key of ['x','y','rotation','scale'])p[key]+=(p.home[key]-p[key])*k;
      if(Math.hypot(p.x-p.home.x,p.y-p.home.y)<.50){Object.assign(p,p.home);p.returning=false;}
      dirty=true;
    }
    if(ending&&!healed){remaining=Math.max(0,remaining-dt);dirty=true;}
    if(ripples.length){for(const ripple of ripples)ripple.age+=dt;ripples.splice(0,ripples.filter(r=>r.age>=.72).length);dirty=true;}
    meter.value=count();if(dirty){draw();dirty=false;}
    if(ending&&!healed&&remaining===0){healed=true;onWin();}
  }
  if(count()===pieces.length){ending=true;remaining=.64;}
  access();draw();
  return {root,tick,setLocale(value){lang=value;access();dirty=true;},
    snapshot:()=>({placed:count(),total:pieces.length,pieces:pieces.map(p=>({id:p.id,locked:p.locked,u:p.x/W,v:p.y/H,tu:p.tx/W,tv:p.ty/H}))}),
    dispose(){disposed=true;image.onload=null;}};
}
