import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FIXTURE_MOTION, makeFixture } from './fixture.js';

const base = new URL('../', import.meta.url);
const knownProvenance = new Set(['v2fun_video_mocap','v2fun_workbench_animation','v2fun_motion_library']);
const grey = new THREE.Color('#8F8E8A');
const warm = new THREE.Color('#FFCF8A');
const cool = new THREE.Color('#6E7A99');
let loader, draco;

async function boundedFetch(url, timeout, read) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),timeout);
  try {
    const response = await fetch(url,{signal:controller.signal});
    if (!response.ok) throw new Error(`Asset unavailable (${response.status})`);
    return await read(response);
  } finally { clearTimeout(timer); }
}

export async function loadManifest() {
  try {
    const manifest=await boundedFetch(new URL('assets/manifest.json',base),3500,res=>res.json());
    return manifest && typeof manifest==='object' ? manifest : {};
  } catch { return {}; }
}

async function loadGLB(path) {
  if (typeof path!=='string' || !path) throw new Error('Missing local GLB path');
  const url=new URL(path,base);
  if (url.origin!==base.origin || !url.pathname.startsWith(base.pathname)) throw new Error('GLBs must be inside this project');
  if (!loader) {
    const localAssets=new THREE.LoadingManager();
    // Self-contained GLBs can create blob/data URLs. Do not fetch dependencies off-site.
    localAssets.setURLModifier(path=>{
      if(path.startsWith('blob:')||path.startsWith('data:'))return path;
      const dependency=new URL(path,base);
      if(dependency.origin!==base.origin||!dependency.pathname.startsWith(base.pathname))throw new Error('Nonlocal GLB dependency');
      return dependency.href;
    });
    draco=new DRACOLoader(localAssets).setDecoderPath(new URL('vendor/three/examples/jsm/libs/draco/gltf/',base).href).setWorkerLimit(2);
    loader=new GLTFLoader(localAssets).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
  }
  let buffer;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      buffer = await boundedFetch(url, 45000, res => res.arrayBuffer());
      break;
    } catch (err) {
      if (attempt === 1) throw err;
    }
  }
  const parsed = await loader.parseAsync(buffer,new URL('./',url).href);
  parsed.scene.traverse(node=>{
    if(!node.isMesh||!node.geometry)return;
    if(!node.geometry.attributes.normal)node.geometry.computeVertexNormals();
    for(const mat of [].concat(node.material)){
      if(mat&&mat.flatShading){mat.flatShading=false;mat.needsUpdate=true;}
    }
  });
  return parsed;
}

export async function loadProps(manifest, onStep) {
  const enabled=Array.isArray(manifest.enabledProps) ? manifest.enabledProps : [];
  const keys=['lantern','pedestal','desk','radio','mirror','chair','trunk','turntable','clock','glasses','mug'];
  const results=await Promise.all(keys.map(async key=>{
    if (!enabled.includes(key)) return [key,null];
    try { return [key,(await loadGLB(manifest.assets?.[key])).scene]; }
    catch {return [key,null];}
    finally { onStep?.(key); }
  }));
  return Object.fromEntries(results);
}

export async function loadRig(manifest, onStep) {
  if (!knownProvenance.has(manifest.provenance)) { onStep?.('character'); return useFixture(); }
  try {
    return rigFromGLB(await loadGLB(manifest.assets?.character),manifest);
  } catch (error) { return useFixture(error.message); }
  finally { onStep?.('character'); }
}

export function rigFromGLB(glb,manifest){
  const options=manifest.motion ?? {};
  const clip=options.clipName
    ? glb.animations.find(a=>a.name===options.clipName)
    : [...glb.animations].sort((a,b)=>b.duration-a.duration)[0];
  if (!clip?.tracks.length) throw new Error('Character has no matching animated clip');
  const wrist=findWrist(glb.scene,options.handBoneName);
  if (!wrist) throw new Error('No matching hand in a skin skeleton');
  return assemble({model:glb.scene,clip,extraClips:glb.animations.filter(a=>a!==clip&&a.tracks?.length),wrist},options,manifest.provenance,manifest.performer);
}

export function useFixture(fallbackReason='') {
  return {...assemble(makeFixture(), FIXTURE_MOTION, 'procedural_test_rig', ''),fallbackReason};
}

