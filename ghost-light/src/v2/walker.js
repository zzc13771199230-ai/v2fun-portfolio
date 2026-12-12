import * as THREE from 'three';

const radius=.27, STEP=.28;
const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
export function inSet(x,z,open){
  return Math.abs(x)<=5.15&&z>=-4.18&&z<=4.16 || open && (
    Math.abs(x)<=2.17&&z>=-5.25&&z<=-4.18 || Math.abs(x)<=3.80&&z>=-11.76&&z<=-5.23);
}
export function createWalker({obstacles,gate,stepSound,reduced=false}){
  const position=new THREE.Vector3(-3,0,2.40),velocity=new THREE.Vector2();
  const forward=new THREE.Vector3(), target=new THREE.Vector3();
  const keys=new Set();let yaw=0,pitch=0,targetYaw=0,targetPitch=0,eye=1.60,route=[],onArrive=null,walked=0,bob=0,bobPhase=0;
  function can(x,z){
    return inSet(x,z,gate())&&!obstacles().some(o=>{
      const d=o.radius+radius;
      return (x-o.x)**2+(z-o.z)**2<d*d;
    });
  }
  function clearLine(ax,az,bx,bz){
    const k=Math.max(1,Math.ceil(Math.hypot(bx-ax,bz-az)/.104));
    for(let i=1;i<=k;i++)if(!can(ax+(bx-ax)*i/k,az+(bz-az)*i/k))return false;
    return true;
  }
  function plan(x,z){
    if(clearLine(position.x,position.z,x,z))return [[x,z]];
    // Tiny deterministic grid used only for destination clicks, not for movement.
    const NX=38,NZ=58,X0=-5.16,Z0=-11.79,count=NX*NZ;
    const gx=i=>X0+(i%NX)*STEP,gz=i=>Z0+Math.floor(i/NX)*STEP;
    const near=(px,pz)=>{
      let best=-1,d=Infinity;
      for(let i=0;i<count;i++){
        const ix=gx(i),iz=gz(i),dst=(ix-px)**2+(iz-pz)**2;
        if(dst<d&&can(ix,iz)&&clearLine(ix,iz,px,pz)){best=i;d=dst;}
      }
      return best;
    };
    const start=near(position.x,position.z),end=near(x,z);
    if(start<0||end<0)return [];
    const parent=new Int32Array(count);parent.fill(-1);parent[start]=start;
    const q=[start];
    for(let k=0;k<q.length&&parent[end]<0;k++){
      const c=q[k],ix=c%NX,iz=Math.floor(c/NX);
      for(const [dx,dz] of dirs){
        if(ix+dx<0||ix+dx>=NX||iz+dz<0||iz+dz>=NZ)continue;
        const n=c+dx+dz*NX;
        if(parent[n]>=0||!clearLine(gx(c),gz(c),gx(n),gz(n)))continue;
        parent[n]=c;q.push(n);
      }
    }
    if(parent[end]<0)return [];
    const track=[[x,z]];
    for(let n=end;;n=parent[n]){track.push([gx(n),gz(n)]);if(n===start)break;}
    track.reverse();
    const smoothed=[];let p=[position.x,position.z];
    for(let i=0;i<track.length;){
      let j=track.length-1;
      for(;j>i&&!clearLine(...p,...track[j]);j--){}
      p=track[j];smoothed.push(p);i=j+1;
    }
    return smoothed;
  }
  function stop(){route=[];onArrive=null;velocity.set(0,0);}
  function go(x,z,after=null,{routeAround=false}={}){
    stop();
    route=routeAround?plan(x,z):[[x,z]];onArrive=route.length?after:null;
    return route.length>0;
  }
  function lookAt(x,y,z){
    const dx=x-position.x,dz=z-position.z;
    yaw=targetYaw=Math.atan2(dx,-dz);
    pitch=targetPitch=THREE.MathUtils.clamp(Math.atan2(y-eye,Math.max(.001,Math.hypot(dx,dz))),-.68,.72);
  }
  function settleLook(x,y,z,dt){
    const dx=x-position.x,dz=z-position.z,want=Math.atan2(dx,-dz);
    const step=Math.atan2(Math.sin(want-targetYaw),Math.cos(want-targetYaw))*(1-Math.exp(-dt*4.2));
    targetYaw+=step;yaw+=Math.atan2(Math.sin(targetYaw-yaw),Math.cos(targetYaw-yaw))*(1-Math.exp(-dt*10));
    targetPitch=THREE.MathUtils.clamp(THREE.MathUtils.damp(targetPitch,Math.atan2(y-eye,Math.max(.001,Math.hypot(dx,dz))),4.2,dt),-.68,.72);
    pitch=THREE.MathUtils.damp(pitch,targetPitch,10,dt);
  }
  function drag(dx,dy,touchPan=false){
    // Calm, consistent axes: desktop mouse looks directly (right->right, up->up);
    // touchscreen swipes pan naturally.
    const sx=touchPan?-.0020:.00155,sy=touchPan?.00145:-.00120;
    targetYaw+=dx*sx;
    targetPitch=THREE.MathUtils.clamp(targetPitch+dy*sy,-.65,.70);
    yaw+=dx*sx*.45;
    pitch=THREE.MathUtils.clamp(pitch+dy*sy*.45,-.65,.70);
  }
  function set(px,pz,aim){
    stop();keys.clear();position.set(px,0,pz);eye=1.60;bob=0;bobPhase=0;
    if(aim)lookAt(...aim);
  }
  const has=(...choices)=>choices.some(c=>keys.has(c));
  function update(dt,kneelTo=null){
    eye=THREE.MathUtils.damp(eye,kneelTo??1.60,5.4,dt);
    if(kneelTo!==null&&Math.abs(eye-kneelTo)<.006)eye=kneelTo;
    let x=0,z=0,auto=false;
    const lateral=Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft'));
    const ahead=Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown'));
    if(lateral||ahead){
      route.length=0;onArrive=null;x=Math.cos(yaw)*lateral+Math.sin(yaw)*ahead;z=Math.sin(yaw)*lateral-Math.cos(yaw)*ahead;
    }else if(route.length){
      let [tx,tz]=route[0];
      if(Math.hypot(tx-position.x,tz-position.z)<.054){
        if(can(tx,tz)){position.x=tx;position.z=tz;}
        route.shift();
        if(!route.length){const complete=onArrive;stop();complete?.();return;}
        [tx,tz]=route[0];
      }
      x=tx-position.x;z=tz-position.z;auto=true;
      const want=Math.atan2(x,-z),diff=Math.atan2(Math.sin(want-targetYaw),Math.cos(want-targetYaw));
      targetYaw+=diff*(1-Math.exp(-dt*2.4));targetPitch=THREE.MathUtils.damp(targetPitch,-.03,2.5,dt);
    }
    const angDiff=Math.atan2(Math.sin(targetYaw-yaw),Math.cos(targetYaw-yaw));
    yaw+=angDiff*(1-Math.exp(-dt*14));
    pitch=THREE.MathUtils.damp(pitch,targetPitch,14,dt);
    const len=Math.hypot(x,z),speed=kneelTo!==null?.86:1.56;
    if(len>1e-5){const scale=Math.min(speed/len,auto ? 1/Math.max(dt,.075) : Infinity);x*=scale;z*=scale;}
    else{x=0;z=0;}
    velocity.x=THREE.MathUtils.damp(velocity.x,x,8.5,dt);velocity.y=THREE.MathUtils.damp(velocity.y,z,8.5,dt);
    const oldX=position.x,oldZ=position.z;
    const subdivisions=Math.max(1,Math.ceil(dt*velocity.length()/.075));
    for(let i=0;i<subdivisions;i++){
      const dx=velocity.x*dt/subdivisions,dz=velocity.y*dt/subdivisions;
      if(can(position.x+dx,position.z+dz)){position.x+=dx;position.z+=dz;}
      else if(can(position.x+dx,position.z))position.x+=dx;
      else if(can(position.x,position.z+dz))position.z+=dz;
    }
    const moved=Math.hypot(position.x-oldX,position.z-oldZ);
    if(auto&&moved<dt*.015&&velocity.length()>.48)stop();
    walked+=moved;if(walked>.53){walked%=.53;stepSound?.(position.z<-5.25);}
    // Barely-there breathing bob: one soft dip per footfall, scaled by pace and
    // silenced for reduced motion, kneeling and any moment the walker settles.
    if(reduced){bob=0;}
    else{
      const pace=Math.min(1,velocity.length()/1.1)*(kneelTo===null?1:.35);
      bobPhase+=moved/.53*Math.PI*2;
      bob=THREE.MathUtils.damp(bob,-(.5-.5*Math.cos(bobPhase))*.0082*pace,11,dt);
    }
  }
  function view(camera){
    forward.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    camera.position.copy(position).y=eye+bob;camera.lookAt(target.copy(camera.position).add(forward));camera.updateMatrixWorld(true);
  }
  return {position,keys,can,plan,go,stop,drag,lookAt,settleLook,set,update,view,get eye(){return eye;},get yaw(){return yaw;},get pitch(){return pitch;},get moving(){return route.length>0||velocity.length()>.10;}};
}

