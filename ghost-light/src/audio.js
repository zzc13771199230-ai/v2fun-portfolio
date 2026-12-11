import { seeded } from './art.js';

const notes={d2:73.416,a2:110,d3:146.832,fs3:184.997,a3:220,cs4:277.183,d4:293.665,e4:329.628,fs4:369.994,a4:440,e5:659.255};

export function stageAudio(){
  let context=null,master,dry,wet,noise,hum,allowed=true,started=false,motif=false,step=0,next=0,radio=null;
  function gain(value){const g=context.createGain();g.gain.value=value;return g;}
  function tone(frequency,type,level,start,attack,release,{detune=0,lowpass=0}={}){
    const osc=context.createOscillator(),env=gain(.0001);
    osc.type=type;osc.frequency.value=frequency;osc.detune.value=detune;
    const at=context.currentTime+start;
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(level,at+attack);
    env.gain.exponentialRampToValueAtTime(.0001,at+attack+release);
    osc.connect(env);env.connect(dry);env.connect(wet);
    let filter;
    if(lowpass){filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=lowpass;osc.disconnect();osc.connect(filter).connect(env);}
    osc.start(at);osc.stop(at+attack+release+.02);
    osc.onended=()=>{osc.disconnect();env.disconnect();filter?.disconnect();};
  }
  function breath(level,duration,from,to,q=2){
    const src=context.createBufferSource(),env=gain(level),band=context.createBiquadFilter(),at=context.currentTime;
    src.buffer=noise;band.type='bandpass';band.Q.value=q;band.frequency.setValueAtTime(from,at);
    band.frequency.exponentialRampToValueAtTime(to,at+duration);
    env.gain.setValueAtTime(level,at);env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    src.connect(band).connect(env);env.connect(dry);env.connect(wet);src.start(at);src.stop(at+duration);
    src.onended=()=>{src.disconnect();band.disconnect();env.disconnect();};
  }
  function init(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return false;
    context=new Audio();
    master=gain(.65);dry=gain(.80);wet=gain(.22);
    const convolver=context.createConvolver(),compressor=context.createDynamicsCompressor();
    dry.connect(master);wet.connect(convolver).connect(master);master.connect(compressor).connect(context.destination);
    const len=Math.floor(context.sampleRate*2.9), rand=seeded(3120);
    const impulseBuffer=context.createBuffer(2,len,context.sampleRate);
    for(let ch=0;ch<2;ch++){
      const impulse=impulseBuffer.getChannelData(ch);
      for(let i=0;i<len;i++)impulse[i]=(rand()*2-1)*(1-i/len)**3.8;
    }
    convolver.buffer=impulseBuffer;
    noise=context.createBuffer(1,len,context.sampleRate);
    const data=noise.getChannelData(0);for(let i=0;i<len;i++)data[i]=rand()*2-1;
    const room=context.createBufferSource(),filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=235;
    room.buffer=noise;room.loop=true;room.connect(filter).connect(gain(.013)).connect(dry);room.start();
    hum=gain(.008);hum.connect(dry);
    for(const [freq,level] of [[100,1],[200,.44],[300,.20]]){
      const osc=context.createOscillator();osc.frequency.value=freq;osc.connect(gain(level)).connect(hum);osc.start();
    }
    return true;
  }
  function engage(){
    if(!allowed)return false;
    try{
      if(!context&&!init())return false;
      started=true;master.gain.setTargetAtTime(.65,context.currentTime,.035);
      context.resume().catch(()=>{});return true;
    }catch{return false;}
  }
  function toggle(){
    if(started&&allowed){allowed=false;master.gain.setTargetAtTime(.0001,context.currentTime,.035);return false;}
    allowed=true;return engage();
  }
  function endRadio(){
    if(!radio)return;
    const now=context.currentTime;
    for(const gain of radio.gains)gain.gain.setTargetAtTime(0,now,.027);
    for(const n of radio.sources)n.stop(now+.12);
    radio=null;
  }
  function tune(frequency){
    if(!context||!allowed)return;
    if(!radio){
      const hiss=context.createBufferSource(),bp=context.createBiquadFilter(),ng=gain(.0001),sg=gain(.0001);
      bp.type='bandpass';bp.frequency.value=2460;bp.Q.value=.71;
      hiss.buffer=noise;hiss.loop=true;hiss.connect(bp).connect(ng).connect(dry);hiss.start();
      const waves=[notes.d3,notes.fs3,notes.a3].map((hz,i)=>{
        const osc=context.createOscillator();osc.type=i?'sine':'triangle';osc.frequency.value=hz;osc.connect(gain(.28-i*.052)).connect(sg);osc.start();return osc;
      });
      sg.connect(wet);sg.connect(dry);radio={sources:[hiss,...waves],gains:[ng,sg]};
      hiss.onended=()=>{hiss.disconnect();bp.disconnect();ng.disconnect();};
      waves.at(-1).onended=()=>{for(const wave of waves)wave.disconnect();sg.disconnect();};
    }
    const delta=Math.abs(frequency-94.6),now=context.currentTime;
    radio.gains[0].gain.setTargetAtTime((.11*Math.min(1,delta/1.5)+.006),now,.056);
    radio.gains[1].gain.setTargetAtTime(.118*Math.max(0,1-delta/.83),now,.085);
  }
  function event(name){
    if(name==='reset'||name==='second'||name==='final')motif=false;
    if(name==='reveal'){motif=true;step=0;next=0;}
    if(!context||!allowed)return;
    switch(name){
      case 'place':breath(.058,.094,920,435,4);tone(notes.d2,'sine',.061,0,.01,.11);break;
      case 'step':case 'stageStep':breath(.031,.078,name==='step'?633:455,227,2);tone(notes.d2,'sine',.027,0,.009,.065);break;
      case 'wipe':breath(.024,.093,2135,1420,2);break;
      case 'kneel':breath(.044,.35,1173,299,3);break;
      case 'radio':tone(160,'sine',.043,0,.009,.038);breath(.041,.05,2040,807,4);break;
      case 'clock':tone(587.33,'sine',.081,0,.025,2.30);tone(880,'sine',.028,.08,.026,1.58);break;
      case 'needle':breath(.064,.86,3290,1670,2);motif=true;next=context.currentTime+.9;step=0;break;
      case 'miss':tone(notes.d2,'triangle',.088,0,.042,1.57);breath(.035,.60,1420,420,2);break;
      case 'contact':
        hum.gain.setTargetAtTime(.014,context.currentTime,.4);
        [notes.d4,notes.fs4,notes.a4,notes.e5].forEach((f,i)=>tone(f,'triangle',.038,i*.06,.036,2.45,{detune:i-2}));break;
      case 'reveal':breath(.045,2.35,245,155,5);break;
      case 'final':
        breath(.048,2.53,265,160,6);
        [notes.d2,notes.a2].forEach((f,i)=>tone(f,'sawtooth',.052,i*.11,2.7,3.31,{lowpass:630,detune:i*4-2}));
        [notes.d3,notes.fs3,notes.a3,notes.cs4].forEach((f,i)=>tone(f,'sine',.031,i*.11,3.6,3.07));break;
      case 'reset':hum.gain.setTargetAtTime(.008,context.currentTime,.4);break;
    }
  }
  function tick(){
    if(!context||!allowed||context.state!=='running'||!motif||context.currentTime<next)return;
    const f=[notes.d4,notes.a3,notes.fs4,notes.e4][step++%4];
    tone(f,'triangle',.035,.03,.022,1.7);next=context.currentTime+2.4;
  }
  return {engage,toggle,event,tick,tune,endRadio,visibility(hidden){
    if(!context)return;
    if(hidden)context.suspend().catch(()=>{});
    else if(started&&allowed)context.resume().catch(()=>{});
  }};
}
