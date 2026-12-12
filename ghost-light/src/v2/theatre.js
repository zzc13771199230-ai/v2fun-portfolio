import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { box, fitModel, surface } from '../room.js';
import { label, paint, photograph, plaster, radial, seeded, sky, wood as woodGrain } from '../art.js';
import { makeLantern,makeStand,vignette } from '../scene.js';
import { buildDesk,deskCookie } from './desk.js';
import { movePerformer } from './marks.js';

const Y=new THREE.Vector3(0,1,0);
export const HAND_CORD_CLEARANCE=.086;
export const PHOTO_URL=new URL('../../assets/backstage_photo.jpg',import.meta.url).href;
const SKY_URL=new URL('../../assets/stage_backdrop.jpg',import.meta.url).href;
export const STATIONS=[
  {id:'mirror',pos:[-5.0,1.29,-.60],approach:[-3.94,-.60],camera:[-3.87,1.58,-.60],aim:[-4.95,1.29,-.60],fov:42,photo:0},
  {id:'radio',pos:[4.79,.85,1.60],approach:[3.73,1.44],camera:[3.77,1.26,1.29],aim:[4.76,.74,1.60],fov:40,photo:1},
  {id:'photo',pos:[5.42,1.60,-1.8],approach:[4.37,-1.8],camera:[4.07,1.62,-1.8],aim:[5.41,1.60,-1.8],fov:33,photo:2}
];
function plane(parent,w,h,x,y,z,mat,ry=0){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=ry;parent.add(m);return m;
}
function floor(parent,w,d,x,z,mat){const p=plane(parent,w,d,x,.001,z,mat);p.rotation.x=-Math.PI/2;p.receiveShadow=true;return p;}
function localTexture(url,fallback,onready){
  new THREE.TextureLoader().load(url,map=>{map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;onready(map);},undefined,()=>{});
  fallback.anisotropy=4;return fallback;
}
function stamp(parent,text,w,h,x,y,z,yaw=0,ink='#362A20',paper=null){
  return plane(parent,w,h,x,y,z,new THREE.MeshBasicMaterial({map:label(text,{paper,ink,face:'Georgia',size:52}),transparent:true,depthWrite:false}),yaw);
}
function point(parent,g,mat,x,y,z){
  const m=new THREE.Mesh(g,mat);m.position.set(x,y,z);parent.add(m);return m;
}
function prop(parent,object,dimensions,xyz,yaw,fallback){
  const group=new THREE.Group();group.position.set(...xyz);group.rotation.y=yaw;parent.add(group);
  const wrapped=object?fitModel(object,dimensions):null;if(wrapped)group.add(wrapped);else fallback?.(group);
  return group;
}
function halo(parent,map,color,scale,opacity,x,y,z,fog=true){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map,color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,fog}));
  s.position.set(x,y,z);s.scale.setScalar(scale);parent.add(s);return s;
}
function floorGlow(parent,map,color,radius,opacity,x,z){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),new THREE.MeshBasicMaterial({map,color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending}));
  m.rotation.x=-Math.PI/2;m.position.set(x,.006,z);parent.add(m);return m;
}
// Silk lantern paper: deep crimson skin, a warm core where the flame sits, bamboo hoops and struts.
function lanternPaper(){
  return paint(256,256,(ctx,w,h)=>{
    const rand=seeded(77);
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#6E120E');g.addColorStop(.2,'#A81F18');g.addColorStop(.5,'#D43A20');g.addColorStop(.8,'#A81F18');g.addColorStop(1,'#64100C');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    const core=ctx.createRadialGradient(w/2,h*.52,3,w/2,h*.52,w*.42);
    core.addColorStop(0,'#FF9A4A88');core.addColorStop(.55,'#F0642A33');core.addColorStop(1,'#F0642A00');
    ctx.fillStyle=core;ctx.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){ctx.fillStyle=rand()>.5?'#FFE9C21c':'#3A0A0614';ctx.fillRect(rand()*w,rand()*h,1+rand()*5,1);}
    ctx.strokeStyle='#3A0C0899';ctx.lineWidth=3;
    for(const y of [.2,.4,.6,.8]){ctx.beginPath();ctx.moveTo(0,y*h);ctx.lineTo(w,y*h);ctx.stroke();}
    ctx.lineWidth=2;
    for(let i=0;i<8;i++){const x=(i+.5)*w/8;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
  });
}
// Volumetric beam: bright at the window (v=1), feathered across, dissolving toward the floor.
function beamTexture(){
  return paint(64,256,(ctx,w,h)=>{
    const img=ctx.createImageData(w,h),d=img.data;
    // Canvas row 0 is the window end (v=1): brightest there, dissolving toward the floor.
    // Alpha fades to exactly zero on every edge so the sheet never shows a quad border.
    for(let y=0;y<h;y++){
      const t=y/(h-1),along=Math.pow(1-t,1.3)*Math.min(1,.55+t*7)*Math.min(1,(1-t)*9);
      for(let x=0;x<w;x++){
        const u=(x/(w-1))*2-1,a=Math.max(0,Math.exp(-u*u*3.6)*(1-Math.abs(u)**3)*along),i=(y*w+x)*4;
        d[i]=d[i+1]=d[i+2]=255;d[i+3]=Math.round(255*a);
      }
    }
    ctx.putImageData(img,0,0);
  });
}
// Slanted volumetric moonlight from the high left window, with stardust suspended in it.
function moonShaft(scene,low,glow){
  const from=new THREE.Vector3(-5.43,3.42,.5),to=new THREE.Vector3(-2.15,.004,1.15);
  const dir=to.clone().sub(from),len=dir.length();dir.normalize();
  const rig=new THREE.Group();rig.name='Moonlight shaft';rig.position.copy(from);
  rig.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),dir);scene.add(rig);
  // Opaque alpha mask (white, alpha = intensity): additive blending must not read
  // the colour channel, or the feathered border would show as a dark quad edge.
  const map=beamTexture(),sheets=[];
  for(let i=0;i<(low?2:3);i++){
    const mat=new THREE.MeshBasicMaterial({map,color:0x8FA9E6,transparent:true,opacity:.10,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,fog:false});
    const sheet=new THREE.Mesh(beamGeometry(len,.40,1.02),mat);sheet.rotation.y=i*Math.PI/3+.35;sheet.renderOrder=3;rig.add(sheet);sheets.push(sheet);
  }
  const pool=floorGlow(scene,glow,0x7E9BE0,1.75,.30,to.x,to.z);
  const n=low?26:64,rng=seeded(1912),pos=new Float32Array(n*3),seed=[];
  for(let i=0;i<n;i++){const t=.06+rng()*.86,w=.34+t*.60;seed.push([(rng()-.5)*w,(rng()-.5)*w,-t*len,rng()*6.28,.25+rng()*.55]);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  const motes=new THREE.Points(geo,new THREE.PointsMaterial({size:.026,map:glow,color:0xBFD2FF,transparent:true,opacity:.62,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
  motes.frustumCulled=false;rig.add(motes);
  return t=>{
    for(let i=0;i<n;i++){
      const [x,z,y,phase,rate]=seed[i],j=i*3;
      pos[j]=x+Math.sin(t*rate+phase)*.05;pos[j+1]=y+Math.sin(t*rate*.6+phase)*.09;pos[j+2]=z+Math.cos(t*rate+phase)*.05;
    }
    geo.attributes.position.needsUpdate=true;
    const breathe=.5+.5*Math.sin(t*.31);
    sheets.forEach((s,i)=>{s.material.opacity=(i===0?.13:.085)*(.88+.12*breathe);});
    pool.material.opacity=.24+.06*breathe;
  };
}
function beamGeometry(len,near,far){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-near,0,0, near,0,0, far,-len,0, -far,-len,0],3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,1, 1,1, 1,0, 0,0],2));
  g.setIndex([0,1,2,0,2,3]);
  return g;
}
// Soft feathered ring for the draggable stand, replacing the hard polygon edge.
function ringTexture(){
  return paint(256,256,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(128,128,74,128,128,128);
    g.addColorStop(0,'#FFFFFF00');g.addColorStop(.66,'#FFFFFF00');g.addColorStop(.84,'#FFFFFFd0');g.addColorStop(.92,'#FFFFFF60');g.addColorStop(1,'#FFFFFF00');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
}
// Cloth spike tape: woven white with frayed ends and scuffed edges (tinted by the material colour).
function tapeTexture(){
  return paint(128,32,(ctx,w,h)=>{
    const rand=seeded(19);
    ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,w,h);
    for(let i=0;i<300;i++){ctx.fillStyle=rand()>.5?'#00000022':'#FFFFFF00';ctx.fillRect(rand()*w,rand()*h,1+rand()*4,1);}
    ctx.globalCompositeOperation='destination-out';
    for(let i=0;i<28;i++){ctx.fillStyle='#000000cc';ctx.fillRect(rand()<.5?rand()*4:w-2-rand()*4,rand()*h,2+rand()*3,1+rand()*2);}
    for(let i=0;i<70;i++){ctx.fillStyle='#00000070';ctx.fillRect(rand()*w,rand()<.5?0:h-1,2+rand()*6,1);}
    ctx.globalCompositeOperation='source-over';
  });
}
// Feathered frame for the painted backdrop. Rows are tuned to the band the
// stage camera actually sees (y 0-4.5 m of a 15.6 m cloth): dark at the sides
// and top, a band of golden mist at the horizon, black below the boards.
function veilTexture(){
  return paint(512,512,(ctx,w,h)=>{
    const side=ctx.createLinearGradient(0,0,w,0);
    side.addColorStop(0,'#07080Eee');side.addColorStop(.10,'#07080E99');side.addColorStop(.21,'#07080E00');
    side.addColorStop(.79,'#07080E00');side.addColorStop(.90,'#07080E99');side.addColorStop(1,'#07080Eee');
    ctx.fillStyle=side;ctx.fillRect(0,0,w,h);
    const top=ctx.createLinearGradient(0,h*.40,0,h*.53);
    top.addColorStop(0,'#07080Eee');top.addColorStop(.55,'#07080E88');top.addColorStop(1,'#07080E00');
    ctx.fillStyle=top;ctx.fillRect(0,h*.40,w,h*.13);
    const mist=ctx.createLinearGradient(0,h*.70,0,h*.80);
    mist.addColorStop(0,'#FFB86600');mist.addColorStop(.55,'#FFB86648');mist.addColorStop(1,'#FFB86600');
    ctx.fillStyle=mist;ctx.fillRect(0,h*.70,w,h*.10);
    const foot=ctx.createLinearGradient(0,h*.775,0,h*.86);
    foot.addColorStop(0,'#07080E00');foot.addColorStop(1,'#07080Ef5');
    ctx.fillStyle=foot;ctx.fillRect(0,h*.775,w,h*.225);
  });
}
// Stage boards dissolving into the dark upstage, so the cloth has no hard floor line.
function fadeTexture(){
  return paint(64,128,(ctx,w,h)=>{
    // Row 0 is the upstage end (v=1): opaque there, clear where it meets the boards.
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#07080Efc');g.addColorStop(.55,'#07080Eaa');g.addColorStop(1,'#07080E00');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
}
let tapeMap=null;
function tape(parent,mark){
  const group=new THREE.Group();group.name=`Spike tape ${mark.id}`;group.position.copy(mark.floor).y=.007;parent.add(group);
  const shade=mark.kind==='blue'?0x6E8FC8:mark.kind==='child'?0xD2B25A:0xD8D2C4;
  tapeMap??=tapeTexture();
  const material=new THREE.MeshBasicMaterial({color:shade,map:tapeMap,transparent:true,opacity:mark.kind==='child'?.70:.61,depthWrite:false,toneMapped:false});
  for(const rot of [-.77,.72]){
    const piece=plane(group,mark.kind==='child'?.28:.21,.027,0,0,0,material);
    piece.rotation.set(-Math.PI/2,0,rot);
  }
  const word=stamp(group,mark.id,mark.kind==='child'?.33:.22,.14,.118,.003,.115,0,mark.kind==='blue'?'#97A9D2':mark.kind==='child'?'#E8C67D':'#D8D2C4');
  word.rotation.x=-Math.PI/2;word.material.toneMapped=false;
  const proxy=new THREE.Mesh(new THREE.SphereGeometry(.25,8,6),new THREE.MeshBasicMaterial({visible:false}));
  proxy.position.y=.05;proxy.userData.id=mark.id;group.add(proxy);return {group,proxy,material};
}
function hangingRig(scene,low,glow){
  const assembly=[], paper=lanternPaper();
  const red=surface(0xffffff,{map:paper,emissive:0xFF4A22,emissiveMap:paper,emissiveIntensity:1.72,roughness:.92});
  const black=surface(0x2D2225,{roughness:.78});
  for(const [i,x] of [-3.5,-1.1,2.8,-2.8,1.3,3.9].entries()){
    const z=i<3?-1.62:1.38, group=new THREE.Group();group.position.set(x,3.72,z);scene.add(group);
    box(group,.009,.24,.009,0,-.112,0,black,false);
    // The flame behind the silk: a tight hot core plus a wide crimson breath.
    halo(group,glow,0xFFB060,.30,.95,0,-.40,0);
    halo(group,glow,0xFF3A22,i===1?1.34:1.12,i===1?.72:.56,0,-.398,.013);
    const outline=[new THREE.Vector2(.01,-.20),new THREE.Vector2(.084,-.18),new THREE.Vector2(.137,-.115),new THREE.Vector2(.163,-.028),new THREE.Vector2(.169,.056),new THREE.Vector2(.14,.148),new THREE.Vector2(.083,.176),new THREE.Vector2(.01,.187)];
    point(group,new THREE.LatheGeometry(outline,24),red,0,-.398,0);
    for(const y of [-.59,-.226])point(group,new THREE.CylinderGeometry(.092,.091,.021,20),black,0,y,0);
    const rib=surface(0x5A1A14,{emissive:0x7E1C14,emissiveIntensity:.34,roughness:1});
    for(const y of [-.495,-.414,-.343]){const torus=point(group,new THREE.TorusGeometry(.151,.0036,5,28),rib,0,y,0);torus.rotation.x=Math.PI/2;}
    for(const xx of [-.020,0,.020])box(group,.006,.13,.006,xx,-.659,0,red,false);
    if(!low&&(i===1||i===4)){const light=new THREE.PointLight(0xFF5A36,1.1,3.8,2);light.position.y=-.41;group.add(light);}
    // Crimson lantern light spilling onto the boards and the nearest timber post.
    // Kept restrained: an over-bright floor pool turns magenta under the moonlight.
    floorGlow(scene,glow,0xD8401E,1.85,.35,x,z);
    halo(scene,glow,0xCC3418,2.2,.17,x,3.05,z);
    assembly.push(group);
  }
  const lens=new THREE.MeshBasicMaterial({color:new THREE.Color(0xFF9A3C).multiplyScalar(1.64)});
  for(const [x,z] of [[-4,-1.5],[4,-1.5],[-4,1.5],[4,1.5]]){
    const grip=new THREE.Group();grip.position.set(x,3.55,z);scene.add(grip);grip.rotation.x=z>0?-.5:.4;
    point(grip,new THREE.CylinderGeometry(.081,.103,.194,16),black,0,0,0);
    point(grip,new THREE.CylinderGeometry(.098,.10,.013,16),lens,0,-.102,0);
  }
  return (t,reduced)=>{if(!reduced) assembly.forEach((g,i)=>{g.rotation.z=Math.sin(t*1.9+i*.95)*.028;});};
}
function fireflies(parent,sprite,low){
  const n=low?60:120,rng=seeded(4401),arr=new Float32Array(n*3),color=new Float32Array(n*3),source=[];
  for(let i=0;i<n;i++)source.push([(rng()-.5)*10,.27+rng()*3.75,-.38+(rng()-.5)*8.6,rng()*6.28,1.2+rng()*1.9]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(arr,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(color,3).setUsage(THREE.DynamicDrawUsage));
  const cloud=new THREE.Points(g,new THREE.PointsMaterial({size:.033,map:sprite,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.74}));
  cloud.frustumCulled=false;parent.add(cloud);
  return t=>{
    for(let i=0;i<n;i++){
      const [x,y,z,phase,rate]=source[i],j=i*3;
      arr[j]=x+Math.sin(t*.45+phase)*.23;arr[j+1]=y+Math.sin(t*.75+phase)*.13;arr[j+2]=z+Math.cos(t*.35+phase*2)*.24;
      const a=.20+Math.max(0,Math.sin(t*rate+phase))**2*.77;
      color[j]=a;color[j+1]=a*.76;color[j+2]=a*.42;
    }
    g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
  };
}
export function buildTheatre({host,rig,blocking,models,low,reduced}){
  const renderer=new THREE.WebGLRenderer({antialias:!low,powerPreference:low?'low-power':'high-performance'});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.88;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=!low;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x0A0F1E);scene.fog=new THREE.FogExp2(0x0C1324,.050);
  const camera=new THREE.PerspectiveCamera(55,1,.038,85);
  const pmrem=new THREE.PMREMGenerator(renderer),studio=new RoomEnvironment();
  const env=pmrem.fromScene(studio,.035,.1,100);studio.dispose();pmrem.dispose();scene.environment=env.texture;scene.environmentIntensity=.086;
  const composer=low?null:new EffectComposer(renderer),bloom=composer?new UnrealBloomPass(new THREE.Vector2(1,1),.30,.56,.85):null;
  const film=composer?new ShaderPass(vignette):null;
  if(composer){composer.addPass(new RenderPass(scene,camera));composer.addPass(bloom);composer.addPass(film);composer.addPass(new OutputPass());}
  const wood=surface(0xc1caff,{map:woodGrain(41,26),roughness:.68});
  const wall=surface(0xa5bdea,{map:plaster(),roughness:.95});
  const plank=surface(0x8498d3,{map:woodGrain(11,15),roughness:.90});
  const timber=surface(0x737990,{map:woodGrain(8,6),roughness:.89});
  const dark=surface(0x352c2b,{roughness:.82});
  const brass=surface(0xb2915b,{roughness:.48,metalness:.78});
  const rayon=surface(0x5a1418,{roughness:1,side:THREE.DoubleSide});
  const deck=new THREE.Group();scene.add(deck);
  floor(deck,11,9,0,0,wood);
  const stageFloor=surface(0xa08b89,{map:woodGrain(13,23),roughness:.50,fog:false});
  floor(deck,9,7.57,0,-8.28,stageFloor);
  function sidewall(x,y,z,w,h,d){
    box(deck,w,Math.min(1.08,h),d,x,y-h*.5+Math.min(1.08,h)*.5,z,plank,false);
    if(h>1.08)box(deck,w,h-1.08,d,x,y+.54,z,wall,false);
  }
  sidewall(-5.56,2.25,0,.12,4.5,9.12);sidewall(5.56,2.25,0,.12,4.5,9.12);
  sidewall(0,2.25,4.54,11.19,4.5,.12);
  for(const x of [-4,4])sidewall(x,2.25,-4.51,3.0,4.5,.12);
  box(deck,5.12,.50,.145,0,4.25,-4.50,wall,false);
  box(deck,11.12,.10,9.16,0,4.55,0,timber,false);
  const fixed=[{x:-3.80,z:3.30,radius:.77},{x:-5,z:-.60,radius:.58},{x:4.8,z:1.60,radius:.58},{x:3.9,z:2.70,radius:.36},
    {x:-2.6,z:-3.40,radius:.48},{x:2.64,z:-3.61,radius:.40},{x:-4.60,z:1.47,radius:.40},{x:4.54,z:-3.71,radius:.43}];
  for(const z of [-3,0,3]){
    for(const sign of [-1,1]){
      // Recess the desk-side (z=3) and vanity-mirror-side (z=0) left piers into
      // the wall bay so neither splits the desk still life nor sweeps a dark
      // slab across the player's view while moving near the dressing mirror.
      const x=z===3&&sign<0?-5.03:z===0&&sign<0?-5.18:sign*3.50;
      const pz=z===0&&sign<0?-1.75:z;
      box(deck,.35,4.22,.35,x,2.11,pz,timber);box(deck,.46,.115,.46,x,.057,pz,plank);
      box(deck,.44,.128,.44,x,4.08,pz,timber);fixed.push({x,z:pz,radius:.235});
    }
    box(deck,10.95,.30,.35,0,4.25,z,timber,false);
  }
  for(const z of [-1.50,1.50])box(deck,9.15,.042,.042,0,3.74,z,dark,false);
  const window=plane(deck,1.20,.80,-5.487,3.42,.5,new THREE.MeshBasicMaterial({color:0x526587,opacity:.67,transparent:true,depthWrite:false}),Math.PI/2);
  for(const j of [-.44,0,.44])box(deck,.036,.82,.033,-5.462,3.42,.5+j,timber,false);
  box(deck,.041,.038,1.23,-5.462,3.42,.50,timber,false);

  const leafs=[];
  for(const s of [-1,1]){
    const hinge=new THREE.Group();hinge.position.set(s*2.49,.008,-4.55);deck.add(hinge);
    const leaf=new THREE.Group();leaf.position.x=-s*.057;hinge.add(leaf);
    const x=-s*1.207;
    box(leaf,2.414,3.965,.077,x,1.983,0,wall);
    box(leaf,2.414,1.076,.024,x,.54,.051,plank);
    box(leaf,2.414,.031,.031,x,1.083,.063,timber,false);
    box(leaf,2.411,3.951,.012,x,1.98,-.050,surface(0xa3957e,{roughness:1}));
    for(const xx of [0,x,x*2])box(leaf,.069,3.95,.036,xx,1.981,-.066,timber,false);
    for(const yy of [.06,1.03,2.04,3.06,3.93])box(leaf,2.415,.057,.038,x,yy,-.068,timber,false);
    stamp(leaf,`PROP. OF THE LYRIC — FLAT ${s<0?7:8}`,1.25,.17,x,2.60,-.09,Math.PI);
    leafs.push({s,hinge});
  }

  const glow=radial(),updateLanterns=hangingRig(scene,low,glow),dust=fireflies(scene,glow,low),moonlight=moonShaft(scene,low,glow);
  // Pre-lit memory stations: each keeps a faint, unmistakable warm pool so the
  // eye is drawn to it before any task is solved.
  const beacons=[
    halo(scene,glow,0xFFC98A,.22,.22,-5.0,1.88,-.60),
    halo(scene,glow,0xFFC98A,.18,.14,-4.92,1.35,-.60),
    floorGlow(scene,glow,0xFFB070,.68,.20,-4.52,-.60),
    halo(scene,glow,0xFFB45E,.40,.46,4.66,.76,1.60),
    halo(scene,glow,0xFFC98A,.26,.40,4.76,.93,1.60),
    floorGlow(scene,glow,0xFFB070,.66,.17,4.30,1.60),
    halo(scene,glow,0xFFD29A,.52,.42,5.36,2.02,-1.80),
    halo(scene,glow,0xFFC98A,.34,.22,5.30,1.60,-1.80),
    floorGlow(scene,glow,0xFFB070,.70,.16,4.92,-1.80),
  ];
  const stationGlow=(memory)=>{
    beacons[0].material.opacity=memory[0]?.08:.22;beacons[1].material.opacity=memory[0]?.06:.14;beacons[2].material.opacity=memory[0]?.08:.20;
    beacons[3].material.opacity=memory[1]?.12:.46;beacons[4].material.opacity=memory[1]?.12:.40;beacons[5].material.opacity=memory[1]?.06:.17;
    beacons[6].material.opacity=memory[2]?.12:.42;beacons[7].material.opacity=memory[2]?.10:.22;beacons[8].material.opacity=memory[2]?.06:.16;
  };
  const photoArt=localTexture(PHOTO_URL,photograph(),map=>{
    photoMat.map=map; photoMat.emissiveMap=map;photoMat.needsUpdate=true;
  });
  const photoMat=surface(0xffffff,{map:photoArt,emissiveMap:photoArt,emissive:0xB98959,emissiveIntensity:.11,roughness:.95});
  box(deck,.05,.67,.53,5.467,1.60,-1.80,timber);
  plane(deck,.478,.61,5.431,1.60,-1.80,photoMat,-Math.PI/2);
  box(deck,.14,.056,.31,5.336,1.97,-1.80,brass,false);
  stamp(deck,'LYRIC THEATRE • OCTOBER 1989',.51,.089,5.413,1.167,-1.8,-Math.PI/2,'#B4A089');

  const mirror=prop(deck,models.mirror,{height:1.81,width:1.03,depth:.55},[-5.0,0,-.6],Math.PI/2,g=>{
    box(g,.90,.72,.39,0,.36,0,timber);box(g,.77,1.13,.058,0,1.26,-.16,plank);box(g,.68,.95,.018,0,1.28,-.119,surface(0x5b615f,{metalness:.62,roughness:.4}));
  });
  // The vanity's mirror glass is a dark metallic surface: under the hall's dim
  // environment it renders as a black rectangle that flickers in and out as the
  // player turns. Give it a soft studio reflection plus a faint warm self-colour
  // so it always reads as a lit dressing mirror, never as a black frame.
  mirror.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.material)){
      if('envMapIntensity' in m)m.envMapIntensity=1.25;
      if(m.emissive&&m.map){m.emissiveMap=m.map;m.emissive.set(0x7A6650);m.emissiveIntensity=.16;m.needsUpdate=true;}
    }
  });
  const bulbs=[];
  if(models.mirror){
    // Real V2Fun vanity_mirror.glb already has its own framed bulbs: nestle
    // delicate additive warm glow halos onto its frame instead of floating spheres.
    for(let i=0;i<8;i++){
      const s=halo(mirror,glow,0xFFC58A,.095,.10,i<4?-.235:.235,1.03+i%4*.185,.02);
      bulbs.push(s);
    }
  }else{
    for(let i=0;i<8;i++){
      const m=new THREE.MeshBasicMaterial({color:0x88674a});
      const p=point(mirror,new THREE.SphereGeometry(.033,12,9),m,i<4?-.415:.415,.95+i%4*.244,.189);bulbs.push(p);
    }
  }
  const standTrunk=prop(deck,models.trunk,{height:.537,width:.95,depth:.64},[4.8,0,1.6],-Math.PI/2,g=>{
    box(g,.89,.51,.58,0,.255,0,timber);box(g,.923,.05,.605,0,.51,0,plank);
    for(const x of [-.28,.28])box(g,.085,.061,.02,x,.41,.298,brass,false);
  });
  const radio=prop(deck,models.radio,{height:.267,width:.50,depth:.30},[4.80,.537,1.60],-Math.PI/2,g=>{
    box(g,.44,.252,.271,0,.126,0,plank);box(g,.27,.154,.012,-.042,.11,.14,dark,false);box(g,.081,.126,.012,.164,.13,.141,brass,false);
  });
  const radioFace=new THREE.MeshBasicMaterial({color:0xe7a862,map:label('LYRIC FM   88 — 108',{paper:'#4D3222',ink:'#FFE4AB',face:'monospace',size:48}),transparent:true,opacity:.91});
  plane(radio,.338,.049,0,.159,.156,radioFace);
  const radioNeedle=box(radio,.0045,.039,.004,0,.16,.159,new THREE.MeshBasicMaterial({color:0xffd392}),false);
  prop(deck,models.chair,{height:.98,width:.70,depth:.75},[3.90,0,2.70],-2.2,g=>{
    box(g,.62,.365,.60,0,.235,0,rayon);box(g,.62,.62,.16,0,.655,-.249,rayon);
    for(const s of [-1,1])box(g,.13,.34,.58,s*.25,.453,0,rayon);
  });
  prop(deck,models.desk,{height:1.05,width:1.14,depth:.68},[-2.60,0,-3.41],.50,g=>box(g,.94,.72,.48,0,.36,0,plank));
  for(const [i,[x,z]] of [[2.64,-3.61],[-4.60,1.47],[4.54,-3.71]].entries()){
    const group=new THREE.Group();group.position.set(x,0,z);group.rotation.y=i*.21-.13;deck.add(group);
    for(const [j,size] of [.49,.37].entries()){
      const y=j?.49:0;box(group,size,size,size,.08*j,y+size*.5,0,surface(0x83694c,{roughness:.97}));
      stamp(group,j?'LYRIC / FINAL':'ACT II • ARCHIVE',size*.91,.12,.08*j,y+size*.52,size*.5+.002,0,'#3c2b24');
    }
  }
  const cueCard=stamp(mirror,'BLUE TAPE\nW.',.211,.167,.272,1.05,.221,0,'#393125','#C5B492');cueCard.visible=false;
  const desk=buildDesk(deck,models,{wood,brass,timber},photoArt,glow);

  const stageSet=new THREE.Group();stageSet.name='The Lyric main stage';scene.add(stageSet);
  const velvet=surface(0x6e151d,{roughness:.82,metalness:.06,emissive:0x2b070b,emissiveIntensity:.55,side:THREE.DoubleSide,fog:false});
  const goldTrim=surface(0xd6ad60,{roughness:.34,metalness:.76,emissive:0x4a3412,emissiveIntensity:.35,fog:false});
  const iron=surface(0x232026,{roughness:.60,metalness:.68,fog:false});

  // Sculpted pleated crimson velvet wing curtains (stage legs) framing left & right edges cleanly
  for(const s of [-1,1])for(const [idx,z] of [-6.10,-8.65,-11.45,-14.60].entries()){
    const w=1.78+idx*.12,h=4.75+idx*.18;
    const g=new THREE.PlaneGeometry(w,h,26,6),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i);
      p.setZ(i,Math.sin(x*19+idx)*.115+Math.cos(y*1.2)*.035+(Math.abs(x)*.10));
    }
    g.computeVertexNormals();
    const curtain=new THREE.Mesh(g,velvet);
    curtain.rotation.y=.18*s;
    curtain.position.set(s*(4.28+idx*.36),h*.5,z);
    stageSet.add(curtain);
    // Subtle gold edge cord along inner hem of each velvet wing curtain
    const hem=box(stageSet,.032,h,.032,s*(4.28+idx*.36-w*.46),h*.5,z+.05,goldTrim,false);
    hem.rotation.y=.18*s;
  }

  // Draped crimson velvet overhead stage teasers (valances) with antique gold fringe — center view stays wide open!
  const setBeams=[];
  for(const [idx,z] of [-5.85,-9.60,-13.60].entries()){
    const span=8.8+idx*1.5,y=4.45+idx*.28;
    const vg=new THREE.PlaneGeometry(span,.86,32,4),vp=vg.attributes.position;
    for(let i=0;i<vp.count;i++){
      const x=vp.getX(i),yy=vp.getY(i);
      vp.setZ(i,Math.sin(x*12+idx)*.075);
      if(yy<0)vp.setY(i,yy-Math.abs(Math.sin(x*1.1))*.14);
    }
    vg.computeVertexNormals();
    const valance=new THREE.Mesh(vg,velvet);valance.position.set(0,y,z);stageSet.add(valance);
    box(stageSet,span,.042,.042,0,y-.48,z+.04,goldTrim,false);
    // Overhead dark-iron theatrical lighting batten + warm Fresnel stage cans with soft feathered lens halos (no hard cone polygons!)
    box(stageSet,span,.055,.055,0,y-.62,z+.22,iron,false);
    for(const lx of [-2.6,0,2.6]){
      const can=new THREE.Mesh(new THREE.CylinderGeometry(.068,.092,.19,14),iron);
      can.position.set(lx*(1+idx*.15),y-.72,z+.22);can.rotation.x=-.35;stageSet.add(can);
      const lensHalo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xffd494,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
      lensHalo.position.set(lx*(1+idx*.15),y-.81,z+.18);lensHalo.scale.setScalar(.75+idx*.12);stageSet.add(lensHalo);
      setBeams.push(lensHalo.material);
    }
  }

  // Expansive unobstructed painted twilight-sea theatrical cyclorama backdrop,
  // feathered into the stage by a dark veil and a rising band of golden mist.
  // The painted twilight sea is graded to a warm dusk: its raw teal-blue sky
  // would otherwise dominate the finale with cold cyan pixels.
  const skyTint=new THREE.Color(1.0,.80,.62);
  const farSky=new THREE.MeshBasicMaterial({map:sky(),color:0x9a9191,fog:false});
  plane(stageSet,30,15.6,0,4.6,-22.5,farSky);localTexture(SKY_URL,farSky.map,map=>{farSky.map.dispose();farSky.map=map;farSky.needsUpdate=true;});
  const veil=new THREE.MeshBasicMaterial({map:veilTexture(),transparent:true,depthWrite:false,fog:false,toneMapped:false});
  plane(stageSet,30.2,15.7,0,4.6,-22.42,veil);
  const floorFade=floor(stageSet,22,10.6,0,-17.3,new THREE.MeshBasicMaterial({map:fadeTexture(),transparent:true,depthWrite:false,fog:false,toneMapped:false}));
  floorFade.position.y=.004;
  const haze=floorGlow(stageSet,glow,0xFFB46A,6.4,.20,0,-11.8);haze.scale.set(1.9,1,.72);haze.position.y=.012;
  const haze2=floorGlow(stageSet,glow,0xFFD08A,3.4,.16,0,-9.2);haze2.scale.set(1.7,1,.6);haze2.position.y=.014;
  // Far-house bokeh: warm out-of-focus balcony lamps beyond the footlights.
  const bokeh=seeded(808),house=[];
  for(let i=0;i<(low?10:22);i++){
    const lamp=halo(stageSet,glow,i%3?0xFFC27A:0xFFE0B0,.42+bokeh()*.5,.0,(bokeh()-.5)*9.2,1.05+bokeh()*2.5,-21.6-bokeh()*1.2,false);
    house.push({lamp,phase:bokeh()*6.28,base:.10+bokeh()*.12});
  }
  // Golden stardust rising through the deep stage.
  const riseN=low?70:170,risePos=new Float32Array(riseN*3),riseSeed=[],rr=seeded(2026);
  for(let i=0;i<riseN;i++)riseSeed.push([(rr()-.5)*11.5,rr()*5.6,-7.2-rr()*14.6,.10+rr()*.26,rr()*6.28,rr()]);
  const riseGeo=new THREE.BufferGeometry();riseGeo.setAttribute('position',new THREE.BufferAttribute(risePos,3).setUsage(THREE.DynamicDrawUsage));
  const riseMat=new THREE.PointsMaterial({size:.046,map:glow,color:0xFFD08A,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});
  const rising=new THREE.Points(riseGeo,riseMat);rising.frustumCulled=false;stageSet.add(rising);

  // Realistic antique-brass hooded theatre footlights along front & rear stage apron
  const footlights=[];
  for(const [row,z] of [-5.53,-11.25].entries())for(let i=0;i<12;i++){
    const x=-3.89+i*.71,m=new THREE.MeshBasicMaterial({color:0x554633});
    const hood=new THREE.Mesh(new THREE.CylinderGeometry(.088,.102,.12,14,1,true,0,Math.PI),brass);
    hood.rotation.set(0,Math.PI,Math.PI/2);hood.position.set(x,.062,z+.03);stageSet.add(hood);
    point(stageSet,new THREE.SphereGeometry(.052,12,8),m,x,.058,z);
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xffc37a,opacity:0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));
    halo.position.set(x,.072,z);halo.scale.setScalar(.36);stageSet.add(halo);
    footlights.push({m,halo,order:Math.abs(5.5-i)+row*2.7});
  }
  const path=[];
  for(let i=0;i<48;i++){
    const z=-3.31-i*.103,x=Math.sin(i*.51)*.28+.08;
    const mat=new THREE.SpriteMaterial({map:glow,color:0xf2c576,transparent:true,opacity:.27,depthWrite:false,blending:THREE.AdditiveBlending});
    const p=new THREE.Sprite(mat);p.position.set(x,.056+Math.cos(i*3)*.026,z);p.scale.setScalar(i%7===0?.16:.096);scene.add(p);path.push(p);
  }
  const markParts=new Map([...blocking.marks,blocking.child].map(m=>[m.id,tape(scene,m)]));
  const lantern=makeLantern(scene,models.lantern,brass,glow);
  movePerformer(rig,blocking.hall,blocking.cue1.anchor.t);
  const pinch=rig.grip.getWorldPosition(new THREE.Vector3());
  movePerformer(rig,blocking.stage,blocking.cue2.anchor.t);
  const receivingGrip=rig.grip.getWorldPosition(new THREE.Vector3());
  const tray=pinch.y-lantern.height-HAND_CORD_CLEARANCE;
  const pedestal=makeStand(scene,models.pedestal,{wallWood:plank,timber,brass},tray);
  pedestal.position.copy(blocking.initial.floor);
  const standProxy=new THREE.Mesh(new THREE.BoxGeometry(.47,tray+.11,.47),new THREE.MeshBasicMaterial({visible:false}));
  standProxy.position.y=tray*.5;pedestal.add(standProxy);
  const standHalo=new THREE.Mesh(new THREE.PlaneGeometry(.86,.86),new THREE.MeshBasicMaterial({map:glow,color:0xEEAA55,
    transparent:true,opacity:.23,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));
  standHalo.rotation.x=-Math.PI/2;standHalo.position.y=.004;pedestal.add(standHalo);
  // Feathered drag ring: a soft-edged gold halo instead of a hard polygon line.
  const standRing=new THREE.Mesh(new THREE.PlaneGeometry(.78,.78),new THREE.MeshBasicMaterial({map:ringTexture(),color:0xFFCD85,
    transparent:true,opacity:.49,depthWrite:false,toneMapped:false}));
  standRing.rotation.x=-Math.PI/2;standRing.position.y=.008;pedestal.add(standRing);
  scene.add(rig.root);

  const deskLightLevel=13;
  const deskLight=new THREE.SpotLight(0xffc58a,deskLightLevel,7,.64,.83,2);
  deskLight.position.set(-4.32,1.99,3.94);deskLight.target.position.set(-3.72,.759,3.26);
  deskLight.castShadow=!low;if(!low)deskLight.map=deskCookie();deskLight.shadow.mapSize.set(1024,1024);deskLight.shadow.normalBias=.026;deskLight.shadow.bias=-.00025;
  const hemi=new THREE.HemisphereLight(0x5878CC,0x1D2740,.47);
  // Cold moonlight rakes in through the left window: it rims the timber posts
  // and lays a blue sheen on the boards without flattening the dark stage.
  const moon=new THREE.DirectionalLight(0x7C97D8,1.05);moon.position.set(-5.4,3.5,.6);moon.target.position.set(-.6,0,-.4);
  const rim=new THREE.DirectionalLight(0x5F7AC4,.34);rim.position.set(-4.2,4.6,-3.6);rim.target.position.set(1.2,1.0,1.4);
  const pools=new THREE.PointLight(0xffb46b,3.1,4.1,2);pools.position.set(4.02,1.49,1.56);
  const memoryKey=new THREE.SpotLight(0xffe1b2,0,7.5,.58,.78,1.5);
  memoryKey.position.set(0,2.7,0);memoryKey.target.position.set(0,1.1,0);
  const hearth=!low?new THREE.PointLight(0xedd4a3,1.65,3.5,2):null;
  if(hearth){hearth.position.set(-4.58,1.98,-.60);scene.add(hearth);}
  scene.add(deskLight,deskLight.target,hemi,moon,moon.target,rim,rim.target,pools,memoryKey,memoryKey.target);
  const proxies=STATIONS.map(s=>{
    const proxy=new THREE.Mesh(new THREE.SphereGeometry(.46,10,8),new THREE.MeshBasicMaterial({visible:false}));
    proxy.position.set(...s.pos);proxy.userData.id=s.id;scene.add(proxy);return proxy;
  });
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),flat=new THREE.Plane(Y,0),temp=new THREE.Vector3();
  let opened=0,pastFinal=0,rate=0,power=false,mirrorAge=0,door=false,finished=false;
  function update(t,dt,state){
    const storyOpen=door?1:0;
    opened=THREE.MathUtils.clamp(opened+dt*(door?1:-1)/(reduced?2.05:4.0),0,1);
    const eased=.5-.5*Math.cos(Math.PI*opened);
    for(const {s,hinge} of leafs)hinge.rotation.y=-s*eased*THREE.MathUtils.degToRad(100);
    stageSet.visible=opened>.019;
    path.forEach((p,i)=>{p.visible=opened>.77&&!finished;p.material.opacity=(.22+.18*Math.sin(t*2-i*.31))*eased;});
    mirrorAge=state.memory[0]?mirrorAge+dt:0;
    bulbs.forEach((b,i)=>{
      const lit=mirrorAge>.08*Math.abs(3.5-i);
      if(b.isSprite)b.material.opacity=lit?.62:.14;
      else b.material.color.set(0xFFC58A).multiplyScalar(lit?1.8:.22);
    });
    cueCard.visible=state.memory[0];photoMat.emissiveIntensity=state.memory[2]?.25:.10;
    stationGlow(state.memory);
    radioNeedle.position.x=THREE.MathUtils.lerp(-.144,.145,(rate-88)/20);
    const hallView=state.act===1&&!state.inspect;
    // Midnight-blue fill everywhere except the warm desk: the hall keeps its
    // contrast but never collapses to dead black.
    const fill=state.desk?.47:hallView?2.6:state.act===2?2.1:1.35;
    hemi.intensity=THREE.MathUtils.damp(hemi.intensity,fill,3.4,dt);
    moon.intensity=THREE.MathUtils.damp(moon.intensity,state.desk?.35:hallView?2.1:1.5,3.4,dt);
    rim.intensity=THREE.MathUtils.damp(rim.intensity,state.desk?0:hallView?.95:.66,3.4,dt);
    if(state.act===3&&!state.desk&&opened>.95){
      // Reuse the existing pool light in front/above the performer so his face and hands get warm stage key lighting.
      pools.color.setHex(0xFFC483);pools.position.set(.45,2.55,-6.95);pools.distance=9.2;
      pools.intensity=finished?8.1+Math.min(4.5,pastFinal*2.1):4.2;
    }else if(hallView){
      pools.position.set(-1.1,3.05,-1.62);pools.distance=4.1;
      pools.color.setHex(0xff986e);pools.intensity=12;
    }else{
      pools.position.set(state.inspect==='mirror'?-4.43:state.inspect==='photo'?4.93:4.05,1.47,state.inspect==='mirror'?-.60:state.inspect==='photo'?-1.80:1.59);
      pools.color.setHex(0xffb46b);pools.distance=4.1;
      pools.intensity=state.inspect==='mirror'?(state.memory[0]?4.3:1.5):state.inspect==='photo'?3.6:state.memory[1]?3.2:1.82;
    }
    deskLight.intensity=THREE.MathUtils.damp(deskLight.intensity,state.desk?deskLightLevel:7.6,3.4,dt);
    const showMarks=state.act===2||state.opening;
    for(const m of blocking.marks){const item=markParts.get(m.id);item.group.visible=showMarks;
      item.material.opacity=m===state.selected?.99:.77;}
    standHalo.visible=standRing.visible=state.dragEnabled;
    standHalo.material.opacity=state.dragging?.61:state.standHover?.42:.22+Math.sin(t*2.3)*.028;
    standRing.material.opacity=state.dragging?.95:state.standHover?.76:.48;
    markParts.get('kid').group.visible=opened>=.99;
    if(state.memorySpot){
      memoryKey.position.set(...state.memorySpot.pos);
      memoryKey.target.position.set(...state.memorySpot.target);
      memoryKey.intensity=THREE.MathUtils.damp(memoryKey.intensity,8.8,5,dt);
    }else{
      memoryKey.intensity=THREE.MathUtils.damp(memoryKey.intensity,0,6,dt);
    }
    const end=finished?(pastFinal+=dt):0;
    footlights.forEach(({m,halo,order})=>{
      const live=end>.091*order;
      m.color.set(live?0xFFD8A0:0x594735).multiplyScalar(live?1.79:1);halo.material.opacity=live?.56:0;
    });
    setBeams.forEach((m,i)=>{
      const revealGlow=opened>.7?(.32+.08*Math.sin(t*1.1+i)):0;
      m.opacity=finished?Math.min(.62,revealGlow+end*.14):revealGlow;
    });
    farSky.color.copy(skyTint).multiplyScalar(.62+Math.min(.38,end*.18));
    // The deep stage fills with rising gold as the doors open and the finale lands.
    const swell=THREE.MathUtils.smoothstep(opened,.35,1);
    for(let i=0;i<riseN;i++){
      const [x,y0,z,rate,phase,k]=riseSeed[i],j=i*3;
      risePos[j]=x+Math.sin(t*.3+phase)*.22;
      risePos[j+1]=((y0+t*rate*1.7)%5.9)+.06;
      risePos[j+2]=z+Math.cos(t*.24+phase)*.18;
    }
    riseGeo.attributes.position.needsUpdate=true;
    riseMat.opacity=(.20+Math.min(.34,end*.10))*swell;
    house.forEach(({lamp,phase,base},i)=>{lamp.material.opacity=base*(.7+.3*Math.sin(t*.6+phase))*swell*(finished?1+Math.min(.6,end*.2):1);});
    haze.material.opacity=(.13+.10*swell)*swell+Math.min(.10,end*.04);
    haze2.material.opacity=(.10+.08*swell)*swell+Math.min(.10,end*.04);
    moonlight(t);
    updateLanterns(t,reduced);dust(reduced?0:t);
    desk.update(t,dt);
    if(film){film.uniforms.opening.value=state.desk?0:Math.min(1,.24+end*.23);film.uniforms.grain.value=state.desk?.034:.024;film.uniforms.clock.value=reduced?0:Math.floor(t*10);bloom.threshold=state.desk?1.04:.84;bloom.strength=state.desk?.18:.29+Math.min(.23,end*.075);}
  }
  function resize(){
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight),ratio=Math.min(devicePixelRatio,low?1.18:1.4);
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    if(composer){composer.setPixelRatio(ratio);composer.setSize(w,h);}
  }
  function cast(x,y){const bounds=host.getBoundingClientRect();pointer.set(2*(x-bounds.left)/bounds.width-1,1-2*(y-bounds.top)/bounds.height);ray.setFromCamera(pointer,camera);}
  function pick(x,y,kind){
    cast(x,y);
    const targets=kind==='desk'?desk.proxies:kind==='marks'?blocking.marks.map(m=>markParts.get(m.id).proxy):kind==='kid'?[markParts.get('kid').proxy]:proxies;
    return ray.intersectObjects(targets,false)[0]?.object.userData.id;
  }
  function pickStand(x,y){
    cast(x,y);pedestal.updateMatrixWorld(true);
    return ray.intersectObject(standProxy,false).length>0;
  }
  function onFloor(x,y){cast(x,y);return ray.ray.intersectPlane(flat,new THREE.Vector3());}
  function project(point){
    const bounds=host.getBoundingClientRect();temp.copy(point).project(camera);
    return {x:bounds.left+(temp.x+1)*bounds.width*.5,y:bounds.top+(1-temp.y)*bounds.height*.5,visible:temp.z<1&&temp.z>-1&&Math.abs(temp.x)<.98&&Math.abs(temp.y)<.95};
  }
  function capture(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=288;
    const gl=renderer.domElement,m=Math.min(gl.width,gl.height),ctx=canvas.getContext('2d');
    ctx.filter='saturate(.76) contrast(1.04) brightness(1.08)';
    ctx.drawImage(gl,(gl.width-m)/2,(gl.height-m)/2,m,m,0,0,288,288);ctx.filter='none';
    ctx.globalCompositeOperation='multiply';ctx.fillStyle='#F3DEB8';ctx.globalAlpha=.21;ctx.fillRect(0,0,288,288);
    return canvas;
  }
  function open(on){door=on;}
  function finale(on){finished=on;if(!on)pastFinal=0;}
  function reset(){opened=0;door=false;finished=false;pastFinal=0;mirrorAge=0;rate=88;desk.finish(false);}
  function render(dt){if(composer)composer.render(dt);else renderer.render(scene,camera);}
  resize();
  return {scene,renderer,camera,desk,fixed,markParts,lantern,pedestal,tray,pinch,receivingGrip,glow,resize,pick,pickStand,onFloor,project,update,render,capture,open,finale,reset,
    setDial(value){rate=value;},get doorFactor(){return opened;},get passable(){return opened>=.99&&door;}};
}