export function shots(camera,reduced){
  const aim=new THREE.Vector3(),from=new THREE.Vector3(),to=new THREE.Vector3(),fromAim=new THREE.Vector3(),toAim=new THREE.Vector3(),v=new THREE.Vector3();
  let age=0,duration=0,busy=false,beginFov=40,endFov=40,arc=0,finish=null;
  function move(pos,target,fov,seconds=0,after=null,lift=0){
    from.copy(camera.position);camera.getWorldDirection(v);fromAim.copy(from).addScaledVector(v,2.5);
    to.set(...pos);toAim.set(...target);beginFov=camera.fov;endFov=fov;arc=lift;finish=after;age=0;
    duration=seconds*(reduced?.54:1);busy=true;
    if(!duration)update(0);
  }
  function update(dt){
    if(!busy)return;
    age+=dt;
    const t=duration?Math.min(age/duration,1):1,s=THREE.MathUtils.smoothstep(t,0,1);
    camera.position.lerpVectors(from,to,s);camera.position.y+=Math.sin(s*Math.PI)*arc;
    const a=v.subVectors(fromAim,from).normalize(),b=aim.subVectors(toAim,to).normalize();
    const q1=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,-1),a),q2=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,-1),b);
    // LookAt maintains a level horizon; slerp is used only for the sight vector.
    v.set(0,0,-1).applyQuaternion(q1.slerp(q2,s)).add(camera.position);
    camera.lookAt(v);camera.fov=THREE.MathUtils.lerp(beginFov,endFov,s);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    if(t>=1){busy=false;const done=finish;finish=null;done?.();}
  }
  return {move,update,get busy(){return busy;}};
}
