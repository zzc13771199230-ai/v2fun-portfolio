import { photograph, seeded } from '../art.js';
import { phrase } from './words.js';

export const RADIO_TARGET=94.6, LOCK_TIME=1.2;
const GRID_X=30,GRID_Y=24;
const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const stationProgress=()=>({mirror:{cells:new Float32Array(GRID_X*GRID_Y),bulbs:[false,false,false,false]},radio:{value:90.1,hold:0},photo:{placed:Array(6).fill(false)}});
export function coverage(cells,level=1){
  if(cells&&Array.isArray(cells.placed)){
    const done=cells.placed.filter(Boolean).length;
    return cells.placed.length?done/cells.placed.length:0;
  }
  if(cells&&cells.cells){
    const c=cells.cells;let n=0;for(const v of c)if(v>=level-1e-4)n++;
    const b=cells.bulbs.filter(Boolean).length/cells.bulbs.length;
    return (n/c.length)*.65+b*.35;
  }
  let n=0;for(const v of cells)if(v>=level-1e-4)n++;return n/cells.length;
}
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

function photoPuzzleTool(state,onWin,onSnap,locale,photoURL){
  const COLS=2,ROWS=3,TOTAL=COLS*ROWS;
  const W=520,H=340;
  const BX=18,BY=18,BW=228,BH=304;
  const CW=BW/COLS,CH=BH/ROWS;
  const root=elem('div','tool-frame'),canvas=elem('canvas','work-surface puzzle');
  canvas.id='photo-surface';canvas.width=W;canvas.height=H;canvas.tabIndex=0;
  const ctx=canvas.getContext('2d');
  const meter=elem('progress','progress');meter.max=TOTAL;root.append(canvas,meter);

  // Render full 1989 backstage photo into an offscreen buffer (cropped tightly around subjects)
  const photoBuf=elem('canvas','');photoBuf.width=BW;photoBuf.height=BH;
  const pCtx=photoBuf.getContext('2d');
  const drawFallback=()=>{const fb=photograph();pCtx.drawImage(fb.image,0,0,BW,BH);fb.dispose();};
  drawFallback();
  const img=new Image();
  img.onload=()=>{
    // Tight subject-centered crop so all 6 torn pieces have rich unmistakable details
    const cropTop=img.height*.08,cropH=img.height*.88,cropW=cropH*(BW/BH);
    const sx=Math.max(0,(img.width-cropW)*.5),sw=Math.min(img.width,cropW);
    pCtx.drawImage(img,sx,cropTop,sw,cropH,0,0,BW,BH);
    // Subtle warm sepia archival tone
    pCtx.fillStyle='rgba(235,198,142,0.06)';pCtx.fillRect(0,0,BW,BH);
    dirty=true;
  };
  img.src=photoURL;

  // Deterministic organic hand-torn deckle edges along internal seams (1 vertical, 2 horizontal)
  const rng=seeded(1989);
  const vSeam=[],hSeams=[[],[]];
  const STEPS=18;
  for(let i=0;i<=STEPS;i++){
    const t=i/STEPS,edgeFade=Math.sin(t*Math.PI);
    vSeam.push((Math.sin(t*Math.PI*3.2)*7.5+(rng()-.5)*4.6)*edgeFade);
  }
  for(let r=0;r<2;r++){
    for(let i=0;i<=STEPS;i++){
      const t=i/STEPS,edgeFade=Math.sin(t*Math.PI);
      hSeams[r].push((Math.sin(t*Math.PI*2.8+r*1.9)*7.0+(rng()-.5)*4.4)*edgeFade);
    }
  }

  function tracePiecePath(c,col,row){
    const x0=col*CW,x1=(col+1)*CW,y0=row*CH,y1=(row+1)*CH;
    const pts=[];
    // Top edge (left -> right)
    if(row===0){pts.push([x0,y0],[x1,y0]);}
    else{
      const seam=hSeams[row-1],s0=Math.round((col/COLS)*STEPS),s1=Math.round(((col+1)/COLS)*STEPS);
      for(let i=s0;i<=s1;i++){const u=i/STEPS;pts.push([u*BW,y0+seam[i]]);}
    }
    // Right edge (top -> bottom)
    if(col===COLS-1){pts.push([x1,y1]);}
    else{
      const s0=Math.round((row/ROWS)*STEPS),s1=Math.round(((row+1)/ROWS)*STEPS);
      for(let i=s0+1;i<=s1;i++){const v=i/STEPS;pts.push([x1+vSeam[i],v*BH]);}
    }
    // Bottom edge (right -> left)
    if(row===ROWS-1){pts.push([x0,y1]);}
    else{
      const seam=hSeams[row],s0=Math.round((col/COLS)*STEPS),s1=Math.round(((col+1)/COLS)*STEPS);
      for(let i=s1-1;i>=s0;i--){const u=i/STEPS;pts.push([u*BW,y1+seam[i]]);}
    }
    // Left edge (bottom -> top)
    if(col===0){pts.push([x0,y0]);}
    else{
      const s0=Math.round((row/ROWS)*STEPS),s1=Math.round(((row+1)/ROWS)*STEPS);
      for(let i=s1-1;i>s0;i--){const v=i/STEPS;pts.push([x0+vSeam[i],v*BH]);}
    }
    c.beginPath();
    c.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);
    c.closePath();
  }

  // Deterministic shuffled tray slots on the right side of the wooden tabletop
  const trayOrder=[3,0,5,2,4,1];
  const traySlots=trayOrder.map((slotIdx,i)=>{
    const tc=i%2,tr=Math.floor(i/2);
    return {
      x:268+tc*118+(rng()-.5)*10,
      y:22+tr*102+(rng()-.5)*8,
      rot:(rng()-.5)*.22
    };
  });

  const pieces=Array.from({length:TOTAL},(_,id)=>{
    const col=id%COLS,row=Math.floor(id/COLS);
    const tx=BX+col*CW,ty=BY+row*CH;
    const trayIdx=trayOrder.indexOf(id);
    const home=traySlots[trayIdx];
    const locked=Boolean(state.placed[id]);
    return {
      id,col,row,tx,ty,
      hx:home.x,hy:home.y,hRot:home.rot,
      x:locked?tx:home.x,y:locked?ty:home.y,
      rot:locked?0:home.rot,
      locked,flash:0,returning:false
    };
  });
  // Draw order (highest index on top)
  const order=pieces.map(p=>p.id);
  const bringTop=id=>{const i=order.indexOf(id);if(i>=0){order.splice(i,1);order.push(id);}};

  let dragging=null,dragOffX=0,dragOffY=0,selectedId=null,downPt=null,moved=false;
  let dirty=true,finished=false,winTimer=0,lang=locale;

  function accessibility(){
    canvas.setAttribute('aria-label',phrase('photoHint',lang));
    meter.setAttribute('aria-label',lang==='zh'?'碎片拼接进度':'Fragment assembly progress');
  }
  const toCanvas=e=>{
    const r=canvas.getBoundingClientRect();
    return [(e.clientX-r.left)*(W/r.width),(e.clientY-r.top)*(H/r.height)];
  };

  function hitPiece(cx,cy){
    for(let i=order.length-1;i>=0;i--){
      const p=pieces[order[i]];
      if(p.locked)continue;
      const mx=p.x+CW*.5,my=p.y+CH*.5;
      const dx=cx-mx,dy=cy-my;
      const ca=Math.cos(-p.rot),sa=Math.sin(-p.rot);
      const lx=dx*ca-dy*sa+CW*.5,ly=dx*sa+dy*ca+CH*.5;
      if(lx>=-8&&lx<=CW+8&&ly>=-8&&ly<=CH+8)return p;
    }
    return null;
  }

  function lockPiece(p){
    p.x=p.tx;p.y=p.ty;p.rot=0;p.locked=true;p.returning=false;p.flash=1;
    state.placed[p.id]=true;selectedId=null;
    // Push locked pieces behind unplaced pieces so active pieces always glide cleanly on top
    const idx=order.indexOf(p.id);
    if(idx>=0){order.splice(idx,1);order.unshift(p.id);}
    onSnap?.();
    dirty=true;
    if(pieces.every(q=>q.locked)&&!finished){finished=true;winTimer=.68;}
  }

  canvas.addEventListener('pointerdown',e=>{
    if(finished)return;
    const [cx,cy]=toCanvas(e);
    downPt=[cx,cy];moved=false;
    const hit=hitPiece(cx,cy);
    if(hit){
      dragging=hit;hit.returning=false;selectedId=hit.id;
      dragOffX=cx-hit.x;dragOffY=cy-hit.y;
      bringTop(hit.id);
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor='grabbing';
      dirty=true;return;
    }
    // Click-to-place convenience: if a piece is selected and user clicks near its target slot on the board
    if(selectedId!==null){
      const p=pieces[selectedId];
      if(p&&!p.locked&&Math.hypot(cx-(p.tx+CW*.5),cy-(p.ty+CH*.5))<58){
        lockPiece(p);
      }else{
        selectedId=null;dirty=true;
      }
    }
  });

  canvas.addEventListener('pointermove',e=>{
    if(!dragging)return;
    const [cx,cy]=toCanvas(e);
    if(downPt&&Math.hypot(cx-downPt[0],cy-downPt[1])>5)moved=true;
    dragging.x=clip(cx-dragOffX,-10,W-CW+10);
    dragging.y=clip(cy-dragOffY,-10,H-CH+10);
    dragging.rot*=.82;
    dirty=true;
  });

  function finishDrag(){
    if(!dragging)return;
    const p=dragging;dragging=null;canvas.style.cursor='grab';
    const dist=Math.hypot(p.x-p.tx,p.y-p.ty);
    if(dist<=44){
      lockPiece(p);
    }else if(moved){
      p.returning=true;selectedId=null;dirty=true;
    }
  }
  canvas.addEventListener('pointerup',finishDrag);
  canvas.addEventListener('pointercancel',finishDrag);

  function drawPiece(p){
    ctx.save();
    const ox=p.col*CW,oy=p.row*CH;
    const cx=p.x+CW*.5,cy=p.y+CH*.5;
    ctx.translate(cx,cy);
    if(Math.abs(p.rot)>.001)ctx.rotate(p.rot);
    const lifted=dragging===p||selectedId===p.id;
    if(lifted)ctx.scale(1.045,1.045);
    ctx.translate(-ox-CW*.5,-oy-CH*.5);

    // Paper drop shadow for unplaced/lifted pieces
    if(!p.locked){
      ctx.save();
      ctx.shadowColor=lifted?'rgba(0,0,0,0.72)':'rgba(0,0,0,0.48)';
      ctx.shadowBlur=lifted?16:8;
      ctx.shadowOffsetX=lifted?4:2;ctx.shadowOffsetY=lifted?8:4;
      tracePiecePath(ctx,p.col,p.row);
      ctx.fillStyle='#d8c7aa';ctx.fill();
      ctx.restore();
    }

    // Clip to authentic hand-torn edge shape & paint the vintage photograph slice
    ctx.save();
    tracePiecePath(ctx,p.col,p.row);
    ctx.clip();
    ctx.drawImage(photoBuf,0,0);
    // Warm cream photo outer rim along real outer edges of the print
    ctx.strokeStyle='rgba(232,216,188,0.65)';ctx.lineWidth=4;ctx.strokeRect(2,2,BW-4,BH-4);
    ctx.restore();

    // Subtle cream torn-paper fiber rim (fades away once all pieces are healed)
    tracePiecePath(ctx,p.col,p.row);
    if(p.flash>.02){
      ctx.strokeStyle=`rgba(255,220,148,${p.flash*.95})`;ctx.lineWidth=2.6;ctx.stroke();
    }else if(!finished){
      ctx.strokeStyle=lifted?'rgba(246,204,132,0.92)':p.locked?'rgba(218,194,154,0.22)':'rgba(232,212,178,0.62)';
      ctx.lineWidth=lifted?2.2:1.2;ctx.stroke();
    }
    ctx.restore();
  }

  function draw(){
    // Vintage mahogany backstage tabletop background
    const bg=ctx.createLinearGradient(0,0,W,H);
    bg.addColorStop(0,'#1c1410');bg.addColorStop(.5,'#140f0d');bg.addColorStop(1,'#0d0a09');
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);

    // Subtle wood-grain & tray divider
    ctx.fillStyle='rgba(255,214,150,0.035)';ctx.fillRect(256,14,1,H-28);
    ctx.fillStyle='rgba(8,6,5,0.45)';ctx.fillRect(262,14,246,H-28);
    ctx.strokeStyle='rgba(178,146,102,0.22)';ctx.lineWidth=1;ctx.strokeRect(262.5,14.5,245,H-29);

    // Antique mounting board on the left
    ctx.save();
    ctx.fillStyle='#100c0a';ctx.fillRect(BX-4,BY-4,BW+8,BH+8);
    ctx.strokeStyle='rgba(212,178,122,0.55)';ctx.lineWidth=1.5;ctx.strokeRect(BX-4,BY-4,BW+8,BH+8);
    // Faint atmospheric sepia ghost imprint (subtle visual guide without spoiling the puzzle)
    ctx.globalAlpha=.11;ctx.drawImage(photoBuf,BX,BY);ctx.globalAlpha=1;
    // Soft torn-seam guidelines on empty slots
    ctx.translate(BX,BY);
    ctx.strokeStyle='rgba(220,188,136,0.16)';ctx.lineWidth=1;ctx.setLineDash([4,4]);
    for(let id=0;id<TOTAL;id++){
      if(pieces[id].locked)continue;
      tracePiecePath(ctx,id%COLS,Math.floor(id/COLS));ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Draw all pieces in Z-order (locked underneath, unplaced & dragged on top)
    for(const id of order)drawPiece(pieces[id]);

    // Crisp unobstructed progress pill at the top-right edge of the wooden frame
    const placedCount=pieces.filter(p=>p.locked).length;
    ctx.fillStyle='rgba(14,10,8,0.72)';ctx.fillRect(BX+BW-46,BY+6,40,18);
    ctx.strokeStyle='rgba(218,184,126,0.45)';ctx.lineWidth=1;ctx.strokeRect(BX+BW-46,BY+6,40,18);
    ctx.fillStyle='rgba(238,214,172,0.88)';ctx.font='10px "Plex Mono",monospace';ctx.textAlign='center';
    ctx.fillText(`${placedCount}/${TOTAL}`,BX+BW-26,BY+18.5);

    // Warm celebratory golden sweep once all 6 fragments reunite
    if(finished&&winTimer>0){
      const p=1-winTimer/.68;
      ctx.save();
      const gx=BX-40+p*(BW+80);
      const sheen=ctx.createLinearGradient(gx-45,BY,gx+45,BY+BH);
      sheen.addColorStop(0,'rgba(255,226,164,0)');sheen.addColorStop(.5,'rgba(255,226,164,0.34)');sheen.addColorStop(1,'rgba(255,226,164,0)');
      ctx.fillStyle=sheen;ctx.fillRect(BX,BY,BW,BH);
      ctx.restore();
    }
  }

  function tick(dt){
    let anim=false;
    for(const p of pieces){
      if(p.flash>0){p.flash=Math.max(0,p.flash-dt*2.4);anim=true;}
      if(p.returning){
        p.x+=(p.hx-p.x)*Math.min(1,dt*12);
        p.y+=(p.hy-p.y)*Math.min(1,dt*12);
        p.rot+=(p.hRot-p.rot)*Math.min(1,dt*12);
        if(Math.hypot(p.x-p.hx,p.y-p.hy)<.6){p.x=p.hx;p.y=p.hy;p.rot=p.hRot;p.returning=false;}
        anim=true;
      }
    }
    if(finished&&winTimer>0){
      winTimer=Math.max(0,winTimer-dt);anim=true;
      if(winTimer===0)onWin();
    }
    const done=pieces.filter(p=>p.locked).length;
    meter.value=done;
    if(dirty||anim){draw();dirty=false;}
  }

  accessibility();draw();
  return {
    root,tick,
    setLocale(value){lang=value;accessibility();dirty=true;},
    snapshot:()=>({
      placed:pieces.filter(p=>p.locked).length,total:TOTAL,
      pieces:pieces.map(p=>({
        id:p.id,locked:p.locked,
        u:(p.x+CW*.5)/W,v:(p.y+CH*.5)/H,
        tu:(p.tx+CW*.5)/W,tv:(p.ty+CH*.5)/H
      }))
    }),
    dispose(){}
  };
}