function findWrist(root, override) {
  const bones=new Set();
  root.traverse(node=>{if(node.isSkinnedMesh) for(const b of node.skeleton.bones) bones.add(b);});
  if (override) return [...bones].find(b=>b.name===override);
  const pattern=/(?:righthand|rightwrist|handright|wristright|handr|wristr|rhand|rwrist)\d*$/i;
  return [...bones].find(b=>pattern.test(b.name.replace(/[^a-z0-9]/gi,'')));
}

function assemble({model,clip,extraClips=[],wrist}, options, source, performer='') {
  const root=new THREE.Group(), basis=new THREE.Group();
  root.name='Stage manager'; basis.name='Performer size and grounding';
  root.add(basis); basis.add(model);
  basis.rotation.y=Number.isFinite(options.modelYaw)?options.modelYaw:0;
  root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(basis,true), size=box.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y)||size.y<.001) throw new Error('Cannot measure character height');
  const scale=1.72/size.y, center=box.getCenter(new THREE.Vector3());
  basis.scale.setScalar(scale);
  basis.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
  const position=options.actorPosition ?? FIXTURE_MOTION.actorPosition;
  root.position.set(position[0],0,position[2]);
  root.rotation.y=Number.isFinite(options.actorYaw)?options.actorYaw:FIXTURE_MOTION.actorYaw;
  const original=new Map();
  const awakeUniform={value:0};
  model.traverse(node=>{
    if(!node.isMesh)return;
    node.castShadow=node.receiveShadow=true;
    if(node.isSkinnedMesh) node.frustumCulled=false;
    for(const material of [].concat(node.material)) {
      if (!material.color || original.has(material))continue;
      if ('envMapIntensity' in material)material.envMapIntensity=.25;
      original.set(material,{color:material.color.clone(),emissive:material.emissive?.clone()});
      if(material.isMeshStandardMaterial&&source!=='procedural_test_rig'){
        const onCompile=material.onBeforeCompile.bind(material);
        material.onBeforeCompile=(shader,renderer)=>{
          onCompile(shader,renderer);
          shader.uniforms.uGhostAwake=awakeUniform;
          shader.fragmentShader=shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGhostAwake;')
            .replace('#include <color_fragment>', `#include <color_fragment>\nfloat neutralLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));\nvec3 stoneHue = vec3(1.015, 1.0, 0.946) * mix(neutralLuma, 0.27, 0.28);\ndiffuseColor.rgb = mix(stoneHue, diffuseColor.rgb, uGhostAwake);`);
        };
        material.customProgramCacheKey=()=> 'ghost-light-performer-awake-v1';
      }
    }
  });
  root.updateMatrixWorld(true);
  const worldScale=wrist.getWorldScale(new THREE.Vector3());
  const grip=new THREE.Object3D();
  grip.name='Lantern grip anchor';
  const offset=Array.isArray(options.lampLocalOffset)?options.lampLocalOffset:[0,0,0];
  grip.position.set(...offset).divide(worldScale);
  wrist.add(grip);
  const palm=wrist.children.find(n=>n.isBone&&/middle1/i.test(n.name))??grip;
  const mixer=new THREE.AnimationMixer(model);
  const action=mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce,1); action.clampWhenFinished=true; action.play();
  let activeAction=action;
  const extraActions=new Map();
  for(const c of extraClips){
    const a=mixer.clipAction(c);a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true;
    extraActions.set(c.name,{clip:c,action:a,floorTrack:null});
  }
  function useAction(targetAction){
    if(activeAction===targetAction)return;
    activeAction.stop();activeAction.enabled=false;
    activeAction=targetAction;activeAction.enabled=true;activeAction.play();
  }
  function seek(time){
    useAction(action);
    action.paused=false;action.enabled=true;
    mixer.setTime(THREE.MathUtils.clamp(time,0,Math.max(0,clip.duration-.00001)));
    // Use the SkinnedMesh override, which refreshes the attached bind inverse.
    root.updateMatrixWorld(true);
  }
  const floorTrack=source==='procedural_test_rig'?null:bakeGrounding(root,clip.duration,seek,false,24);
  useAction(action);
  function pose(time){
    if(floorTrack){
      const frame=THREE.MathUtils.clamp(time/clip.duration,0,1)*(floorTrack.length-1);
      const lo=Math.floor(frame),hi=Math.ceil(frame);
      root.position.y=THREE.MathUtils.lerp(floorTrack[lo],floorTrack[hi],frame-lo);
    }
    seek(time);
  }
  function poseClip(name,time,loop=false){
    const entry=extraActions.get(name);
    if(!entry){pose(time);return false;}
    if(!entry.baked&&source!=='procedural_test_rig'){
      entry.baked=true;
      try{
        entry.floorTrack=bakeGrounding(root,entry.clip.duration,tm=>{
          useAction(entry.action);entry.action.paused=false;entry.action.enabled=true;
          mixer.setTime(THREE.MathUtils.clamp(tm,0,Math.max(0,entry.clip.duration-.00001)));
          root.updateMatrixWorld(true);
        },true,10);
      }catch{entry.floorTrack=null;}
    }
    const dur=Math.max(.05,entry.clip.duration);
    const localT=loop?(time%dur+dur)%dur:THREE.MathUtils.clamp(time,0,Math.max(0,dur-.00001));
    useAction(entry.action);
    if(entry.floorTrack){
      const frame=THREE.MathUtils.clamp(localT/dur,0,1)*(entry.floorTrack.length-1);
      const lo=Math.floor(frame),hi=Math.ceil(frame);
      root.position.y=THREE.MathUtils.lerp(entry.floorTrack[lo],entry.floorTrack[hi],frame-lo);
    }else root.position.y=0;
    entry.action.paused=false;entry.action.enabled=true;
    mixer.setTime(localT);
    root.updateMatrixWorld(true);
    return true;
  }
  function clipDuration(name){return extraActions.get(name)?.clip.duration??clip.duration;}
  const origin=new THREE.Vector3(), direction=new THREE.Vector3();
  function sample(time,out=new THREE.Vector3(),finger=null) {
    pose(time);
    wrist.getWorldPosition(out);
    if(finger){
      wrist.parent.getWorldPosition(origin);
      direction.copy(out).sub(origin);
      if (direction.lengthSq()<1e-8) direction.set(0,0,1).applyAxisAngle(THREE.Object3D.DEFAULT_UP,root.rotation.y);
      finger.copy(out).addScaledVector(direction.normalize(),.06);
    }
    return out;
  }
  function look(awake=1,miss=0,hit=0) {
    awakeUniform.value=awake;
    for(const [material,start] of original){
      if(source==='procedural_test_rig'||!material.isMeshStandardMaterial)material.color.copy(grey).lerp(start.color,awake);
      if(material.emissive&&start.emissive){
        const w=.016*awake+.085*hit,c=.075*miss;
        material.emissive.setRGB(start.emissive.r+warm.r*w+cool.r*c,start.emissive.g+warm.g*w+cool.g*c,start.emissive.b+warm.b*w+cool.b*c);
      }
    }
  }
  return {root,model,wrist,grip,palm,clip,clips:[clip.name,...extraActions.keys()],options,source,performer:String(performer??''),pose,poseClip,clipDuration,sample,look};
}

