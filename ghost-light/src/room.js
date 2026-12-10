import * as THREE from 'three';
import { flatScenery, label, paint, photograph, plaster, seeded, sky, wood } from './art.js';

export const surface=(color,opts={})=>new THREE.MeshStandardMaterial({color,roughness:.84,envMapIntensity:.25,...opts});
export function box(parent,w,h,d,x,y,z,material,shadow=true) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z); mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function rect(parent,w,h,x,y,z,material,angle=0) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
  mesh.position.set(x,y,z);mesh.rotation.y=angle;parent.add(mesh);return mesh;
}

// Normalize only models intended for a floor/stand. Wall art and hand props
// retain their separate attachment transforms. All values are in scene metres.
export function fitModel(model,{height,width=Infinity,depth=Infinity}={}){
  const wrapper=new THREE.Group();wrapper.add(model);
  model.updateWorldMatrix(true,true);
  const bounds=new THREE.Box3().setFromObject(model,true), size=bounds.getSize(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<.001)return null;
  const cx=(bounds.min.x+bounds.max.x)*.5,cz=(bounds.min.z+bounds.max.z)*.5;
  const s=height/size.y,sx=Math.min(s,width/Math.max(.001,size.x)),sz=Math.min(s,depth/Math.max(.001,size.z));
  wrapper.scale.set(sx,s,sz);
  model.position.sub(new THREE.Vector3(cx,bounds.min.y,cz));
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    for(const material of [].concat(o.material))if('envMapIntensity' in material)material.envMapIntensity=.25;
  });
  return wrapper;
}

function sceneTexture(path,material,aspect){
  if(typeof path!=='string'||!path)return;
  const base=new URL('../',import.meta.url),url=new URL(path,base);
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
  new THREE.TextureLoader().load(url.href,loaded=>{
    loaded.colorSpace=THREE.SRGBColorSpace;loaded.anisotropy=4;
    if(aspect&&loaded.image){
      const imageAspect=loaded.image.width/loaded.image.height;
      if(imageAspect>aspect){loaded.repeat.x=aspect/imageAspect;loaded.offset.x=(1-loaded.repeat.x)*.5;}
      else{loaded.repeat.y=imageAspect/aspect;loaded.offset.y=(1-loaded.repeat.y)*.5;}
    }
    const previous=material.map;
    material.map=loaded;
    if (material.emissiveMap===previous) material.emissiveMap=loaded;
    previous?.dispose();material.needsUpdate=true;
  },undefined,()=>{});
}

