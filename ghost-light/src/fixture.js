import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FIXTURE_MOTION = Object.freeze({
  handBoneName: 'Fixture_RightHand', clipName: 'Two rehearsal reaches',
  cue1Playback: [0.25, 3.65], cue1Window: [2.50, 3.32],
  cue2Playback: [3.65, 8.75], cue2Window: [7.55, 8.48],
  lampLocalOffset: [0, 0, 0], actorPosition: [-0.55, 0, -0.85], actorYaw: 0.35, modelYaw: 0
});

// An authored rehearsal fixture, not a mocap file. Geometry is really skinned
// and both cues are played by the same AnimationMixer used for the GLB.
export function makeFixture() {
  const model = new THREE.Group();
  model.name = 'Test performer';
  const bones = [], parts = [], materials = [];
  const bone = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = `Fixture_${name}`;
    b.position.set(x, y, z);
    parent?.add(b);
    bones.push(b);
    return b;
  };
  const pelvis = bone('Hips', null, 0, .84, 0);
  const torso = bone('Spine', pelvis, 0, .15, 0);
  const chest = bone('Chest', torso, 0, .16, 0);
  const neck = bone('Neck', chest, 0, .21, 0);
  const head = bone('Head', neck, 0, .12, 0);
  const a = {};
  for (const [side, sign] of [['Right', 1], ['Left', -1]]) {
    a[side] = {
      shoulder: bone(`${side}Arm`, chest, sign * .218, .16, 0),
      hip: bone(`${side}UpLeg`, pelvis, sign * .097, -.035, 0)
    };
    const arm = a[side];
    arm.elbow = bone(`${side}ForeArm`, arm.shoulder, 0, -.294, 0);
    arm.wrist = bone(`${side}Hand`, arm.elbow, 0, -.265, 0);
    arm.knee = bone(`${side}Leg`, arm.hip, 0, -.37, .012);
    arm.ankle = bone(`${side}Foot`, arm.knee, 0, -.35, -.017);
  }
  pelvis.updateMatrixWorld(true);
  const pos = b => b.getWorldPosition(new THREE.Vector3());
  const cloth = new THREE.MeshStandardMaterial({color:0x776756, roughness:.91, envMapIntensity:.24});
  const vest = new THREE.MeshStandardMaterial({color:0x44352e, roughness:.95, envMapIntensity:.20});
  const trousers = new THREE.MeshStandardMaterial({color:0x363839, roughness:.86, envMapIntensity:.21});
  const leather = new THREE.MeshStandardMaterial({color:0x272629, roughness:.7, envMapIntensity:.22});
  const skin = new THREE.MeshStandardMaterial({color:0xa7846b, roughness:.88, envMapIntensity:.20});
  const hair = new THREE.MeshStandardMaterial({color:0x88887e, roughness:.94, envMapIntensity:.21});
  const dark = new THREE.MeshStandardMaterial({color:0x393b3c, roughness:.82, envMapIntensity:.22});
  const trim = new THREE.MeshStandardMaterial({color:0x9b8260, roughness:.57, metalness:.36, envMapIntensity:.24});
  function part(g, owner, material) {
    const i = bones.indexOf(owner), count = g.attributes.position.count;
    const indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4);
    for (let k=0;k<count;k++) { indices[k*4]=i; weights[k*4]=1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    parts.push(g); materials.push(material);
  }
  function ellipse(owner, mat, x, y, z, sx, sy, sz, segments=16) {
    const p=pos(owner);
    part(new THREE.SphereGeometry(1,segments,10).scale(sx,sy,sz).translate(p.x+x,p.y+y,p.z+z),owner,mat);
  }
  function taper(owner, mat, a, b, ra, rb) {
    const va = new THREE.Vector3(...a).add(pos(owner)), vb = new THREE.Vector3(...b).add(pos(owner));
    const axis = va.clone().sub(vb);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), axis.clone().normalize());
    part(new THREE.CylinderGeometry(ra,rb,axis.length(),12).applyQuaternion(q).translate(...va.add(vb).multiplyScalar(.5)), owner, mat);
  }
  ellipse(pelvis,trousers,0,.016,0,.184,.149,.121);
  ellipse(torso,vest,0,.064,.009,.197,.195,.128);
  ellipse(chest,vest,0,.070,.006,.220,.171,.127);
  ellipse(chest,cloth,0,.181,.022,.104,.063,.082);
  ellipse(neck,skin,0,.037,0,.055,.084,.058);
  ellipse(head,skin,0,.070,.004,.103,.145,.105,22);
  ellipse(head,hair,0,.153,-.016,.105,.091,.099,22);
  ellipse(head,hair,0,.016,.043,.085,.065,.088);
  ellipse(head,skin,0,.065,.103,.023,.034,.027);
  for (const s of [-1,1]) {
    ellipse(head,skin,s*.099,.056,-.003,.017,.035,.022);
    ellipse(head,dark,s*.034,.086,.099,.013,.005,.008);
    ellipse(head,hair,s*.036,.102,.100,.025,.006,.008);
    const ring = new THREE.TorusGeometry(.025,.003,6,18).scale(1,.75,1).rotateX(-.12);
    const p=pos(head); part(ring.translate(p.x+s*.034,p.y+.094,p.z+.108),head,trim);
  }
  for (let i=0;i<4;i++) ellipse(chest,trim,0,.069-i*.051,.133,.006,.006,.003,8);
  for (const arm of Object.values(a)) {
    ellipse(arm.shoulder,cloth,0,-.018,0,.071,.090,.066);
    taper(arm.shoulder,cloth,[0,-.016,0],[0,-.276,0],.068,.051);
    ellipse(arm.elbow,cloth,0,-.001,0,.052,.055,.051);
    taper(arm.elbow,cloth,[0,-.025,0],[0,-.116,0],.055,.049);
    taper(arm.elbow,skin,[0,-.112,0],[0,-.263,0],.043,.031);
    ellipse(arm.wrist,skin,0,-.035,0,.034,.062,.025);
    ellipse(arm.wrist,skin,-.022,-.032,.012,.023,.029,.017);
    taper(arm.hip,trousers,[0,.008,0],[0,-.372,.012],.092,.065);
    ellipse(arm.knee,trousers,0,.007,0,.066,.077,.065);
    taper(arm.knee,trousers,[0,.003,0],[0,-.320,0],.065,.050);
    ellipse(arm.ankle,leather,0,-.029,.067,.066,.058,.142);
  }
  const geometry = mergeGeometries(parts, true);
  parts.forEach(g=>g.dispose());
  const skinMesh = new THREE.SkinnedMesh(geometry,materials);
  skinMesh.name = 'Rehearsal fixture skin';
  skinMesh.add(pelvis);
  model.add(skinMesh);
  model.updateMatrixWorld(true);
  skinMesh.bind(new THREE.Skeleton(bones));
  skinMesh.frustumCulled = false;
  skinMesh.castShadow = skinMesh.receiveShadow = true;

  const right = a.Right, start = pos(right.shoulder), down = new THREE.Vector3(0,-1,0);
  // Lift outside the stand footprint, cross above it, and descend vertically.
  // The next cut starts at the same hold, and lifts straight back out before turning.
  const poses = [
    [0,.40,1.035,.117],[.45,.41,1.125,.138],[.90,.43,1.181,.197],[1.43,.44,1.167,.316],
    [1.84,.37,1.145,.427],[2.26,.37,1.00,.427],[3.68,.37,1.00,.427],
    [4.13,.37,1.179,.428],[4.67,.24,1.155,.249],[5.28,.05,1.090,.216],
    [5.77,.05,1.022,.230],[6.28,.055,.953,.263],[7.25,.06,.875,.325],[8.63,.06,.875,.325],
    [9.35,.15,.920,.233],[10.55,.32,1.035,.150],[11,.40,1.035,.117]
  ];
  const samples=[], armKeys=[], elbowKeys=[], wristKeys=[], headKeys=[];
  let segment=0;
  for(let i=0;i<=330;i++) {
    const t=i/30;
    while(segment<poses.length-2 && t>poses[segment+1][0]) segment++;
    const A=poses[segment], B=poses[segment+1];
    const frac=(t-A[0])/(B[0]-A[0]), s=frac*frac*(3-2*frac);
    const target=new THREE.Vector3(...[1,2,3].map(k=>THREE.MathUtils.lerp(A[k],B[k],s)));
    const direction=target.clone().sub(start);
    const len=Math.min(direction.length(),.558), u=direction.normalize();
    const h=(.294**2-.265**2+len*len)/(2*len);
    const pole=new THREE.Vector3(.60,-.80,-.10).addScaledVector(u,-u.dot(new THREE.Vector3(.60,-.80,-.10))).normalize();
    const joint=start.clone().addScaledVector(u,h).addScaledVector(pole,Math.sqrt(Math.max(0,.294**2-h*h)));
    const q1=new THREE.Quaternion().setFromUnitVectors(down,joint.clone().sub(start).normalize());
    const q2=new THREE.Quaternion().setFromUnitVectors(down,target.clone().sub(joint).normalize());
    const wristWorld = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.9, .18, -.11));
    const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(.08+Math.sin(t*.6)*.06, -.10+Math.sin(t*.3)*.20, .03));
    samples.push(t); armKeys.push(...q1); elbowKeys.push(...q1.clone().invert().multiply(q2));
    wristKeys.push(...q2.clone().invert().multiply(wristWorld)); headKeys.push(...lean);
  }
  const track = (b,keys)=>new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`,samples,keys);
  const clip = new THREE.AnimationClip(FIXTURE_MOTION.clipName,11,[track(right.shoulder,armKeys),track(right.elbow,elbowKeys),track(right.wrist,wristKeys),track(head,headKeys)]);
  return {model, clip, wrist:right.wrist};
}
