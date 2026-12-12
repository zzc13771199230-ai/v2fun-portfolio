import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildRoom, box, fitModel, surface } from './room.js';
import { label, paint, radial, seeded } from './art.js';
import { HIT_RADIUS } from './motion.js';

const amber=0xF2C46D, hit=0xFFE3A3, cool=0x6E7A99;
export const vignette={
  uniforms:{tDiffuse:{value:null},grain:{value:.025},opening:{value:0},clock:{value:0}},
  vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:`uniform sampler2D tDiffuse; uniform float clock, grain, opening; varying vec2 vUv;
  void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 p=vUv-0.5;
  float soft=smoothstep(0.23,0.78,length(p*vec2(1.,0.92)));
  float noise=fract(sin(dot(gl_FragCoord.xy+clock,vec2(12.9898,78.233)))*43758.5453)-.5;
  c.rgb=max(vec3(0.),c.rgb*(1.-soft*mix(.47,.22,opening))+noise*grain*min(.25,sqrt(max(0.,c.g))));gl_FragColor=c;}`
};

// The generated glass is opaque. Give the measured bulb region a small local
// emissive mask rather than expecting a hidden sphere to shine through the GLB.
// The masked glass is also re-tinted toward warm amber, so a close-up reads as
// glowing tungsten behind glass instead of cold grey-white.
function glazeBulb(model, bulb){
  const point=new THREE.Vector3(), materials=new Set();
  model.updateWorldMatrix(true,true);
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const position=mesh.geometry.attributes.position, mask=new Float32Array(position.count);
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).sub(bulb);
      const radial=Math.hypot(point.x,point.z),vertical=Math.abs(point.y);
      mask[i]=(1-THREE.MathUtils.smoothstep(radial,.045,.070))*(1-THREE.MathUtils.smoothstep(vertical,.023,.068));
    }
    mesh.geometry.setAttribute('ghostBulb',new THREE.BufferAttribute(mask,1));
    for(const material of [].concat(mesh.material))if(material.emissive)materials.add(material);
  });
  for(const material of materials){
    const original=material.onBeforeCompile.bind(material);
    // Tungsten amber rather than white: R>G>B at any exposure, so the core never clips to cyan.
    // The cool studio environment is damped so the lower glass and cage stop mirroring blue.
    material.emissive.set(0xFF9A3D);material.emissiveIntensity=.15;
    if('envMapIntensity' in material)material.envMapIntensity=.13;
    material.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float ghostBulb;\nvarying float vGhostBulb;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvGhostBulb = ghostBulb;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vGhostBulb;')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat ghostWarm=0.26+vGhostBulb*0.64;\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0,0.66,0.30),ghostWarm);\ntotalEmissiveRadiance*=mix(0.11,1.0,vGhostBulb);');
    };
    material.customProgramCacheKey=()=> 'ghost-light-lantern-mask-v3';
    material.needsUpdate=true;
  }
  return materials;
}

