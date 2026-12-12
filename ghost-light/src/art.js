import * as THREE from 'three';

export function seeded(seed) {
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

export function paint(w,h,draw) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export const label=(text,{paper='#C4A989',ink='#32291F',face='Georgia',size=33}={})=>paint(512,256,(ctx,w,h)=>{
  if(paper){ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);}
  ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${size}px ${face}`;
  const lines=text.split('\n');
  lines.forEach((line,i)=>ctx.fillText(line,w/2,h/2+(i-(lines.length-1)/2)*(size+7),w-30));
});

export function wood(seed=4,plankCount=9) {
  return paint(1024,1024,(ctx,w,h)=>{
    const rand=seeded(seed), colors=['#634730','#5D412D','#704D34','#62422D','#76543A','#694A34'];
    const width=w/plankCount;
    ctx.fillStyle=colors[0];ctx.fillRect(0,0,w,h);
    for(let i=0;i<plankCount;i++){
      ctx.fillStyle=colors[Math.floor(rand()*colors.length)];ctx.fillRect(i*width+2,0,width-3,h);
      ctx.fillStyle='#35271D';ctx.fillRect(i*width,0,2,h);
      const grad=ctx.createLinearGradient(i*width,0,(i+1)*width,0);
      grad.addColorStop(0,'#E1A26931');grad.addColorStop(.20,'#00000000');grad.addColorStop(.8,'#20180C0A');grad.addColorStop(1,'#21160858');
      ctx.fillStyle=grad;ctx.fillRect(i*width,0,width,h);
      for(let j=0;j<56;j++){
        let x=(i+rand())*width,y=rand()*h,len=h*(.03+rand()*.46),bend=(rand()-.5)*12;
        ctx.strokeStyle=rand()>.55?'#D9B18220':'#26191127';ctx.lineWidth=.35+rand()*1.3;
        ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+bend,y+len*.26,x-bend,y+len*.76,x,y+len);ctx.stroke();
      }
      for(let j=0;j<2;j++){
        const x=(i+.28+rand()*.48)*width,y=rand()*h;
        ctx.strokeStyle='#3D281B59';ctx.lineWidth=1.7;
        for(let k=1;k<5;k++){ctx.beginPath();ctx.ellipse(x,y,k*2.3,k*5.0,.07,0,Math.PI*2);ctx.stroke();}
      }
      const splice=(i%3+1)*h/4;ctx.fillStyle='#32241882';ctx.fillRect(i*width,splice,width,2);
    }
    for(let i=0;i<4500;i++){
      const g=rand();ctx.fillStyle=g>.5?'#CEAA7E0D':'#21170F12';ctx.fillRect(rand()*w,rand()*h,1+rand()*2,1+rand()*7);
    }
  });
}

export function plaster() {
  return paint(512,512,(ctx,w,h)=>{
    const rand=seeded(130);ctx.fillStyle='#726353';ctx.fillRect(0,0,w,h);
    for(let i=0;i<1700;i++){
      ctx.fillStyle=rand()>.51?'#AA997E0A':'#3830240D';ctx.fillRect(rand()*w,rand()*h,2+rand()*11,2+rand()*9);
    }
    for(let i=0;i<38;i++){
      const x=rand()*w,y=rand()*h,r=10+rand()*65,gr=ctx.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,'#2D25201C');gr.addColorStop(1,'#2D252000');ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
  });
}

export function photograph() {
  return paint(360,470,(ctx,w,h)=>{
    const bg=ctx.createRadialGradient(190,200,20,180,240,300);
    bg.addColorStop(0,'#C5A27A');bg.addColorStop(1,'#593E2C');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#F5E0B493';ctx.lineWidth=12;ctx.strokeRect(10,10,w-20,h-20);
    ctx.strokeStyle='#3A2B22';ctx.fillStyle='#382B24';ctx.lineCap='round';ctx.lineJoin='round';
    ctx.lineWidth=25;ctx.beginPath();ctx.moveTo(112,366);ctx.lineTo(150,242);ctx.lineTo(185,212);ctx.lineTo(217,253);ctx.stroke();
    ctx.beginPath();ctx.ellipse(194,192,22,25,.3,0,7);ctx.fill();
    ctx.lineWidth=16;ctx.beginPath();ctx.moveTo(250,379);ctx.lineTo(254,307);ctx.lineTo(224,282);ctx.stroke();
    ctx.beginPath();ctx.arc(260,287,17,0,7);ctx.fill();
    ctx.fillStyle='#F6D7A0';ctx.beginPath();ctx.arc(222,263,10,0,7);ctx.fill();
    ctx.fillStyle='#2F251B';ctx.fillRect(218,269,8,11);
    const rand=seeded(70);
    for(let i=0;i<3600;i++){ctx.fillStyle=rand()>.5?'#E3C29728':'#49322221';ctx.fillRect(rand()*w,rand()*h,1+rand()*2,1+rand()*2);}
    ctx.font='italic 16px Georgia';ctx.fillStyle='#E8C5A7';ctx.fillText('LAST OUT — THE LYRIC',26,434);
  });
}

export function sky() {
  return paint(1024,512,(ctx,w,h)=>{
    const rand=seeded(522), gr=ctx.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'#0A1230');gr.addColorStop(.43,'#24315C');gr.addColorStop(.68,'#775243');gr.addColorStop(.740,'#E8A65A');gr.addColorStop(.765,'#B27A50');gr.addColorStop(.82,'#342820');gr.addColorStop(1,'#120E0C');
    ctx.fillStyle=gr;ctx.fillRect(0,0,w,h);
    for(let i=0;i<210;i++){
      ctx.fillStyle=i%9===0?'#F3E6CC79':'#E8E4D430';ctx.beginPath();ctx.arc(rand()*w,rand()*h*.65,rand()*1.35+.22,0,Math.PI*2);ctx.fill();
    }
    for(let i=0;i<26;i++){
      const x=rand()*w,y=(.6+rand()*.16)*h,gr=ctx.createRadialGradient(x,y,0,x,y,80+rand()*130);
      gr.addColorStop(0,'#FFE1A011');gr.addColorStop(1,'#FFF1D600');ctx.fillStyle=gr;ctx.fillRect(0,0,w,h);
    }
  });
}

export function flatScenery(index) {
  return paint(512,384,(ctx,w,h)=>{
    const rand=seeded(880+index*7), fade=1-index*.07;
    ctx.globalAlpha=fade;
    const ridge=(color,base,span)=>{
      ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,h);ctx.lineTo(0,base);
      for(let x=0;x<=w;x+=9){const side=Math.abs(x-w/2)/(w/2);ctx.lineTo(x,base-side**1.7*(span+rand()*25));}
      ctx.lineTo(w,h);ctx.closePath();ctx.fill();
    };
    if(index%3===0){
      ridge('#283041',h*.92,80);ridge('#192332',h*.985,36);
      ctx.fillStyle='#9A8D76';ctx.fillRect(w*.28,h*.91,w*.18,1);
    }else if(index%3===1){
      const tree=(x,y,s)=>{
        ctx.fillStyle='#222A31';ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x+s*.39,y);ctx.lineTo(x-s*.39,y);ctx.fill();
        ctx.fillRect(x-s*.03,y-s*.08,s*.06,s*.17);
      };
      for(let j=0;j<22;j++){
        const side=rand()>.5?1:-1, x=w*.5+side*(w*.22+rand()*w*.3);
        tree(x,h*.94,25+rand()*99);
      }
      ridge('#222B30',h*.97,23);
    }else{
      ctx.fillStyle='#D2AE79';ctx.beginPath();ctx.arc(w*.69,h*.31,22,0,7);ctx.fill();
      ctx.fillStyle='#2A2A32';for(let j=0;j<12;j++){
        const x=j*w/12,side=Math.abs(x-w/2)/(w/2),height=9+side*(13+rand()*81);
        ctx.fillRect(x,h-height,w/12-2,height);
      }
    }
  });
}

// Blind-tooled, lightly worn desk leather: pebbled grain, a gilt double rule
// inside the edge and rubbed corners where hands have rested for decades.
export function leather() {
  return paint(512,256,(ctx,w,h)=>{
    const rand=seeded(613);
    ctx.fillStyle='#4A2A1C';ctx.fillRect(0,0,w,h);
    for(let i=0;i<5200;i++){
      const g=rand();
      ctx.fillStyle=g>.62?'#7A4E3216':g>.3?'#1E0E0816':'#8C5A3A12';
      ctx.fillRect(rand()*w,rand()*h,1+rand()*2.2,1+rand()*2.2);
    }
    for(let i=0;i<240;i++){
      const x=rand()*w,y=rand()*h,l=5+rand()*16,a=(rand()-.5)*.9;
      ctx.strokeStyle=rand()>.5?'#1B0D0724':'#9B6A4820';ctx.lineWidth=.9;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);ctx.stroke();
    }
    // Rubbed, sun-faded wear band where the forearms rest.
    const wear=ctx.createLinearGradient(0,0,0,h);
    wear.addColorStop(0,'#00000000');wear.addColorStop(.72,'#00000000');wear.addColorStop(.9,'#B98A5A22');wear.addColorStop(1,'#2A150C66');
    ctx.fillStyle=wear;ctx.fillRect(0,0,w,h);
    const edge=ctx.createRadialGradient(w/2,h/2,w*.30,w/2,h/2,w*.62);
    edge.addColorStop(0,'#00000000');edge.addColorStop(1,'#14080455');
    ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#B08A4A7A';ctx.lineWidth=2;ctx.strokeRect(13,13,w-26,h-26);
    ctx.strokeStyle='#B08A4A3D';ctx.lineWidth=1;ctx.strokeRect(19,19,w-38,h-38);
  });
}

export function radial() {
  return paint(64,64,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    g.addColorStop(0,'#FFFFFF');g.addColorStop(.22,'#FFFFFFB0');g.addColorStop(1,'#FFFFFF00');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
}
