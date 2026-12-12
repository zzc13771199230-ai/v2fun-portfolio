import { seeded } from './art.js';

const notes={
  g2:98.00,a2:110.00,b2:123.47,cs3:138.59,d3:146.83,e3:164.81,fs3:185.00,g3:196.00,a3:220.00,b3:246.94,
  cs4:277.18,d4:293.66,e4:329.63,fs4:369.99,g4:392.00,a4:440.00,b4:493.88,
  cs5:554.37,d5:587.33,e5:659.25,fs5:739.99,a5:880.00
};

// Serene Satie / twilight-memory progression: Dmaj9 -> Gmaj7 -> Dmaj9/F# -> A6sus4 -> Gmaj7 -> Bm7 -> Em9 -> Aadd9
const PROGRESSION=[
  {pad:[notes.d3,notes.a3,notes.fs4], arp:[notes.d4,notes.a4,notes.fs4,notes.e4,notes.a4,notes.d5]},
  {pad:[notes.g3,notes.b3,notes.fs4], arp:[notes.b3,notes.d4,notes.g4,notes.fs4,notes.d4,notes.b4]},
  {pad:[notes.fs3,notes.a3,notes.e4], arp:[notes.a3,notes.d4,notes.fs4,notes.a4,notes.e4,notes.fs4]},
  {pad:[notes.a2,notes.e3,notes.cs4], arp:[notes.e4,notes.a4,notes.b4,notes.a4,notes.e4,notes.cs5]},
  {pad:[notes.g3,notes.d4,notes.b4],  arp:[notes.g4,notes.b4,notes.d5,notes.a4,notes.fs4,notes.d4]},
  {pad:[notes.b2,notes.fs3,notes.d4], arp:[notes.d4,notes.fs4,notes.a4,notes.b4,notes.a4,notes.fs4]},
  {pad:[notes.e3,notes.b3,notes.g4],  arp:[notes.e4,notes.g4,notes.b4,notes.fs4,notes.e4,notes.d4]},
  {pad:[notes.a2,notes.e3,notes.b3],  arp:[notes.e4,notes.a4,notes.cs5,notes.b4,notes.a4,notes.e4]},
];