export function buildRoom(scene,props,art={}){
  const room=new THREE.Group();room.name='The Lyric / rehearsal room';scene.add(room);
  // Neutralize the amber texture in unlit corners; the tungsten still warms
  // the same wood and plaster inside the beam. This also works without post FX.
  const floor=surface(0xc5d2ff,{map:wood(122,15),roughness:.64});
  const wallWood=surface(0x8499d9,{map:wood(25,7),roughness:.83});
  const wallPlaster=surface(0xa8c3f0,{map:plaster(),roughness:.94});
  const timber=surface(0x566187,{map:wood(8,4),roughness:.87});
  const trim=surface(0x5C4534,{roughness:.82});
  const dark=surface(0x272229,{roughness:.72});
  const brass=surface(0x987649,{roughness:.47,metalness:.64,envMapIntensity:.35});
  box(room,6.18,.15,5.14,0,-.075,0,timber);
  const deck=rect(room,6,5,0,.001,0,floor);deck.rotation.x=-Math.PI/2;deck.receiveShadow=true;
  // Open front and ceiling; the two outer walls and split rear wall frame the stage.
  for(const x of [-3.06,3.06]){
    box(room,.12,1.1,5,x,.55,0,wallWood,false);
    box(room,.12,2.1,5,x,2.15,0,wallPlaster,false);
    box(room,.055,.037,5.02,x-(Math.sign(x)*.075),1.1,0,trim,false);
    box(room,.052,.073,5.01,x-(Math.sign(x)*.071),.038,0,trim,false);
    box(room,.15,.085,.13,x,3.19,2.465,trim,false);
    box(room,.16,3.2,.11,x,1.6,2.495,timber,false);
  }
  for(const x of [-2.28,2.28]){
    box(room,1.56,1.1,.12,x,.55,-2.56,wallWood,false);
    box(room,1.56,2.1,.12,x,2.15,-2.56,wallPlaster,false);
    box(room,1.58,.032,.042,x,1.10,-2.484,trim,false);
  }
  box(room,3,.50,.12,0,2.95,-2.56,wallPlaster,false);
  for(const x of [-1.519,1.519])box(room,.064,2.74,.081,x,1.37,-2.487,timber,false);
  box(room,3.08,.055,.090,0,2.73,-2.485,timber,false);
  // Positive Three.js yaw sends the local +X leaf toward world -Z.
  const hinge=new THREE.Group();hinge.position.set(-1.5,.008,-2.54);hinge.name='Hinged scenic flat';room.add(hinge);
  const leaf=new THREE.Group();leaf.position.x=.052;hinge.add(leaf);
  const panelW=2.896;
  box(leaf,panelW,2.66,.072,panelW/2,1.337,0,wallPlaster);
  box(leaf,panelW,1.08,.025,panelW/2,.549,.042,wallWood);
  box(leaf,panelW,.032,.038,panelW/2,1.103,.05,trim);
  box(leaf,panelW-.02,2.65,.013,panelW/2,1.34,-.042,surface(0xa49a84,{roughness:.95}));
  for(const x of [.029,panelW-.028,panelW/2])box(leaf,.055,2.64,.035,x,1.34,-.065,timber);
  for(const y of [.048,.94,1.83,2.63])box(leaf,panelW,.056,.035,panelW/2,y,-.065,timber);
  rect(leaf,1.04,.26,panelW*.52,2.25,-.052,new THREE.MeshBasicMaterial({map:label('PROP. OF THE LYRIC — FLAT 7',{paper:null,ink:'#32291F',face:'monospace',size:27}),transparent:true,depthWrite:false}),Math.PI);
  for(const y of [.42,2.32])box(leaf,.145,.13,.025,.042,y,.062,brass,false);

  // Side walls: closed service door, faded playbill mark, and the family photo.
  box(room,.08,2.18,1.0,2.955,1.09,.63,timber);
  box(room,.025,2.005,.86,2.904,1.014,.63,wallWood);
  box(room,.05,.034,.94,2.889,2.055,.63,trim);
  box(room,.07,.065,.045,2.863,.96,.34,brass);
  rect(room,.60,.165,2.885,2.35,.64,surface(0xd9c9a9,{map:label('STAGE LEFT',{paper:'#BA9E6F',face:'monospace',size:55})}),-Math.PI/2);
  rect(room,.54,.73,2.993,1.85,-1.38,surface(0x988773,{roughness:.99}),-Math.PI/2);
  const photoFrame=surface(0x32251e,{roughness:.88});
  box(room,.049,.454,.355,-2.968,1.65,-.30,photoFrame,false);
  const photoMap=photograph();
  const photo=surface(0xffffff,{map:photoMap,roughness:.93,emissive:0xD9B897,emissiveMap:photoMap,emissiveIntensity:.14});
  rect(room,.298,.394,-2.937,1.65,-.30,photo,Math.PI/2);
  sceneTexture(art.photo,photo,.298/.394);
  const sheet=surface(0xcfc1a4,{map:label('FINAL REHEARSAL\nTONIGHT\nLAST ONE OUT,\nLEAVE THE LIGHT ON.',{face:'monospace',size:35}),roughness:.99});
  rect(room,.245,.172,-2.991,1.53,.40,sheet,Math.PI/2);

  const desk=new THREE.Group();desk.position.set(-2.16,0,-1.59);desk.rotation.y=.26;room.add(desk);
  const provided=props.desk&&fitModel(props.desk,{height:.78,width:1.07,depth:.65});
  if(provided)desk.add(provided);
  else{
    box(desk,1.02,.075,.55,0,.73,0,wallWood);
    for(const x of [-.43,.43])for(const z of [-.203,.203])box(desk,.075,.70,.073,x,.35,z,timber);
    box(desk,.88,.11,.053,0,.64,.225,trim);
    box(desk,.35,.028,.245,-.10,.785,.035,dark).rotation.y=.16;
    box(desk,.325,.009,.226,-.10,.804,.033,surface(0xa4906d),false).rotation.y=.16;
    box(desk,.009,.011,.192,-.10,.812,.03,surface(0x77634e),false).rotation.y=.16;
    box(desk,.24,.011,.014,.12,.789,.14,brass,false).rotation.y=-.65;
  }

  const cardboard=surface(0x8b6546,{roughness:.98}), tape=surface(0xa7845c,{roughness:.91});
  const packs=[['PROPS — ACT II',2.27,-1.81,.54,0,-.04],['DO NOT BIN',2.31,-1.80,.45,.54,.12],['LYRIC 1979–2026',2.24,-1.84,.40,.99,-.10],['COSTUMES',-2.43,1.24,.48,0,.045],['LAST NIGHT',-2.39,1.24,.38,.48,.14]];
  for(const [title,x,z,s,y,rotation] of packs){
    const prop=new THREE.Group();prop.position.set(x,y,z);prop.rotation.y=rotation;room.add(prop);
    box(prop,s,s,s,0,s*.5,0,cardboard);
    box(prop,.063,.006,s*.998,0,s+.001,0,tape,false);
    rect(prop,s*.95,s*.34,0,s*.53,s*.5+.002,surface(0xffffff,{map:label(title,{paper:null,ink:'#322921',face:'monospace',size:64}),transparent:true,depthWrite:false}));
    for(const edge of [-1,1])box(prop,.013,s*.64,.006,s*.447*edge,s*.43,s*.50,tape,false);
  }

  const beyond=new THREE.Group();beyond.name='The seven remembered stages';beyond.visible=false;scene.add(beyond);
  const cyclorama=new THREE.MeshBasicMaterial({map:sky(),fog:false,color:0xaaaaaa});
  // Keep the luminous cloth inside the projected back wall, never above its cutaway rim.
  rect(beyond,15.6,3.65,0,2.04,-31,cyclorama);sceneTexture(art.backdrop,cyclorama);
  const horizonMap=paint(512,64,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#FFD9A000');g.addColorStop(.46,'#FFD9A055');g.addColorStop(.51,'#FFD9A0DD');g.addColorStop(.59,'#E8A65A55');g.addColorStop(1,'#E8A65A00');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
  const horizon=new THREE.MeshBasicMaterial({map:horizonMap,fog:false,transparent:true,depthWrite:false,opacity:.48,color:0xffd9a0,blending:THREE.AdditiveBlending});
  rect(beyond,15.75,1.05,0,1.21,-30.9,horizon);
  const pathMat=surface(0x241a15,{roughness:.71,fog:false,envMapIntensity:.10});
  const extension=rect(beyond,9,28,0,-.015,-16.66,pathMat);extension.rotation.x=-Math.PI/2;
  const stages=[];
  for(let i=0;i<7;i++){
    const z=-5.85-i*3.35,w=4.65+i*.19,h=2.78+i*.16;
    const frame=new THREE.Group();frame.position.z=z;beyond.add(frame);
    const material=new THREE.MeshBasicMaterial({color:0x554333,fog:false});
    for(const x of [-w*.5,w*.5])box(frame,.185,h,.13,x,h*.5,0,material,false);
    box(frame,w+.18,.19,.14,0,h,0,material,false);
    const edging=new THREE.MeshBasicMaterial({color:0x8D7456,fog:false});
    box(frame,w+.18,.037,.143,0,h-.126,.010,edging,false);
    const drop=new THREE.MeshBasicMaterial({map:flatScenery(i),transparent:true,depthWrite:false,fog:false,opacity:.41,color:0xffecc6});
    rect(frame,w-.095,h-.165,0,h*.48,-.17,drop);
    stages.push({material,drop});
  }
  const rand=seeded(605), stars=new Float32Array(150*3);
  for(let i=0;i<stars.length;i+=3){stars[i]=(rand()-.5)*14.7;stars[i+1]=1.65+rand()*2.13;stars[i+2]=-29.8+rand()*.24;}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(stars,3));
  beyond.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0xE8D9BD,size:.038,fog:false,transparent:true,opacity:.42,depthWrite:false})));
  return {room,hinge,beyond,cyclorama,horizon,stages,brass,wallWood,timber};
}