export function makeLantern(scene,prop,brass,glowMap) {
  const group=new THREE.Group();group.name='Ghost light';scene.add(group);
  const provided=prop&&fitModel(prop,{height:.38,width:.22,depth:.20});
  const height=provided ? .38 : .325;
  const handle=provided ? new THREE.Vector3(-.018,height,.025) : new THREE.Vector3(0,height,0);
  const bulb=provided ? new THREE.Vector3(-.018,.205,.017) : new THREE.Vector3(0,.158,.012);
  let emissiveMats=new Set(), bailMat=null;
  const metal=(geo,material,x,y,z)=>{
    const mesh=new THREE.Mesh(geo,material); mesh.position.set(x,y,z);mesh.castShadow=true;group.add(mesh);return mesh;
  };
  if(provided){
    group.add(provided);
    emissiveMats=glazeBulb(provided,bulb);
    // Sleek brushed antique-brass bail reinforcement hugging the real GLB arch (top apex y = 0.377 <= 0.38)
    // so the handle never vanishes into dark backgrounds yet never over-blooms in close-up finale.
    bailMat=surface(0xD4AE66,{metalness:.54,roughness:.36,emissive:0xDF9C4A,emissiveIntensity:.16});
    const bailArch=metal(new THREE.TorusGeometry(.050,.0045,10,28,Math.PI),bailMat,-.018,.327,.025);
    bailArch.castShadow=false;
  }
  else{
    metal(new THREE.CylinderGeometry(.073,.081,.025,30),brass,0,.013,0);
    metal(new THREE.CylinderGeometry(.032,.041,.036,24),brass,0,.041,0);
    metal(new THREE.CylinderGeometry(.037,.031,.040,24),brass,0,.086,0);
    const bulb=new THREE.MeshStandardMaterial({color:0xFFF1D6,emissive:0xFFD298,emissiveIntensity:.7,roughness:.38,transparent:true,opacity:.34,depthWrite:false,envMapIntensity:.35});
    metal(new THREE.SphereGeometry(1,20,14).scale(.047,.069,.046),bulb,0,.166,0);
    const wire=surface(0x715640,{metalness:.53,roughness:.58});
    for(let i=0;i<5;i++){
      const angle=i*Math.PI*2/5;
      const guide=new THREE.CatmullRomCurve3([[.039,.067],[.060,.139],[.056,.218],[.033,.256]].map(([r,y])=>new THREE.Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r)));
      metal(new THREE.TubeGeometry(guide,10,.0035,5,false),wire,0,0,0);
    }
    const cage=metal(new THREE.TorusGeometry(.039,.0035,7,28),wire,0,.25,0);cage.rotation.x=Math.PI/2;
    metal(new THREE.TorusGeometry(.035,.005,8,26),brass,0,.283,0);
  }
  // Dynamic physical braided golden-hemp carrying cord + hand wrap loop connecting
  // the Stage Manager's closed palm/fingers directly into the lantern's top bail apex.
  const cordGroup=new THREE.Group();cordGroup.name='Ghost light carrying cord';cordGroup.visible=false;scene.add(cordGroup);
  const cordMat=surface(0xC99F5E,{roughness:.66,metalness:.18,emissive:0xDF9E4E,emissiveIntensity:.24});
  const knotMat=surface(0xD8B46E,{roughness:.38,metalness:.56,emissive:0xE5A85C,emissiveIntensity:.26});
  const handLoop=new THREE.Mesh(new THREE.TorusGeometry(.028,.0055,8,22),cordMat);
  const cordStrand=new THREE.Mesh(new THREE.CylinderGeometry(.0048,.0054,1,8),cordMat);
  const bailKnot=new THREE.Mesh(new THREE.SphereGeometry(.009,10,8),knotMat);
  const handGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xFFD596,transparent:true,opacity:.26,blending:THREE.AdditiveBlending,depthWrite:false}));
  handGlow.scale.setScalar(.13);
  cordGroup.add(handLoop,cordStrand,bailKnot,handGlow);
  const _cUp=new THREE.Vector3(0,1,0),_cZ=new THREE.Vector3(0,0,1),_cDir=new THREE.Vector3(),_cMid=new THREE.Vector3(),_cAxis=new THREE.Vector3();
  function updateCord(visible,wristWorld,palmWorld,bailApexWorld,boost=1){
    cordGroup.visible=Boolean(visible);
    if(!visible)return;
    // Wrap the braided loop snugly around the closed palm/fingers
    _cMid.lerpVectors(wristWorld,palmWorld,.64);
    handLoop.position.copy(_cMid);
    _cAxis.subVectors(palmWorld,wristWorld);
    if(_cAxis.lengthSq()>1e-6)handLoop.quaternion.setFromUnitVectors(_cZ,_cAxis.normalize());
    handGlow.position.copy(_cMid);
    handGlow.material.opacity=.24*boost;
    // Knot right on top of the brass bail crown
    bailKnot.position.copy(bailApexWorld);
    // Taut braided cord from palm grip directly to bail crown (always continuous, zero gap!)
    _cDir.subVectors(bailApexWorld,_cMid);
    const len=_cDir.length();
    if(len>.006){
      cordStrand.visible=true;
      cordStrand.position.lerpVectors(_cMid,bailApexWorld,.5);
      cordStrand.scale.set(1,len+.012,1);
      cordStrand.quaternion.setFromUnitVectors(_cUp,_cDir.divideScalar(len));
    }else{
      cordStrand.visible=false;
    }
    cordMat.emissiveIntensity=.20+.12*boost;
  }
  function setBailGlow(v){if(bailMat)bailMat.emissiveIntensity=v;}
  // The filament keeps a warm amber map: callers brighten its colour each
  // frame, and multiplying by this gradient keeps the core R>G>B instead of white.
  const coreMap=paint(32,32,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(16,16,0,16,16,16);
    g.addColorStop(0,'#FFE2A8');g.addColorStop(.55,'#FFB45E');g.addColorStop(1,'#F08A32');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
  const filament=new THREE.Mesh(new THREE.SphereGeometry(1,16,10).scale(.016,.028,.016),new THREE.MeshBasicMaterial({color:0xFFF1D6,map:coreMap}));
  filament.position.copy(bulb);group.add(filament);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xFFA955,transparent:true,opacity:.48,blending:THREE.AdditiveBlending,depthWrite:false}));
  sprite.scale.setScalar(.34);sprite.position.copy(filament.position);group.add(sprite);
  const light=new THREE.PointLight(0xFFB46B,1.5,3.7,2);light.position.copy(bulb);group.add(light);
  return {group,height,handle,filament,sprite,light,emissiveMats,updateCord,setBailGlow};
}