function mirrorTool(state,onWin,onBrush,onSnap,locale,photoURL){
  const W=520,H=340;
  // Inner glass area inside ornate wooden theatre vanity frame
  const GX=76,GY=26,GW=368,GH=288;
  const WIPE_TARGET=.72;
  const root=elem('div','tool-frame'),canvas=elem('canvas','work-surface puzzle');
  canvas.id='mirror-surface';canvas.width=W;canvas.height=H;canvas.tabIndex=0;
  const ctx=canvas.getContext('2d');
  const meter=elem('progress','progress');meter.max=1;root.append(canvas,meter);

  // Soft silvered antique-mirror reflection layer derived from our real backstage rehearsal artwork
  const reflBuf=elem('canvas','');reflBuf.width=GW;reflBuf.height=GH;
  const rCtx=reflBuf.getContext('2d');
  let hasReflImg=false;
  const reflImg=new Image();
  reflImg.onload=()=>{
    rCtx.save();
    // Flip horizontally like a real dressing-room mirror & focus softly on the Stage Manager + dark velvet curtains
    rCtx.translate(GW,0);rCtx.scale(-1,1);
    rCtx.filter='blur(2.2px) contrast(1.06) sepia(0.28)';
    const sx=reflImg.width*.06,sy=reflImg.height*.12,sw=reflImg.width*.72,sh=sw*(GH/GW);
    rCtx.drawImage(reflImg,sx,sy,sw,Math.min(reflImg.height-sy,sh),0,0,GW,GH);
    rCtx.restore();
    // Silvered antique mirror vignette & cool-amber glass tint
    const vig=rCtx.createRadialGradient(GW*.48,GH*.46,GW*.15,GW*.5,GH*.5,GW*.68);
    vig.addColorStop(0,'rgba(220,196,158,0.06)');vig.addColorStop(.68,'rgba(24,22,28,0.42)');vig.addColorStop(1,'rgba(10,11,16,0.82)');
    rCtx.fillStyle=vig;rCtx.fillRect(0,0,GW,GH);
    hasReflImg=true;dirty=true;
  };
  if(photoURL)reflImg.src=photoURL;

  // 8 Hollywood vanity bulbs along left & right frame; 4 alternate bulbs are loose and need a tap to light up!
  const bulbPos=[
    {x:38,y:58,need:true,bi:0},{x:38,y:132,need:false},{x:38,y:208,need:true,bi:1},{x:38,y:282,need:false},
    {x:482,y:58,need:false},{x:482,y:132,need:true,bi:2},{x:482,y:208,need:false},{x:482,y:282,need:true,bi:3},
  ];
  const isBulbLit=b=>!b.need||state.bulbs[b.bi];

  // Offscreen smooth feathered dust & fog layer covering ONLY the glass (zero blocky grid artifacts!)
  const dustCanvas=elem('canvas','');dustCanvas.width=GW;dustCanvas.height=GH;
  const dCtx=dustCanvas.getContext('2d');
  const rng=seeded(47);
  const dg=dCtx.createLinearGradient(0,0,GW,GH);
  dg.addColorStop(0,'rgba(126,116,102,0.95)');dg.addColorStop(.5,'rgba(104,95,84,0.94)');dg.addColorStop(1,'rgba(88,80,72,0.96)');
  dCtx.fillStyle=dg;dCtx.fillRect(0,0,GW,GH);
  for(let i=0;i<3600;i++){
    dCtx.fillStyle=rng()>.48?'rgba(196,180,154,0.16)':'rgba(62,54,46,0.22)';
    dCtx.fillRect(rng()*GW,rng()*GH,.6+rng()*2.6,.6+rng()*2.6);
  }
  // Delicate dusty diagonal cobweb/smudge streaks across old dressing glass
  for(let i=0;i<18;i++){
    dCtx.strokeStyle='rgba(222,204,176,0.14)';dCtx.lineWidth=.8+rng()*1.4;
    const y=rng()*GH;dCtx.beginPath();dCtx.moveTo(rng()*GW*.3,y);dCtx.lineTo(GW*.5+rng()*GW*.5,y+(rng()-.5)*28);dCtx.stroke();
  }
  // Replay any previously wiped cells if player closed & reopened the mirror panel
  const eraseSoft=(u,v,rad=34)=>{
    const x=u*GW,y=v*GH;
    dCtx.save();
    dCtx.globalCompositeOperation='destination-out';
    const g=dCtx.createRadialGradient(x,y,rad*.22,x,y,rad);
    g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(.65,'rgba(0,0,0,0.72)');g.addColorStop(1,'rgba(0,0,0,0)');
    dCtx.fillStyle=g;dCtx.beginPath();dCtx.arc(x,y,rad,0,Math.PI*2);dCtx.fill();
    dCtx.restore();
  };
  for(let i=0;i<state.cells.length;i++){
    if(state.cells[i]>=.99)eraseSoft((i%GRID_X+.5)/GRID_X,(Math.floor(i/GRID_X)+.5)/GRID_Y,20);
  }

  // Painted backstage reflection inside the dressing mirror (re-rendered smoothly as bulbs ignite!)
  function drawReflection(litFrac,nowT){
    ctx.save();
    ctx.beginPath();ctx.rect(GX,GY,GW,GH);ctx.clip();
    // Deep mirror glass base (warms up dramatically as bulbs turn on)
    const g=ctx.createRadialGradient(GX+GW*.5,GY+GH*.42,18,GX+GW*.5,GY+GH*.48,GW*.72);
    g.addColorStop(0,`rgba(${Math.round(58+litFrac*68)},${Math.round(48+litFrac*50)},${Math.round(42+litFrac*30)},1)`);
    g.addColorStop(.55,`rgba(${Math.round(28+litFrac*30)},${Math.round(26+litFrac*24)},${Math.round(32+litFrac*16)},1)`);
    g.addColorStop(1,'#0d0e15');
    ctx.fillStyle=g;ctx.fillRect(GX,GY,GW,GH);

    // Soft real backstage mirror reflection (fades smoothly from dim silver shadow into warm tungsten clarity as bulbs light up!)
    if(hasReflImg){
      ctx.save();
      ctx.globalAlpha=.34+litFrac*.54;
      ctx.drawImage(reflBuf,GX,GY);
      ctx.restore();
    }

    // Subtle reflected antique velvet edges & warm dressing-room depth glow
    for(const side of [0,1]){
      const sx=side===0?GX:GX+GW-42;
      const cg=ctx.createLinearGradient(sx,GY,sx+42,GY);
      cg.addColorStop(0,side===0?'rgba(42,10,14,0.78)':'rgba(42,10,14,0)');
      cg.addColorStop(1,side===0?'rgba(42,10,14,0)':'rgba(42,10,14,0.78)');
      ctx.fillStyle=cg;ctx.fillRect(sx,GY,42,GH);
    }

    // Subtle vintage silvered-mirror warm glass bloom from the vanity bulbs
    const warmBloom=ctx.createRadialGradient(GX+GW*.5,GY+GH*.42,14,GX+GW*.5,GY+GH*.5,GW*.62);
    warmBloom.addColorStop(0,`rgba(255,214,148,${.04+litFrac*.14})`);
    warmBloom.addColorStop(1,'rgba(255,180,100,0)');
    ctx.fillStyle=warmBloom;ctx.fillRect(GX,GY,GW,GH);

    // Handwritten clue card taped onto lower-right corner of the mirror with a real strip of BLUE SPIKE TAPE!
    ctx.save();
    ctx.translate(GX+GW-88,GY+GH-78);ctx.rotate(-.055);
    ctx.shadowColor='rgba(0,0,0,0.62)';ctx.shadowBlur=10;ctx.shadowOffsetY=3;
    ctx.fillStyle=`rgb(${Math.round(182+litFrac*46)},${Math.round(166+litFrac*42)},${Math.round(134+litFrac*34)})`;
    ctx.fillRect(-48,-33,96,66);
    ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.strokeStyle='rgba(92,72,50,0.42)';ctx.lineWidth=1;ctx.strokeRect(-44,-29,88,58);
    // Strip of authentic blue theatrical spike tape holding the note to the glass!
    ctx.save();
    ctx.translate(0,-31);ctx.rotate(.07);
    ctx.fillStyle=`rgba(76,116,178,${.75+litFrac*.22})`;
    ctx.fillRect(-20,-7,40,13);
    ctx.strokeStyle='rgba(154,186,232,0.35)';ctx.lineWidth=.8;ctx.strokeRect(-20,-7,40,13);
    ctx.restore();
    ctx.fillStyle='#2a2018';ctx.textAlign='center';
    ctx.font=lang==='zh'?'600 13px "Noto Serif SC",serif':'600 12px Georgia,serif';
    ctx.fillText(lang==='zh'?'蓝胶带':'BLUE TAPE',0,-2);
    ctx.font='italic 11px Georgia,serif';
    ctx.fillText(lang==='zh'?'—— W.':'— W.',0,17);
    ctx.restore();

    // Diagonal antique glass reflection streak
    const streak=ctx.createLinearGradient(GX,GY,GX+GW,GY+GH);
    streak.addColorStop(0,'rgba(255,244,218,0)');streak.addColorStop(.45,`rgba(255,238,200,${.04+litFrac*.06})`);
    streak.addColorStop(.52,'rgba(255,244,218,0)');
    ctx.fillStyle=streak;ctx.fillRect(GX,GY,GW,GH);

    // Draw remaining smooth feathered dust layer on top of the mirror glass
    ctx.drawImage(dustCanvas,GX,GY);

    // Subtle golden bevel inner rim
    ctx.strokeStyle=`rgba(218,182,120,${.32+litFrac*.38})`;ctx.lineWidth=2;ctx.strokeRect(GX+1,GY+1,GW-2,GH-2);

    // Celebratory glass shimmer sweep on win
    if(finished&&winTimer>0){
      const p=1-winTimer/.72,sx=GX-60+p*(GW+120);
      const sheen=ctx.createLinearGradient(sx-50,GY,sx+50,GY+GH);
      sheen.addColorStop(0,'rgba(255,236,184,0)');sheen.addColorStop(.5,'rgba(255,236,184,0.38)');sheen.addColorStop(1,'rgba(255,236,184,0)');
      ctx.fillStyle=sheen;ctx.fillRect(GX,GY,GW,GH);
    }
    ctx.restore();
  }

  let held=false,prev=null,pointerPt=null,elapsed=0,lastNoise=0,dirty=true,finished=false,winTimer=0,lang=locale;
  const sparkles=[];

  function wipeProgress(){
    let n=0;for(const v of state.cells)if(v>=.99)n++;
    return n/state.cells.length;
  }
  function litCount(){return state.bulbs.filter(Boolean).length;}
  function accessibility(){
    canvas.setAttribute('aria-label',phrase('mirrorHint',lang));
    meter.setAttribute('aria-label',lang==='zh'?'镜面清理与亮灯进度':'Mirror lighting and cleaning progress');
  }
  const toCanvas=e=>{
    const r=canvas.getBoundingClientRect();
    return [(e.clientX-r.left)*(W/r.width),(e.clientY-r.top)*(H/r.height)];
  };
  function spawnSparkles(x,y,count=5){
    for(let i=0;i<count;i++)sparkles.push({x:x+(Math.random()-.5)*22,y:y+(Math.random()-.5)*22,vx:(Math.random()-.5)*18,vy:-10-Math.random()*22,life:1});
  }
  function scrub(a,b){
    const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/8));
    let touched=false;
    for(let i=0;i<=steps;i++){
      const cx=a[0]+(b[0]-a[0])*i/steps,cy=a[1]+(b[1]-a[1])*i/steps;
      if(cx<GX-12||cx>GX+GW+12||cy<GY-12||cy>GY+GH+12)continue;
      const u=clip((cx-GX)/GW),v=clip((cy-GY)/GH);
      brush(state.cells,u,v,.115,GH/GW,Infinity);
      eraseSoft(u,v,36);
      touched=true;
    }
    if(touched){
      if(elapsed-lastNoise>.06){lastNoise=elapsed;onBrush?.();spawnSparkles(b[0],b[1],2);}
      dirty=true;
    }
  }

  canvas.addEventListener('pointerdown',e=>{
    if(finished)return;
    const pt=toCanvas(e);pointerPt=pt;
    // Check if user tapped one of the 4 loose vanity bulbs along the frame!
    for(const b of bulbPos){
      if(b.need&&!state.bulbs[b.bi]&&Math.hypot(pt[0]-b.x,pt[1]-b.y)<=26){
        state.bulbs[b.bi]=true;
        onSnap?.();
        spawnSparkles(b.x,b.y,9);
        dirty=true;return;
      }
    }
    held=true;prev=pt;canvas.setPointerCapture(e.pointerId);
    scrub(pt,pt);
  });
  canvas.addEventListener('pointermove',e=>{
    const pt=toCanvas(e);pointerPt=pt;
    if(held&&!finished){scrub(prev??pt,pt);prev=pt;}
    // Show pointer cursor over clickable unlit bulbs, grab/wipe over mirror glass
    const overBulb=bulbPos.some(b=>b.need&&!state.bulbs[b.bi]&&Math.hypot(pt[0]-b.x,pt[1]-b.y)<=26);
    canvas.style.cursor=overBulb?'pointer':held?'grabbing':'crosshair';
  });
  const release=()=>{held=false;prev=null;};
  canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointercancel',release);

  function draw(){
    const lit=litCount(),litFrac=lit/4;
    // Ornate antique mahogany wooden vanity mirror frame
    const fg=ctx.createLinearGradient(0,0,W,H);
    fg.addColorStop(0,'#3b2619');fg.addColorStop(.5,'#271810');fg.addColorStop(1,'#1c110c');
    ctx.fillStyle=fg;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='rgba(204,166,108,0.48)';ctx.lineWidth=2;ctx.strokeRect(5,5,W-10,H-10);
    ctx.strokeStyle='rgba(120,86,52,0.55)';ctx.lineWidth=1;ctx.strokeRect(GX-5,GY-5,GW+10,GH+10);

    // Draw backstage reflection + smooth remaining dust
    drawReflection(litFrac,elapsed);

    // Draw all 8 Hollywood vanity bulbs along left & right frame
    for(const b of bulbPos){
      const on=isBulbLit(b);
      // Brass socket ring
      ctx.fillStyle='#5c4529';ctx.beginPath();ctx.arc(b.x,b.y,15,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#b89056';ctx.lineWidth=1.5;ctx.stroke();
      if(on){
        const halo=ctx.createRadialGradient(b.x,b.y,4,b.x,b.y,40);
        halo.addColorStop(0,'rgba(255,222,158,0.62)');halo.addColorStop(.5,'rgba(255,178,94,0.22)');halo.addColorStop(1,'rgba(255,160,80,0)');
        ctx.fillStyle=halo;ctx.beginPath();ctx.arc(b.x,b.y,40,0,Math.PI*2);ctx.fill();
        const bg=ctx.createRadialGradient(b.x-3,b.y-3,2,b.x,b.y,12);
        bg.addColorStop(0,'#fff8e4');bg.addColorStop(.65,'#ffd288');bg.addColorStop(1,'#c88438');
        ctx.fillStyle=bg;ctx.beginPath();ctx.arc(b.x,b.y,11.5,0,Math.PI*2);ctx.fill();
      }else{
        // Loose unlit bulb: gentle pulsing golden invite ring so player knows to click it!
        const pulse=.45+.55*Math.sin(elapsed*4.2+b.bi*1.4);
        ctx.strokeStyle=`rgba(246,204,132,${.28+pulse*.52})`;ctx.lineWidth=1.8;
        ctx.beginPath();ctx.arc(b.x,b.y,18+pulse*3.5,0,Math.PI*2);ctx.stroke();
        ctx.fillStyle='#4a3e34';ctx.beginPath();ctx.arc(b.x,b.y,11,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=`rgba(255,204,132,${.18+pulse*.24})`;ctx.beginPath();ctx.arc(b.x,b.y,6,0,Math.PI*2);ctx.fill();
      }
    }

    // Floating polish & bulb sparks
    for(const sp of sparkles){
      ctx.fillStyle=`rgba(255,228,168,${sp.life*.9})`;
      ctx.beginPath();ctx.arc(sp.x,sp.y,2.2*sp.life+.6,0,Math.PI*2);ctx.fill();
    }

    // Clean dual status bar along bottom wooden frame rim
    const wp=Math.min(100,Math.round((wipeProgress()/WIPE_TARGET)*100));
    ctx.fillStyle='rgba(230,206,166,0.78)';ctx.font='10px "Plex Mono",monospace';ctx.textAlign='center';
    const statusText=lang==='zh'
      ?`灯泡 ${lit}/4  ·  镜面擦拭 ${wp}%`
      :`BULBS ${lit}/4  ·  GLASS ${wp}%`;
    ctx.fillText(statusText,W*.5,H-8);
  }

  function tick(dt){
    elapsed+=dt;
    let anim=litCount()<4; // subtle pulse on unlit bulbs
    for(let i=sparkles.length-1;i>=0;i--){
      const sp=sparkles[i];sp.x+=sp.vx*dt;sp.y+=sp.vy*dt;sp.life-=dt*2.2;
      if(sp.life<=0)sparkles.splice(i,1);
      anim=true;
    }
    const wp=wipeProgress(),lit=litCount();
    meter.value=Math.min(1,(Math.min(1,wp/WIPE_TARGET))*.65+(lit/4)*.35);
    if(!finished&&wp>=WIPE_TARGET&&lit===4){finished=true;winTimer=.72;anim=true;}
    if(finished&&winTimer>0){
      winTimer=Math.max(0,winTimer-dt);anim=true;
      if(winTimer===0)onWin();
    }
    if(dirty||anim){draw();dirty=false;}
  }

  accessibility();draw();
  return {
    root,tick,
    setLocale(value){lang=value;accessibility();dirty=true;},
    snapshot:()=>({
      wipe:wipeProgress(),wipeTarget:WIPE_TARGET,bulbsLit:litCount(),bulbsTotal:4,
      unlitBulbs:bulbPos.filter(b=>b.need&&!state.bulbs[b.bi]).map(b=>({bi:b.bi,u:b.x/W,v:b.y/H})),
      glass:{u0:GX/W,v0:GY/H,u1:(GX+GW)/W,v1:(GY+GH)/H}
    }),
    dispose(){}
  };
}

export function createMemoryTool(kind,data,{onWin,onTune,onBrush,onSnap,locale,photoURL}){
  if(kind==='radio')return radioTool(data.radio,onWin,onTune,locale);
  if(kind==='photo')return photoPuzzleTool(data.photo,onWin,onSnap??onBrush,locale,photoURL);
  return mirrorTool(data.mirror,onWin,onBrush,onSnap??onBrush,locale,photoURL);
}
