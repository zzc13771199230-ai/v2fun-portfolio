import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const shots={
  intro:{p:[.32,1.75,6.55],a:[-.35,1.06,-.68],fov:32,d:4.2},
  standby:{p:[2.25,3.06,5.80],a:[-.05,.64,-.51],fov:34,d:1.20},
  replay:{p:[1.56,1.55,2.56],a:[-.24,1.14,-.54],fov:29,d:.87},
  reveal:{p:[.70,2.15,7.05],a:[.23,1.39,-3.50],fov:35,d:3.15},
  handoff:{p:[.48,1.04,2.17],a:[-.34,1.18,-.67],fov:31,d:1.16},
  finale:{p:[.06,2.36,8.49],a:[0,1.33,-10.2],fov:38,d:5.4}
};

export function direct(camera,canvas,reduced){
  const orbit=new OrbitControls(camera,canvas);
  orbit.enabled=false;orbit.enablePan=false;orbit.enableDamping=true;orbit.dampingFactor=.086;
  orbit.minAzimuthAngle=-.15;orbit.maxAzimuthAngle=.63;orbit.minPolarAngle=.96;orbit.maxPolarAngle=1.28;
  orbit.minDistance=4.6;orbit.maxDistance=9.6;
  // Left drag or a one-finger drag orbits; the input layer treats short taps as placement.
  orbit.mouseButtons.RIGHT=THREE.MOUSE.ROTATE;
  const aim=new THREE.Vector3(-.34,1.1,-.71);
  let name='intro',elapsed=0,duration=1,fovStart=32,fovEnd=32,orbitOn=false,follow=null;
  const start=new THREE.Vector3(),end=new THREE.Vector3(),aimStart=new THREE.Vector3(),aimEnd=new THREE.Vector3();
  const portrait=()=>camera.aspect<.77;
  function set(preset,{snap=false,socket=null}={}){
    name=preset;const shot=shots[preset];elapsed=0;duration=snap?0:shot.d*(reduced?.41:1);
    orbit.enabled=false;orbitOn=false;follow=socket;
    start.copy(camera.position);aimStart.copy(aim);fovStart=camera.fov;
    end.set(...shot.p);aimEnd.set(...shot.a);fovEnd=shot.fov+(portrait()?9:0);
    if(portrait()){
      end.x*=.62;
      end.z+=(preset==='replay'||preset==='handoff')?.80:1.25;
    }
    if(socket&&preset==='replay'){
      aimEnd.x=THREE.MathUtils.lerp(aimEnd.x,socket.x,.25);
      aimEnd.z=THREE.MathUtils.lerp(aimEnd.z,socket.z,.26);
    }
    if(snap) tick(0);
  }
  function tick(dt,hand=null){
    if(orbitOn){orbit.update(dt);aim.copy(orbit.target);return;}
    elapsed=Math.min(duration,elapsed+dt);
    const x=duration?elapsed/duration:1,s=THREE.MathUtils.smoothstep(x,0,1);
    camera.position.lerpVectors(start,end,s);
    aim.lerpVectors(aimStart,aimEnd,s);
    if(hand&&follow&&name==='replay'){
      const y=(hand.y+follow.y)*.5;
      aim.x=THREE.MathUtils.lerp(aim.x,(hand.x+follow.x)*.5,s*.18);
      aim.y=THREE.MathUtils.lerp(aim.y,y+.20,s*.38);
    }
    camera.lookAt(aim);const fov=THREE.MathUtils.lerp(fovStart,fovEnd,s);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    camera.updateMatrixWorld(true);
    if(x>=1&&name==='standby'){
      orbit.target.copy(aim);orbit.enabled=true;orbitOn=true;orbit.update(dt);
    }
  }
  function reset(){set('intro',{snap:true});camera.position.z+=1.06;camera.lookAt(aim);set('intro');}
  function resize(){set(name,{snap:true,socket:follow});}
  reset();
  return {set,tick,reset,resize,get placementSettled(){return orbitOn;}};
}
