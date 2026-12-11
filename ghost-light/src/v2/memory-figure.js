import * as THREE from 'three';
import { seeded } from '../art.js';
import { HIT_RADIUS } from '../motion.js';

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
  const extraHand=handVerts.length?(low?90:180):0;
  const bodyCount=count-extraHand;
  const rand=seeded(1790),coordinates=new Float32Array(count*3),colors=new Float32Array(count*3);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(coordinates,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.PointsMaterial({size:low?.019:.017,map:glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexColors:true});
  const figure=new THREE.Points(g,material);figure.frustumCulled=false;scene.add(figure);
  const veil=new THREE.MeshBasicMaterial({color:0xFFB46B,opacity:.075,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const shells=sources.map(source=>{
    const shell=new THREE.SkinnedMesh(source.geometry,veil);
    shell.name='Memory silhouette';shell.frustumCulled=false;shell.matrixAutoUpdate=false;shell.matrix.copy(source.matrix);
    shell.bindMode=source.bindMode;shell.bind(source.skeleton,source.bindMatrix);source.parent.add(shell);return shell;
  });
  const total=sources.reduce((n,m)=>n+m.geometry.attributes.position.count,0),seeds=[];
  const p=new THREE.Vector3();
  for(let i=0;i<bodyCount;i++){
    // Fixed stratified surface-vertex sampling. Nothing in the pose is procedural.
    let v=(i+rand())/bodyCount*total,mesh=sources[0];
    for(const m of sources){const n=m.geometry.attributes.position.count;if(v<n){mesh=m;break;}v-=n;}
    const phase=rand()*6.28,vel=rand(),drift=rand(),period=14+rand()*44;
    seeds.push({mesh,index:Math.min(mesh.geometry.attributes.position.count-1,Math.floor(v)),phase,vel,drift,period,hand:false});
  }
  for(let i=0;i<extraHand;i++){
    const pick=handVerts[Math.floor(((i+rand())/extraHand)*handVerts.length)%handVerts.length];
    const phase=rand()*6.28,vel=rand(),drift=rand(),period=18+rand()*36;
    seeds.push({mesh:pick.mesh,index:pick.index,phase,vel,drift,period,hand:true});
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
  }
  function update(t,{visible=false,check=false,showcase=false,awake=1,miss=0,hit=0,dissolve=0,stream=0,reduced=false}={}){
    mode(visible?(check?'real':showcase?'showcase':'particles'):'off');frame++;
    if(!figure.visible)return;
    veil.opacity=(.042+awake*.058+.045*hit)*(1-THREE.MathUtils.smoothstep(dissolve,0,.9))*(1-THREE.MathUtils.smoothstep(stream,.06,.62));
    material.opacity=showcase?.52:1;
    const actorY=rig.root.position.y;
    for(let i=0;i<count;i++){
      const {mesh,index,phase,vel,drift,period,hand}=seeds[i],o=i*3;
      mesh.getVertexPosition(index,p).applyMatrix4(mesh.matrixWorld);
      const age=((t+phase*period*.13)%period),sparking=!hand&&!reduced&&awake>.33&&age<1.48?age/1.48:0;
      const fade=THREE.MathUtils.smoothstep(dissolve,.031+(p.y-actorY)*.26,.22+(p.y-actorY)*.37);
      const spread=stream*(.18+drift*.61)+(showcase?.028:0),wave=reduced?0:(hand?.0016:.0044)*Math.sin(t*3+phase);
      const jitter=hand?.0022:.007;
      coordinates[o]=p.x+Math.sin(phase)*(jitter+spread+fade*.28)+wave;
      coordinates[o+1]=p.y+sparking*(showcase?.38:.26)+fade*(.24+vel*1.86)+spread*.12;
      coordinates[o+2]=p.z+Math.cos(phase)*(jitter+spread)-fade*(.4+vel*1.3)-stream*(1-vel)*1.0;
      const flicker=reduced?.8:.61+.39*Math.sin(t*(2.3+vel*4.8)+phase)**2;
      const a=(.22+awake*.76+hit*.51)*flicker*(1-.40*sparking)*(1-fade)*(showcase?.72:hand?1.45:1.25);
      colors[o]=a*(1-miss*.70);colors[o+1]=a*(.66+drift*.22)*(1-miss*.36);colors[o+2]=a*(.24+drift*.42+miss*.36);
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
  function update(camera,{cue=1,socket=null,wrist=null,time=null,visible=false,check=false,guide=false,outcome=''}={}){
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
  }
  return {update};
}
