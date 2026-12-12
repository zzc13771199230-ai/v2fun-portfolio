import * as THREE from 'three';
import { seeded } from '../art.js';
import { HIT_RADIUS, segmentDistanceSq } from '../motion.js';

const _ab=new THREE.Vector3(),_ap=new THREE.Vector3();

// The real point on a cue's fingertip sweep that came nearest to a socket. This is the
// honest "where his 61-bone right hand actually reached" marker used after a missed GO.
export function closestReach(cue,point,out=new THREE.Vector3()){
  const s=cue.samples;let best=Infinity;
  for(let i=1;i<s.length;i++){
    const a=s[i-1].finger,b=s[i].finger,d=segmentDistanceSq(point,a,b);
    if(d<best){
      best=d;_ab.subVectors(b,a);_ap.subVectors(point,a);
      const t=THREE.MathUtils.clamp(_ap.dot(_ab)/Math.max(1e-12,_ab.lengthSq()),0,1);
      out.copy(a).addScaledVector(_ab,t);
    }
  }
  return out;
}

export function memoryFigure(scene,rig,glow,low){
  const sources=[];rig.model.traverse(mesh=>{if(mesh.isSkinnedMesh)sources.push(mesh);});
  const count=low?1800:4000;
  // Collect real skinned vertices on the right forearm/wrist/hand/fingers so the
  // lantern-holding hand always reads clearly in golden firefly particle mode.
  const handVerts=[];
  for(const m of sources){
    const bones=m.skeleton?.bones??[];
    const rightSet=new Set();
    bones.forEach((b,bi)=>{if(/right(?:forearm|hand)/i.test(b.name))rightSet.add(bi);});
    const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
    if(rightSet.size&&si&&sw){
      for(let idx=0;idx<si.count;idx++){
        let w=0;
        if(rightSet.has(si.getX(idx)))w+=sw.getX(idx);
        if(rightSet.has(si.getY(idx)))w+=sw.getY(idx);
        if(rightSet.has(si.getZ(idx)))w+=sw.getZ(idx);
        if(rightSet.has(si.getW(idx)))w+=sw.getW(idx);
        if(w>=.55)handVerts.push({mesh:m,index:idx});
      }
    }
  }
  // Bind-pose height band per mesh, used only to give the head and shoulders a clearer core.
  const bands=new Map();
  for(const m of sources){
    const pos=m.geometry.attributes.position;let lo=Infinity,hi=-Infinity;
    for(let i=0;i<pos.count;i++){const y=pos.getY(i);if(y<lo)lo=y;if(y>hi)hi=y;}
    bands.set(m,[lo,Math.max(hi-lo,1e-6)]);
  }
  const extraHand=handVerts.length?(low?90:180):0;
  const bodyCount=count-extraHand;
  const rand=seeded(1790),coordinates=new Float32Array(count*3),colors=new Float32Array(count*3);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(coordinates,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.PointsMaterial({size:low?.019:.017,map:glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true});
  const figure=new THREE.Points(g,material);figure.frustumCulled=false;figure.renderOrder=8;scene.add(figure);
  const veil=new THREE.MeshBasicMaterial({color:0xFFB46B,opacity:.075,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  // A soft smoky under-silhouette that only appears in front of the bright twilight
  // backdrop, so the golden sparks keep their shape instead of washing out.
  const shade=new THREE.MeshBasicMaterial({color:0x140C08,opacity:0,transparent:true,depthWrite:false});
  const shells=sources.map(source=>{
    const shell=new THREE.SkinnedMesh(source.geometry,veil);
    shell.name='Memory silhouette';shell.frustumCulled=false;shell.matrixAutoUpdate=false;shell.matrix.copy(source.matrix);
    shell.bindMode=source.bindMode;shell.bind(source.skeleton,source.bindMatrix);shell.renderOrder=6;source.parent.add(shell);return shell;
  });
  const shades=sources.map(source=>{
    const shell=new THREE.SkinnedMesh(source.geometry,shade);
    shell.name='Memory shade';shell.frustumCulled=false;shell.matrixAutoUpdate=false;shell.matrix.copy(source.matrix);
    shell.bindMode=source.bindMode;shell.bind(source.skeleton,source.bindMatrix);shell.renderOrder=5;source.parent.add(shell);return shell;
  });
  const total=sources.reduce((n,m)=>n+m.geometry.attributes.position.count,0),seeds=[];
  const p=new THREE.Vector3();
  for(let i=0;i<bodyCount;i++){
    // Fixed stratified surface-vertex sampling. Nothing in the pose is procedural.
    let v=(i+rand())/bodyCount*total,mesh=sources[0];
    for(const m of sources){const n=m.geometry.attributes.position.count;if(v<n){mesh=m;break;}v-=n;}
    const phase=rand()*6.28,vel=rand(),drift=rand(),period=14+rand()*44;
    const index=Math.min(mesh.geometry.attributes.position.count-1,Math.floor(v));
    const [lo,span]=bands.get(mesh);
    const height=(mesh.geometry.attributes.position.getY(index)-lo)/span;
    seeds.push({mesh,index,phase,vel,drift,period,hand:false,head:height>.868});
  }
  for(let i=0;i<extraHand;i++){
    const pick=handVerts[Math.floor(((i+rand())/extraHand)*handVerts.length)%handVerts.length];
    const phase=rand()*6.28,vel=rand(),drift=rand(),period=18+rand()*36;
    seeds.push({mesh:pick.mesh,index:pick.index,phase,vel,drift,period,hand:true,head:false});
  }
  const helper=new THREE.SkeletonHelper(rig.root);helper.material.color.set(0xA89A82);helper.material.vertexColors=false;
  helper.material.opacity=.44;helper.material.transparent=true;helper.material.depthWrite=false;scene.add(helper);
  let display='off',frame=0;
  function mode(next){
    if(display===next&&frame)return;
    display=next;
    figure.visible=next==='particles'||next==='showcase';
    helper.visible=next==='real';
    sources.forEach(m=>m.visible=next==='real'||next==='showcase');
    shells.forEach(m=>m.visible=next==='particles');
    shades.forEach(m=>m.visible=next==='particles');
  }
  function update(t,{visible=false,check=false,showcase=false,awake=1,miss=0,hit=0,dissolve=0,stream=0,backlight=0,reduced=false}={}){
    mode(visible?(check?'real':showcase?'showcase':'particles'):'off');frame++;
    if(!figure.visible)return;
    // The dark under-silhouette is only drawn where a bright backdrop would wash the sparks out.
    shades.forEach(m=>m.visible=display==='particles'&&backlight>.01);
    const gone=1-THREE.MathUtils.smoothstep(dissolve,0,.9),drift2=1-THREE.MathUtils.smoothstep(stream,.06,.62);
    veil.opacity=(.042+awake*.058+.045*hit)*gone*drift2;
    shade.opacity=(.11+.05*awake)*backlight*gone*drift2;
    material.opacity=showcase?.52:1;
    const actorY=rig.root.position.y;
    for(let i=0;i<count;i++){
      const {mesh,index,phase,vel,drift,period,hand,head}=seeds[i],o=i*3;
      mesh.getVertexPosition(index,p).applyMatrix4(mesh.matrixWorld);
      const age=((t+phase*period*.13)%period),sparking=!hand&&!reduced&&awake>.33&&age<1.48?age/1.48:0;
      const fade=THREE.MathUtils.smoothstep(dissolve,.031+(p.y-actorY)*.26,.22+(p.y-actorY)*.37);
      const spread=stream*(.18+drift*.61)+(showcase?.028:0),wave=reduced?0:(hand?.0016:.0044)*Math.sin(t*3+phase);
      const jitter=hand?.0022:.007;
      // Rising into the star sea: a slow sway and a long upward drift, never a burst.
      const sway=fade*Math.sin(t*1.25+phase)*.13;
      coordinates[o]=p.x+Math.sin(phase)*(jitter+spread+fade*.28)+wave+sway;
      coordinates[o+1]=p.y+sparking*(showcase?.38:.26)+fade*(.42+vel*2.35)+spread*.12;
      coordinates[o+2]=p.z+Math.cos(phase)*(jitter+spread)-fade*(.34+vel*1.1)-stream*(1-vel)*1.0;
      const flicker=reduced?.8:.61+.39*Math.sin(t*(2.3+vel*4.8)+phase)**2;
      // One slow breathing wave travelling up the body keeps the silhouette alive.
      const breath=reduced?1:.86+.22*Math.sin(t*1.7-(p.y-actorY)*2.6+phase*.35);
      const focus=(1+backlight*(head?.46:hand?.30:.08))*(1+fade*.12);
      const a=(.22+awake*.76+hit*.51)*flicker*(1-.40*sparking)*(1-fade*.72)*(showcase?.72:hand?1.45:1.25)*breath*(head?1.22:1)*focus;
      colors[o]=a*(1-miss*.70);
      colors[o+1]=a*(.66+drift*.22+(head?.05:0))*(1-miss*.36);
      colors[o+2]=a*(.24+drift*.42+(head?.07:0)+miss*.36);
    }
    g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
  }
  mode('off');
  return {update,count,sourceMeshes:sources.length,get mode(){return display;}};
}

export function contactViz(scene,blocking,glow){
  const rings={};
  for(const [name,col] of [['target',0xF5CB86],['wrist',0xF8D58F]]){
    const g=name==='target'?new THREE.RingGeometry(HIT_RADIUS-.005,HIT_RADIUS,54):new THREE.SphereGeometry(.017,10,8);
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:col,transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,opacity:.70,toneMapped:false}));
    m.renderOrder=14;scene.add(m);m.visible=false;rings[name]=m;
  }
  const traces=[blocking.cue1,blocking.cue2].map(cue=>{
    const trace=cue.trace;
    const positions=[];
    for(let i=1;i<trace.length;i++)for(let j=0;j<3;j++){
      const t=j/3;const p=trace[i-1].wrist.clone().lerp(trace[i].wrist,t);
      p.x+=Math.sin(i*1.82+j)*.004;p.y+=Math.cos(i*1.58+j)*.008;positions.push(...p);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const m=new THREE.Points(g,new THREE.PointsMaterial({map:glow,size:.026,color:new THREE.Color(0xffd895).multiplyScalar(1.40),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.83}));
    m.visible=false;scene.add(m);return {mesh:m,cue,total:positions.length/3};
  });
  // After a missed GO: a quiet golden arc from the stand to the exact spot his real
  // hand reached, with a soft landing halo. It fades on its own, never lingers.
  const ARC=44,arcPositions=new Float32Array(ARC*3);
  const arcGeo=new THREE.BufferGeometry();arcGeo.setAttribute('position',new THREE.BufferAttribute(arcPositions,3).setUsage(THREE.DynamicDrawUsage));
  const arc=new THREE.Points(arcGeo,new THREE.PointsMaterial({map:glow,size:.021,color:new THREE.Color(0xffd895).multiplyScalar(1.25),transparent:true,opacity:0,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending}));
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:0xFFD592,transparent:true,opacity:0,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending}));
  const landing=new THREE.Mesh(new THREE.RingGeometry(.046,.054,44),new THREE.MeshBasicMaterial({color:0xFFE3AE,transparent:true,opacity:0,depthWrite:false,depthTest:false,side:THREE.DoubleSide,toneMapped:false}));
  for(const m of [arc,halo,landing]){m.visible=false;m.renderOrder=15;m.frustumCulled=false;scene.add(m);}
  const arcFrom=new THREE.Vector3(),arcTo=new THREE.Vector3(),arcMid=new THREE.Vector3(),arcPoint=new THREE.Vector3();
  let arcKey='';
  function rebuildArc(from,to){
    arcFrom.copy(from);arcTo.copy(to);
    arcMid.addVectors(from,to).multiplyScalar(.5);arcMid.y+=.10+from.distanceTo(to)*.28;
    for(let i=0;i<ARC;i++){
      const u=i/(ARC-1),v=1-u;
      arcPoint.set(0,0,0).addScaledVector(arcFrom,v*v).addScaledVector(arcMid,2*u*v).addScaledVector(arcTo,u*u);
      arcPoint.y+=Math.sin(u*Math.PI)*.012;
      arcPositions[i*3]=arcPoint.x;arcPositions[i*3+1]=arcPoint.y;arcPositions[i*3+2]=arcPoint.z;
    }
    arcGeo.attributes.position.needsUpdate=true;
  }
  function update(camera,{cue=1,socket=null,wrist=null,time=null,visible=false,check=false,guide=false,outcome='',reach=null,reachAlpha=0}={}){
    rings.target.visible=Boolean(socket&&(visible||check));rings.wrist.visible=Boolean(wrist&&check);
    if(socket){rings.target.position.copy(socket);rings.target.quaternion.copy(camera.quaternion);}
    rings.target.material.color.set(outcome==='miss'?0x6E7A99:outcome==='hit'?0xFFE3A3:0xD9AD66);
    rings.target.material.opacity=check?.74:.47;
    if(wrist)rings.wrist.position.copy(wrist);
    traces.forEach(({mesh,cue:c,total},i)=>{
      mesh.visible=(i+1===cue)&&(guide||time!==null||check);
      mesh.material.opacity=guide||check?.78:.91;
      const f=time===null||check?1:THREE.MathUtils.clamp((time-c.play[0])/(c.play[1]-c.play[0]),0,1);
      mesh.geometry.setDrawRange(0,Math.floor(total*f));
    });
    const show=Boolean(reach&&socket&&reachAlpha>.01);
    arc.visible=halo.visible=landing.visible=show;
    if(show){
      const key=`${reach.x.toFixed(3)},${reach.y.toFixed(3)},${reach.z.toFixed(3)}>${socket.x.toFixed(3)},${socket.y.toFixed(3)},${socket.z.toFixed(3)}`;
      if(key!==arcKey){arcKey=key;rebuildArc(reach,socket);}
      const a=THREE.MathUtils.clamp(reachAlpha,0,1);
      arc.material.opacity=a*.88;halo.material.opacity=a*.62;landing.material.opacity=a*.92;
      halo.position.copy(reach);halo.scale.setScalar(.19+.05*a);
      landing.position.copy(reach);landing.quaternion.copy(camera.quaternion);landing.scale.setScalar(1.5-.5*a);
    }else arcKey='';
  }
  return {update};
}