// A sampled support-foot correction is a global staging translation, not
// joint editing. The contact sampler and display use the exact same correction.
function bakeGrounding(root,duration,seek,soft=false,hz=60){
  const point=new THREE.Vector3(),cells=new Map();
  root.position.y=0;root.updateMatrixWorld(true);
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const positions=mesh.geometry.attributes.position;
    for(let index=0;index<positions.count;index++){
      mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
      if(point.y>.095)continue;
      const cell=`${Math.floor(point.x/.012)},${Math.floor(point.z/.012)}`;
      if(!cells.has(cell)||point.y<cells.get(cell).y)cells.set(cell,{mesh,index,y:point.y});
    }
  });
  if(!cells.size)return null;
  const probes=[...cells.values()],steps=Math.max(2,Math.ceil(duration*hz)),track=new Float32Array(steps+1);
  for(let i=0;i<=steps;i++){
    seek(i/steps*duration);
    let lowest=Infinity;
    for(const {mesh,index} of probes){
      mesh.getVertexPosition(index,point).applyMatrix4(mesh.matrixWorld);
      lowest=Math.min(lowest,point.y);
    }
    if(!Number.isFinite(lowest)||(!soft&&Math.abs(lowest)>.15))throw new Error('This cut is not a stationary, groundable rehearsal');
    track[i]=soft?THREE.MathUtils.clamp(-lowest,-.22,.22):-lowest;
  }
  return track;
}

export function releaseAssetDecoder() { draco?.dispose(); }