export function stageAudio(){
  let context=null,master,bgmBus,dry,wet,noise,allowed=true,started=false,radio=null;
  let bar=0,beat=0,nextNote=0,nextPad=0,climaxMode=false,foot=0;

  function gain(value){const g=context.createGain();g.gain.value=value;return g;}

  function tone(frequency,type,level,start,attack,release,{detune=0,lowpass=0,bus=null}={}){
    const osc=context.createOscillator(),env=gain(.0001);
    osc.type=type;osc.frequency.value=frequency;osc.detune.value=detune;
    const at=context.currentTime+start;
    env.gain.setValueAtTime(.0001,at);
    env.gain.exponentialRampToValueAtTime(Math.max(.0002,level),at+Math.max(.005,attack));
    env.gain.exponentialRampToValueAtTime(.0001,at+Math.max(.005,attack)+release);
    const target=bus||dry;
    let node=osc;
    let filter=null;
    if(lowpass){
      filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=lowpass;
      node.connect(filter);node=filter;
    }
    node.connect(env);env.connect(target);env.connect(wet);
    osc.start(at);osc.stop(at+attack+release+.05);
    osc.onended=()=>{osc.disconnect();env.disconnect();filter?.disconnect();};
  }

  // Warm felt-piano / celesta hybrid voice: gentle fundamental + soft 2nd harmonic
  function feltNote(freq,start=0,level=.046,release=3.1){
    tone(freq,'sine',level,start,.035,release,{lowpass:1700,bus:bgmBus});
    tone(freq*2,'sine',level*.16,start,.02,release*.55,{detune:3,lowpass:2200,bus:bgmBus});
  }

  // Soft sunlit pad chord breathing gently beneath the melody
  function softPad(freqs,dur=6.8,level=.015){
    freqs.forEach((f,i)=>{
      tone(f,'sine',level,0,1.9,dur,{detune:(i-1)*3.5,lowpass:950,bus:bgmBus});
    });
  }

  function breath(level,duration,from,to,q=2.2){
    const src=context.createBufferSource(),env=gain(level),band=context.createBiquadFilter(),at=context.currentTime;
    src.buffer=noise;band.type='bandpass';band.Q.value=q;band.frequency.setValueAtTime(from,at);
    band.frequency.exponentialRampToValueAtTime(to,at+duration);
    env.gain.setValueAtTime(level,at);env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    src.connect(band).connect(env);env.connect(dry);env.connect(wet);src.start(at);src.stop(at+duration);
    src.onended=()=>{src.disconnect();band.disconnect();env.disconnect();};
  }

  // One soft old-floorboard footfall: a muted low wooden thump with a whisper of
  // board creak. Deliberately quiet so walking never breaks the calm.
  function footstep(onStage){
    foot++;
    const heel=onStage?78:92,pitch=heel*(foot%2?.96:1.04);
    tone(pitch,'sine',onStage?.030:.026,0,.006,.085,{lowpass:320});
    tone(pitch*2.02,'sine',.0085,0,.004,.045,{lowpass:520});
    breath(onStage?.012:.0095,.052,onStage?430:560,onStage?230:300,1.8);
    if(foot%3===0)breath(.0045,.13,onStage?520:660,onStage?360:440,4.5);
  }

  function init(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return false;
    context=new Audio();
    master=gain(.70);dry=gain(.76);wet=gain(.34);bgmBus=gain(1);
    const convolver=context.createConvolver(),compressor=context.createDynamicsCompressor();
    bgmBus.connect(dry);dry.connect(master);wet.connect(convolver).connect(master);master.connect(compressor).connect(context.destination);

    // Lush warm hall reverb tail (3.2s smooth exponential decay)
    const len=Math.floor(context.sampleRate*3.2),rand=seeded(3120);
    const impulseBuffer=context.createBuffer(2,len,context.sampleRate);
    for(let ch=0;ch<2;ch++){
      const impulse=impulseBuffer.getChannelData(ch);
      for(let i=0;i<len;i++)impulse[i]=(rand()*2-1)*(1-i/len)**3.4;
    }
    convolver.buffer=impulseBuffer;

    // Soft filtered noise buffer used only for brush/footstep/radio static SFX (no oppressive drone!)
    noise=context.createBuffer(1,len,context.sampleRate);
    const data=noise.getChannelData(0);for(let i=0;i<len;i++)data[i]=rand()*2-1;
    nextNote=context.currentTime+.25;
    nextPad=context.currentTime+.10;
    return true;
  }

  function engage(){
    if(!allowed)return false;
    try{
      if(!context&&!init())return false;
      started=true;master.gain.setTargetAtTime(.70,context.currentTime,.06);
      context.resume().catch(()=>{});return true;
    }catch{return false;}
  }

  function toggle(){
    if(started&&allowed){allowed=false;master.gain.setTargetAtTime(.0001,context.currentTime,.06);return false;}
    allowed=true;return engage();
  }

  function endRadio(){
    if(!radio)return;
    const now=context.currentTime;
    for(const g of radio.gains)g.gain.setTargetAtTime(0,now,.04);
    for(const n of radio.sources)n.stop(now+.16);
    radio=null;
    if(bgmBus)bgmBus.gain.setTargetAtTime(1,now,.35);
  }

  function tune(frequency){
    if(!context||!allowed)return;
    const now=context.currentTime;
    if(bgmBus)bgmBus.gain.setTargetAtTime(.22,now,.25);
    if(!radio){
      const hiss=context.createBufferSource(),bp=context.createBiquadFilter(),ng=gain(.0001),sg=gain(.0001);
      // The static is a soft room-tone band, never a harsh hiss.
      bp.type='bandpass';bp.frequency.value=980;bp.Q.value=1.1;
      hiss.buffer=noise;hiss.loop=true;hiss.connect(bp).connect(ng).connect(dry);hiss.start();
      // Warm major-7th vintage radio broadcast chord
      const waves=[notes.d4,notes.fs4,notes.a4].map((hz,i)=>{
        const osc=context.createOscillator();osc.type='sine';osc.frequency.value=hz;
        osc.connect(gain(.22-i*.04)).connect(sg);osc.start();return osc;
      });
      // A gentle announcer-cadence voice that only blooms once the station locks.
      const voice=context.createOscillator(),vg=gain(.0001),vlp=context.createBiquadFilter();
      voice.type='triangle';voice.frequency.value=notes.d3;vlp.type='lowpass';vlp.frequency.value=420;
      voice.connect(vlp).connect(vg).connect(sg);voice.start();
      sg.connect(wet);sg.connect(dry);radio={sources:[hiss,...waves,voice],gains:[ng,sg,vg]};
      hiss.onended=()=>{hiss.disconnect();bp.disconnect();ng.disconnect();};
      waves.at(-1).onended=()=>{for(const wave of waves)wave.disconnect();voice.disconnect();vlp.disconnect();vg.disconnect();sg.disconnect();};
    }
    const delta=Math.abs(frequency-94.6);
    // Static falls away as the station arrives; the broadcast swells in slowly and warmly.
    radio.gains[0].gain.setTargetAtTime((.011*Math.min(1,delta/1.8)+.0006),now,.09);
    radio.gains[1].gain.setTargetAtTime(.068*Math.max(0,1-delta/.90),now,.16);
    radio.gains[2].gain.setTargetAtTime(delta<.16?.030:0,now,delta<.16?.55:.12);
  }

  function event(name){
    if(name==='reset')climaxMode=false;
    if(!context||!allowed)return;
    switch(name){
      case 'place':breath(.032,.075,860,460,3);tone(notes.d3,'sine',.036,0,.01,.14,{lowpass:900});break;
      case 'step':case 'stageStep':footstep(name==='stageStep');break;
      case 'paper':breath(.022,.105,1960,760,1.4);tone(notes.d3,'sine',.011,0,.011,.052);
        // A soft golden ripple as the torn edge settles into its place.
        tone(notes.a4,'sine',.018,.03,.012,.42,{lowpass:1800});tone(notes.e5,'sine',.009,.07,.02,.55,{lowpass:2400});break;
      case 'hinge':breath(.046,.055,2500,1320,3.2);tone(notes.a3,'sine',.023,0,.007,.16);
        // Delicate brass wind-chime when a mirror wing clicks flat.
        [notes.a5,notes.e5,notes.fs5].forEach((f,i)=>tone(f,'sine',.014-i*.003,.05+i*.075,.008,1.05,{lowpass:3200}));break;
      case 'kneel':breath(.026,.28,960,360,2.5);break;
      case 'radio':tone(notes.a4,'sine',.032,0,.015,.85);breath(.008,.04,1200,700,2.5);break;
      case 'clock':
        tone(notes.d5,'sine',.062,0,.02,2.6);tone(notes.a5,'sine',.024,.10,.02,1.9);break;
      case 'needle':
        breath(.025,.45,2600,1400,2);
        [notes.d4,notes.fs4,notes.a4,notes.d5].forEach((f,i)=>feltNote(f,i*.22,.042,3.4));
        break;
      case 'miss':
        // Gentle, forgiving muted wooden sigh (never harsh or ominous)
        tone(notes.e4,'sine',.038,0,.025,.85,{lowpass:950});
        tone(notes.d4,'sine',.030,.18,.03,1.05,{lowpass:850});
        break;
      case 'contact':
        [notes.d4,notes.fs4,notes.a4,notes.e5].forEach((f,i)=>feltNote(f,i*.09,.044,3.2));
        break;
      case 'reveal':
        breath(.024,1.6,520,260,3);
        [notes.d4,notes.a4,notes.d5,notes.fs5].forEach((f,i)=>feltNote(f,i*.18,.045,3.8));
        break;
      case 'final':
        climaxMode=true;
        softPad([notes.d3,notes.a3,notes.d4,notes.fs4,notes.a4],7.5,.020);
        [notes.d4,notes.fs4,notes.a4,notes.cs5,notes.d5,notes.e5,notes.fs5].forEach((f,i)=>feltNote(f,i*.24,.048,4.4));
        break;
      case 'reset':break;
    }
  }

  function tick(){
    if(!context||!allowed||context.state!=='running')return;
    const now=context.currentTime;
    const chord=PROGRESSION[bar%PROGRESSION.length];
    if(now>=nextPad){
      softPad(chord.pad,6.6,climaxMode?.018:.013);
      nextPad=now+6.9;
    }
    if(now>=nextNote){
      const freq=chord.arp[beat%chord.arp.length];
      // Subtle expressive velocity curve for peaceful breathing phrasing
      const vel=(beat===0?.044:beat===3?.038:.031)*(climaxMode?1.15:1);
      feltNote(freq,.02,vel,3.3);
      // Occasional delicate octave music-box sparkle on beat 4
      if(beat===4&&bar%2===0)feltNote(freq*2,.06,.016,2.8);
      beat++;
      if(beat>=chord.arp.length){beat=0;bar++;}
      nextNote=now+1.15;
    }
  }

  return {engage,toggle,event,tick,tune,endRadio,visibility(hidden){
    if(!context)return;
    if(hidden)context.suspend().catch(()=>{});
    else if(started&&allowed)context.resume().catch(()=>{});
  }};
}