export function makeStand(scene,prop,room,minY) {
  const group=new THREE.Group();group.name='Lantern stand';scene.add(group);
  const height=Math.max(.09,minY);
  const provided=prop&&fitModel(prop,{height,width:.36,depth:.36});
  if(provided)group.add(provided);
  else{
    const h=height-.033;
    box(group,.305,h,.295,0,h*.5,0,room.wallWood);
    box(group,.37,.044,.35,0,.026,0,room.timber);
    box(group,.36,.052,.35,0,h*.61,0,room.timber);
    box(group,.367,.042,.351,0,h-.017,0,room.timber);
    for(const x of [-.132,.132])box(group,.034,h*.932,.038,x,h*.499,.14,room.timber);
    box(group,.258,.022,.230,0,h+.005,0,room.brass);
    const tray=new THREE.Mesh(new THREE.CylinderGeometry(.093,.087,.024,25),room.brass);tray.position.y=height-.012;group.add(tray);
  }
  return group;
}

function makeDust(scene,map,count) {
  const rand=seeded(1984), data=new Float32Array(count*3), colors=new Float32Array(count*3), origins=[];
  for(let i=0;i<count;i++)origins.push([-2.65+rand()*5.3,.15+rand()*2.85,-2.25+rand()*4.5,rand()*6.28]);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(data,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
  const dust=new THREE.Points(g,new THREE.PointsMaterial({map,size:.022,transparent:true,opacity:.39,vertexColors:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  dust.frustumCulled=false;scene.add(dust);
  return (t,light)=>{
    for(let i=0;i<origins.length;i++){
      const [x,y,z,p]=origins[i];const j=i*3;
      data[j]=x+Math.sin(p+t*.52)*.05;data[j+1]=y+Math.cos(p+t*.28)*.086;data[j+2]=z+Math.sin(p+t*.41)*.06;
      const s=(data[j]-light.x)**2+(data[j+1]-light.y)**2+(data[j+2]-light.z)**2;
      const strength=.065+.55*Math.max(0,1-s/2.25);colors[j]=strength;colors[j+1]=strength*.68;colors[j+2]=strength*.43;
    }
    g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
  };
}

function makeTrail(scene,cue) {
  const points=[], times=[];
  for(const sample of cue.trace) if(!points.length||sample.wrist.distanceToSquared(points.at(-1))>.0014**2){points.push(sample.wrist);times.push(sample.t);}
  const curve=new THREE.CatmullRomCurve3(points);
  const subdivisions=Math.max(32,points.length*3);
  curve.arcLengthDivisions=Math.max(256,points.length*6);
  const lengths=curve.getLengths(), total=lengths.at(-1);
  const fractions=times.map((_,i)=>{
    const index=i/(times.length-1)*curve.arcLengthDivisions;
    const floor=Math.floor(index),ceil=Math.ceil(index);
    return THREE.MathUtils.lerp(lengths[floor],lengths[ceil],index-floor)/total;
  });
  const line=new THREE.TubeGeometry(curve,subdivisions,.0087,5,false);
  const trim=new THREE.MeshBasicMaterial({color:new THREE.Color(amber).multiplyScalar(1.89),transparent:true,opacity:.94,depthWrite:false});
  const active=new THREE.Mesh(line,trim);active.frustumCulled=false;active.visible=false;scene.add(active);
  const memory=new THREE.Mesh(line.clone(),new THREE.MeshBasicMaterial({color:0x7D6E55,transparent:true,opacity:.30,depthWrite:false,polygonOffset:true,polygonOffsetFactor:1}));
  memory.visible=false;scene.add(memory);
  return {active,memory,subdivisions,times,fractions};
}

export function createStage({host,rig,layout,props,art,low=false,reduced=false}) {
  const renderer=new THREE.WebGLRenderer({antialias:!low,alpha:false,powerPreference:low?'low-power':'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.97;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene=new THREE.Scene();scene.background=new THREE.Color('#07080C');scene.fog=new THREE.FogExp2('#0B0D14',.045);
  const studio=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer);
  const environment=pmrem.fromScene(studio,.04,.1,100);
  scene.environment=environment.texture;scene.environmentIntensity=.12;
  studio.dispose();pmrem.dispose();
  const camera=new THREE.PerspectiveCamera(32,1,.05,125);
  const post=low?null:new EffectComposer(renderer);
  const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.30,.52,.89);
  const film=new ShaderPass(vignette);
  if(post){post.addPass(new RenderPass(scene,camera));post.addPass(bloom);post.addPass(film);post.addPass(new OutputPass());}
  else{bloom.dispose();film.dispose();}
  const room=buildRoom(scene,props,art);
  const glowMap=radial();
  const lamp=makeLantern(scene,props.lantern,room.brass,glowMap);
  rig.pose(layout.cue1.anchor.t);
  const firstGrip=rig.grip.getWorldPosition(new THREE.Vector3());
  rig.pose(layout.cue2.anchor.t);
  const catchGripOffset=rig.grip.getWorldPosition(new THREE.Vector3()).sub(layout.cue2.anchor.wrist);
  const trayHeight=firstGrip.y-lamp.height;
  const stand=makeStand(scene,props.pedestal,room,trayHeight);
  const fill=new THREE.HemisphereLight(0x465779,0x1A120C,.66);
  const moon=new THREE.DirectionalLight(0x6F86B8,.92);moon.position.set(-2.8,4.9,1.1);
  const key=new THREE.SpotLight(0xFFD2A1,30,12,.39,.71,2);
  key.position.set(1.8,4.2,2.4);key.target.position.set(-.30,1.1,-.70);key.castShadow=true;
  key.shadow.mapSize.set(low?512:1024,low?512:1024);key.shadow.normalBias=.022;key.shadow.bias=-.00035;
  const cast=new THREE.SpotLight(0xE8A65A,0,9,.82,.92,1.5);cast.position.set(.45,1.45,-3.25);cast.target.position.set(.60,.38,.30);
  scene.add(fill,moon,key,key.target,cast,cast.target,rig.root);
  const dust=makeDust(scene,glowMap,low?190:450);
  const ring=new THREE.Mesh(new THREE.RingGeometry(HIT_RADIUS-.005,HIT_RADIUS,52),new THREE.MeshBasicMaterial({color:amber,side:THREE.DoubleSide,transparent:true,opacity:.36,depthTest:false,depthWrite:false,toneMapped:false}));
  ring.renderOrder=10;ring.visible=false;scene.add(ring);
  const token=new THREE.Mesh(new THREE.SphereGeometry(.035,14,10),new THREE.MeshBasicMaterial({color:new THREE.Color(0xFFC27A).multiplyScalar(1.38)}));
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xFFC27A,opacity:.54,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  halo.scale.setScalar(.25);token.add(halo);token.position.set(1.4,.9,1.4);token.visible=false;scene.add(token);
  const handPoint=new THREE.Mesh(new THREE.SphereGeometry(.014,12,8),new THREE.MeshBasicMaterial({color:0xffe2a1,depthTest:false,depthWrite:false,toneMapped:false}));
  handPoint.renderOrder=11;handPoint.visible=false;scene.add(handPoint);
  const helper=new THREE.SkeletonHelper(rig.root);helper.material.transparent=true;helper.material.opacity=.39;helper.material.color.set(0xA89A82);helper.material.vertexColors=false;helper.material.depthWrite=false;helper.visible=false;scene.add(helper);
  const trails={1:makeTrail(scene,layout.cue1),2:makeTrail(scene,layout.cue2)};
  const markItems=new Map();
  for(const m of [...layout.marks,layout.child]){
    const group=new THREE.Group();group.name=`Spike tape ${m.id}`;group.position.copy(m.floor);group.position.y=.004;scene.add(group);
    const material=new THREE.MeshBasicMaterial({color:m.child?0xC9A94F:0xD8D2C4,transparent:true,opacity:m.child?.25:.40,depthWrite:false});
    for(const r of [-.78,.74]){
      const tape=new THREE.Mesh(new THREE.PlaneGeometry(m.child?.16:.19,.027),material);
      tape.rotation.x=-Math.PI/2;tape.rotation.z=r;group.add(tape);
    }
    const letter=new THREE.Mesh(new THREE.PlaneGeometry(.21,.103),new THREE.MeshBasicMaterial({map:label(m.id,{paper:null,ink:m.child?'#C9A94F':'#D8D2C4',face:'Georgia',size:157}),transparent:true,depthWrite:false,opacity:m.child?.32:.78}));
    letter.position.set(.12,.002,.092);letter.rotation.x=-Math.PI/2;group.add(letter);
    const hitbox=new THREE.Mesh(new THREE.CircleGeometry(.20,20),new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
    hitbox.rotation.x=-Math.PI/2;hitbox.position.y=.005;hitbox.userData.id=m.id;group.add(hitbox);
    markItems.set(m.id,{group,material,letter,hitbox});
  }
  const hand=new THREE.Vector3(),lampPosition=new THREE.Vector3(),lampGoal=new THREE.Vector3(),lampFrom=new THREE.Vector3();
  const standDest=layout.initial.floor.clone(),tokenDest=token.position.clone();
  const unlitFrame=new THREE.Color(0x362a26), litFrame=new THREE.Color(0x8a735b);
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  let t=0,doorFrom=0,doorGoal=0,doorTime=0,doorDuration=1,level=0,viewCue=1,flash=0,verdict='',inspect=false,selected=layout.initial;
  let useToken=false, showGuide=false, rise=0, currentLevel=0, lastLampAt='hand', lampMove=.23, blackout=0;
  stand.position.copy(standDest);
  function resize(){
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const pr=Math.min(devicePixelRatio,low?1.18:1.55);
    renderer.setPixelRatio(pr);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    if(post){post.setPixelRatio(pr);post.setSize(w,h);}
  }
  function choose(mark,{final=false,snap=false}={}){
    selected=mark;
    if(final){token.visible=true;tokenDest.copy(mark.socket).add(catchGripOffset);if(snap)token.position.copy(tokenDest);}
    else{standDest.copy(mark.floor);if(snap)stand.position.copy(standDest);}
  }
  function setCue(n){viewCue=n;showGuide=false;token.visible=n===2;useToken=n===2;trace();}
  function recallLamp(){
    // These are different rehearsal takes. Cut on a brief dip so the prop does
    // not physically traverse the stand en route to a different starting grip.
    lastLampAt='hand';lampMove=.23;blackout=.12;
  }
  function open(n){
    level=n;doorFrom=room.hinge.rotation.y;doorGoal=THREE.MathUtils.degToRad([0,35,105][n]);doorTime=0;
    doorDuration=(n===1?2.50:4.0)*(reduced?.54:1);
  }
  function trace(progress=null){
    for(const [key,trail] of Object.entries(trails))trail.active.visible=Number(key)===viewCue&&(progress!==null||inspect||showGuide);
    const trail=trails[viewCue];
    trail.active.material.opacity=showGuide&&progress===null&&!inspect ? .72 : .94;
    if(progress===null){trail.active.geometry.setDrawRange(0,Infinity);return;}
    let i=0;while(i<trail.times.length&&trail.times[i]<=progress)i++;
    const along=i===0?0:i===trail.times.length?1:THREE.MathUtils.lerp(trail.fractions[i-1],trail.fractions[i],
      (progress-trail.times[i-1])/(trail.times[i]-trail.times[i-1]));
    trail.active.geometry.setDrawRange(0,Math.floor(along*trail.subdivisions)*5*6);
  }
  function feedback(result){
    flash=1;verdict=result;showGuide=result==='miss';
    if(showGuide){trace();trails[viewCue].memory.visible=true;}
  }
  function check(enabled){inspect=enabled;helper.visible=enabled;handPoint.visible=enabled;trace(null);}
  function reset(){
    level=0;currentLevel=0;rise=0;room.hinge.rotation.y=0;room.beyond.visible=false;
    doorFrom=doorGoal=doorTime=0;flash=0;verdict='';lastLampAt='hand';lampMove=.23;blackout=0;
    for(const trail of Object.values(trails)){trail.active.visible=false;trail.memory.visible=false;}
    token.position.set(1.4,.9,1.4);tokenDest.copy(token.position);setCue(1);choose(layout.initial,{snap:true});
  }
  function update(dt,{lampAt='hand',showTarget=false}={}){
    t+=dt;doorTime=Math.min(doorDuration,doorTime+dt);
    const easing=THREE.MathUtils.smoothstep(doorTime/doorDuration,0,1);
    room.hinge.rotation.y=THREE.MathUtils.lerp(doorFrom,doorGoal,easing);
    room.beyond.visible=room.hinge.rotation.y>.018;
    currentLevel=THREE.MathUtils.damp(currentLevel,level,1.20,dt);
    const grand=THREE.MathUtils.smoothstep(currentLevel,1,1.95);
    cast.intensity=(Math.min(1,currentLevel)*4+grand*11);
    const brightness=.59+grand*.41;
    room.cyclorama.color.setScalar(brightness);room.horizon.opacity=.27+grand*.67;
    room.horizon.color.set(0xFFD9A0).multiplyScalar(1.0+grand*.63);
    room.stages.forEach(({material,drop},i)=>{
      const s=THREE.MathUtils.smoothstep(grand,.12+(6-i)*.085,.44+(6-i)*.086);
      material.color.copy(unlitFrame).lerp(litFrame,s);drop.opacity=.41+s*.50-i*.02;
    });
    rise=THREE.MathUtils.damp(rise,level>0||lampAt!=='hand'?1:0,lampAt!=='hand'?8:2.8,dt);
    stand.position.lerp(standDest,1-Math.exp(-dt*15));token.position.lerp(tokenDest,1-Math.exp(-dt*12));
    rig.grip.getWorldPosition(hand);
    if(lampAt==='stand')lampGoal.copy(stand.position).add(lamp.handle).setY(firstGrip.y);
    else if(lampAt==='child')lampGoal.copy(token.position);
    else lampGoal.copy(hand);
    if(lampAt!==lastLampAt){lastLampAt=lampAt;lampFrom.copy(lampPosition);lampMove=0;}
    lampMove=Math.min(.23,lampMove+dt);
    lampPosition.lerpVectors(lampFrom,lampGoal,THREE.MathUtils.smoothstep(lampMove,0,.23));
    lamp.group.position.copy(lampPosition).sub(lamp.handle);
    lamp.group.visible=blackout<=0;blackout=Math.max(0,blackout-dt);
    for(const material of lamp.emissiveMats)material.emissiveIntensity=.14+rise*1.63;
    lamp.light.intensity=(1.8+rise*8.4)*(1+.023*Math.sin(t*3.3));
    lamp.filament.material.color.set(0xFFF1D6).multiplyScalar(1.2+rise*1.75);
    lamp.sprite.material.opacity=.38+rise*.23;
    lamp.sprite.scale.setScalar(.30+rise*.20);
    token.material.color.set(0xFFC27A).multiplyScalar(lampAt==='child'?.36:1.31);
    token.visible=useToken&&lampAt!=='child';
    flash=Math.max(0,flash-dt*.78);
    ring.visible=showTarget||inspect;
    ring.position.copy(selected.socket);ring.quaternion.copy(camera.quaternion);
    ring.material.color.set(verdict==='hit'&&flash>0?hit:verdict==='miss'&&flash>0?cool:amber);
    ring.material.opacity=(inspect?.61:.29)+flash*.34;
    rig.wrist.getWorldPosition(handPoint.position);
    for(const [id,{material,letter}] of markItems){
      const chosen=id===selected.id;
      material.opacity=id==='kid'?(useToken?(chosen?.92:.70):.24):(chosen?.86:.37);
      letter.material.opacity=id==='kid'?(useToken?.81:.28):(chosen?.94:.58);
    }
    dust(reduced?0:t,lampPosition);
    if(post){
      bloom.strength=.29+grand*.23+(verdict==='hit'?flash*.20:0);
      bloom.radius=.52+grand*.11;bloom.threshold=.90-grand*.08;
      film.uniforms.opening.value=grand;film.uniforms.clock.value=reduced?0:Math.floor(t*12);
    }
  }
  function pick(clientX,clientY,available){
    const bounds=renderer.domElement.getBoundingClientRect();
    pointer.set(2*(clientX-bounds.left)/bounds.width-1,1-2*(clientY-bounds.top)/bounds.height);
    ray.setFromCamera(pointer,camera);
    const mesh=ray.intersectObjects(available.map(m=>markItems.get(m.id).hitbox),false)[0]?.object;
    return available.find(m=>m.id===mesh?.userData.id);
  }
  function render(dt){if(post)post.render(dt);else renderer.render(scene,camera);}
  resize();
  return {scene,renderer,camera,resize,choose,setCue,recallLamp,open,trace,feedback,check,reset,update,pick,render,trayHeight,
    get doorAngle(){return room.hinge.rotation.y;},get lampBaseY(){return lamp.group.position.y;}};
}
