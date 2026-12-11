import * as THREE from 'three';
import { box, fitModel, surface } from '../room.js';
import { paint, photograph, seeded } from '../art.js';

export const DESK=[-3.8,0,3.3];
export const DESK_VIEW=[-3.78,2.12,4.04];
export const DESK_AIM=[-3.73,.76,3.28];

function paper(parent,w,d,x,y,z,yaw,texture,color=0xffffff){
  const mat=surface(color,{map:texture,roughness:.99,side:THREE.DoubleSide});
  const holder=new THREE.Group();holder.position.set(x,y,z);holder.rotation.y=yaw;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat);mesh.rotation.x=-Math.PI/2;
  mesh.receiveShadow=true;holder.add(mesh);parent.add(holder);return {holder,mesh};
}
function pageTexture(section,mode,lang){
  return paint(512,640,(ctx,w,h)=>{
    const rand=seeded(98+section);
    ctx.fillStyle='#D5BF96';ctx.fillRect(0,0,w,h);
    const fold=ctx.createLinearGradient(0,0,w,0);
    fold.addColorStop(0,section?'#523D2555':'#FFEDB930');fold.addColorStop(.2,'#F5EACE00');
    fold.addColorStop(.82,'#F5EACE00');fold.addColorStop(1,section?'#D6AF5925':'#49312852');
    ctx.fillStyle=fold;ctx.fillRect(0,0,w,h);
    for(let i=0;i<1150;i++){ctx.fillStyle=rand()>.55?'#9A775117':'#FFF2CA3A';ctx.fillRect(rand()*w,rand()*h,1+rand()*3,1.5);}
    ctx.strokeStyle='#5E483329';ctx.lineWidth=1;
    for(let y=128;y<574;y+=42){ctx.beginPath();ctx.moveTo(37,y);ctx.lineTo(468,y);ctx.stroke();}
    ctx.fillStyle='#21160F';ctx.font='italic bold 29px Georgia, KaiTi';
    ctx.fillText(section?'W. / LYRIC':'REHEARSAL NOTES',38,66);
    ctx.font='italic bold 58px Georgia, KaiTi';
    if(!section){
      const title=mode==='last'?(lang==='zh'?'灯交给你了':'Now the light'):mode==='open'?(lang==='zh'?'最后一夜':'The Last Night'):'Ghost Light';
      ctx.fillText(title,35,193,447);
      ctx.font='38px Georgia, KaiTi';ctx.fillText(mode==='last'?(lang==='zh'?'请接好。':'is yours.'):'幽灵灯',42,262);
    }else{
      ctx.font='italic bold 35px Georgia, KaiTi';
      const lines=lang==='zh'?['今晚，最后一次喊 cue。','明天墙就要拆了。','把灯留给那个孩子。']:['Forty-seven years of cues.','Tomorrow they tear it down.','Leave the light for the kid.'];
      lines.forEach((line,i)=>ctx.fillText(line,34,163+61*i,450));
      ctx.fillText('— W.  /  11:59',286,485,190);
    }
  });
}
function planTexture(){
  return paint(600,450,(ctx,w,h)=>{
    ctx.fillStyle='#D9C7A0';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#46352B';ctx.lineWidth=3;ctx.strokeRect(98,112,410,276);ctx.strokeRect(192,48,222,64);
    ctx.lineWidth=1;ctx.strokeRect(106,120,395,262);
    for(const x of [171,429])for(const y of [154,244,325])ctx.strokeRect(x,y,13,13);
    ctx.strokeStyle='#9E2B20';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(137,348);ctx.bezierCurveTo(271,333,260,166,302,134);ctx.lineTo(303,79);ctx.stroke();
    ctx.fillStyle='#433026';ctx.font='italic 30px Georgia';ctx.fillText('Plan No. 7 — The Lyric',95,427);
    ctx.font='italic 18px Georgia';ctx.fillText('stage',327,83);ctx.fillText('W.',144,354);
  });
}
function fitWidth(object,width,height,depth){
  if(!object)return null;
  const size=new THREE.Box3().setFromObject(object,true).getSize(new THREE.Vector3());
  return fitModel(object,{height:Math.min(height,size.y*width/Math.max(.001,size.x)),width,depth});
}
export function deskCookie(){
  return paint(384,384,(ctx,w,h)=>{
    const grad=ctx.createRadialGradient(176,159,27,190,176,198);
    grad.addColorStop(0,'#FFFFFF');grad.addColorStop(.61,'#E9E9DF');grad.addColorStop(1,'#282523');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.save();ctx.filter='blur(7px)';
    ctx.fillStyle='#2F2B253D';ctx.fillRect(72,0,19,h);ctx.fillRect(0,251,w,16);
    const rand=seeded(88);
    for(let i=0;i<24;i++){
      ctx.beginPath();ctx.ellipse(rand()*w,rand()*h,12+rand()*42,7+rand()*12,rand()*6.28,0,6.28);ctx.fill();
    }
    ctx.restore();
  });
}
export function buildDesk(parent,models,mats,photoMap){
  const group=new THREE.Group();group.position.set(...DESK);parent.add(group);
  const {wood,timber,brass}=mats;
  box(group,1.68,.068,.99,0,.726,0,wood);
  box(group,1.63,.105,.92,0,.64,0,timber);
  for(const x of [-.75,.75])for(const z of [-.39,.39])box(group,.079,.65,.082,x,.325,z,timber);
  for(const x of [-.38,.38]){box(group,.716,.102,.025,x,.634,.474,wood,false);box(group,.087,.011,.018,x,.638,.491,brass,false);}
  const leather=surface(0x4a2a1c,{roughness:.87});box(group,1.19,.006,.68,-.02,.763,.021,leather,false);
  const warm=surface(0x927352,{metalness:.59,roughness:.42});
  const clay=surface(0x897d67,{roughness:.62});
  const add=(mesh,x,y,z)=>{mesh.position.set(x,y,z);mesh.receiveShadow=true;group.add(mesh);return mesh;};
  add(new THREE.Mesh(new THREE.CylinderGeometry(.069,.085,.025,22),warm),-.68,.775,-.33);
  const stem=new THREE.CatmullRomCurve3([[-.68,.78,-.33],[-.68,1.07,-.35],[-.64,1.22,-.33],[-.51,1.23,-.29]].map(v=>new THREE.Vector3(...v)));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(stem,18,.009,8,false),warm));
  const shade=add(new THREE.Mesh(new THREE.CylinderGeometry(.055,.098,.083,24,1,true),surface(0x4a3526,{side:THREE.DoubleSide,metalness:.49})), -.505,1.199,-.29);
  shade.rotation.z=-.30;
  add(new THREE.Mesh(new THREE.SphereGeometry(.026,12,8),new THREE.MeshBasicMaterial({color:0xffc58a})), -.500,1.174,-.29);
  box(group,.459,.020,.338,-.06,.772,.096,surface(0x3d2117)).rotation.y=-.105;
  const bookRefs=[];
  for(const [side,x] of [-.173,.053].entries())bookRefs.push(paper(group,.226,.314,x,.787,.096,-.105,pageTexture(side,'first','en'),0xDAC7A8));
  const plan=paper(group,.37,.268,.364,.77,-.066,-.165,planTexture());
  const mugModel=models.mug?fitModel(models.mug,{height:.088,width:.112,depth:.090}):null;
  if(mugModel){mugModel.position.set(.712,.76,.015);mugModel.rotation.y=-.45;group.add(mugModel);}
  else{
    add(new THREE.Mesh(new THREE.CylinderGeometry(.039,.033,.076,20),clay),.712,.798,.015);
    const rim=add(new THREE.Mesh(new THREE.TorusGeometry(.039,.0028,8,24),warm),.712,.836,.015);rim.rotation.x=Math.PI/2;
    const ear=add(new THREE.Mesh(new THREE.TorusGeometry(.019,.0036,8,18,Math.PI),clay),.751,.800,.015);ear.rotation.z=-Math.PI/2;
  }
  const pen=add(new THREE.Mesh(new THREE.CylinderGeometry(.005,.004,.155,10),surface(0x262223,{roughness:.39})),.29,.775,.175);pen.rotation.set(Math.PI/2,0,.56);
  const glassesModel=models.glasses?fitWidth(models.glasses,.148,.055,.142):null;
  if(glassesModel){glassesModel.position.set(-.372,.766,-.131);glassesModel.rotation.y=.24;group.add(glassesModel);}
  else{
    const spectacles=surface(0x7c5e3c,{roughness:.36,metalness:.72});
    for(const x of [-.406,-.338]){const frame=add(new THREE.Mesh(new THREE.TorusGeometry(.025,.0022,8,24),spectacles),x,.777,-.131);frame.rotation.x=-Math.PI/2;}
    box(group,.019,.003,.003,-.372,.777,-.131,spectacles,false);
  }
  const frame=box(group,.12,.16,.018,-.63,.836,.195,timber);
  frame.rotation.x=-.22;
  const photo=new THREE.Mesh(new THREE.PlaneGeometry(.100,.138),surface(0xffffff,{map:photoMap??photograph(),emissive:0x877257,emissiveIntensity:.035}));
  photo.position.z=.010;frame.add(photo);

  const record=fitWidth(models.turntable,.46,.16,.35);
  let disk=null,needle=null;
  if(record){record.position.set(.475,.76,-.302);group.add(record);}
  else{
    box(group,.40,.044,.27,.475,.78,-.302,wood);
    disk=add(new THREE.Mesh(new THREE.CylinderGeometry(.092,.092,.006,44),surface(0x252228,{roughness:.44})),.422,.818,-.30);
    const recordLabel=new THREE.Mesh(new THREE.CircleGeometry(.031,20),surface(0x927a55));recordLabel.rotation.x=-Math.PI/2;recordLabel.position.y=.0032;disk.add(recordLabel);
    needle=new THREE.Group();needle.position.set(.59,.834,-.38);group.add(needle);
    box(needle,.022,.012,.12,0,0,.052,warm,false);
  }
  const clockPivot=new THREE.Group();clockPivot.position.set(-.305,.76,-.316);group.add(clockPivot);
  const clock=models.clock?fitModel(models.clock,{height:.155,width:.175,depth:.112}):null;
  let clockHands=[];
  if(clock){
    // Tilt the real V2Fun PBR brass clock slightly back so its authentic Roman-numeral dial
    // faces the desk camera cleanly with zero intersecting procedural pancake mesh.
    clock.rotation.x=-.32;
    clockPivot.add(clock);
  }else{
    add(new THREE.Mesh(new THREE.SphereGeometry(.062,20,14),brass),-.305,.834,-.316);
    const dialTex=paint(256,256,(ctx,w,h)=>{
      ctx.fillStyle='#D5BA90';ctx.beginPath();ctx.arc(w/2,h/2,122,0,6.3);ctx.fill();
      ctx.fillStyle='#382A21';ctx.font='18px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';
      for(let i=1;i<=12;i++)ctx.fillText(String(i),128+Math.sin(i/12*6.283)*90,128-Math.cos(i/12*6.283)*90);
    });
    const dial=add(new THREE.Mesh(new THREE.CircleGeometry(.052,36),surface(0xe6d0a1,{map:dialTex,roughness:.74,transparent:true})), -.305,.835,-.258);
    clockHands=[.027,.041].map((l,i)=>{const pivot=new THREE.Group();pivot.position.z=.0015+i*.0009;
      box(pivot,.0036-i*.001,l,.002,0,l*.49,0,surface(0x403329),false);dial.add(pivot);return pivot;});
  }
  const photos=Array.from({length:4},(_,i)=>{
    const x=.50+(.044*i),z=.165+(.028*i),ref=paper(group,.100,.125,x,.775+i*.0016,z,(-.27+.18*i),null,0xebe0ca);
    const picture=paper(ref.holder,.082,.086,0,.0014,-.008,0,null,0xb9b3a5);
    return {ref,picture,fanned:[x,z,-.27+.18*i],addedAt:-100};
  });
  const proxies=[];
  for(const [id,w,d,x,z,y] of [['diary',.45,.34,-.06,.10,.799],['plan',.34,.23,.35,-.053,.790],['polaroids',.23,.19,.60,.21,.796],['clock',.16,.155,-.305,-.315,.818],['turntable',.44,.288,.474,-.30,.820],['glasses',.133,.14,-.372,-.133,.805]]){
    const hit=new THREE.Mesh(new THREE.BoxGeometry(w, .08,d),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.set(x,y,z);hit.userData.id=id;group.add(hit);proxies.push(hit);
  }
  const printHit=proxies.find(o=>o.userData.id==='polaroids');
  let ending=false,endingAge=0,bookMode='first',bookLang='en';
  const openPrint=i=>[.290+(i%2)*.156,.100+Math.floor(i/2)*.133,.09-i*.046];
  function setDiary(mode,lang){
    if(mode===bookMode&&lang===bookLang)return;
    bookMode=mode;bookLang=lang;
    bookRefs.forEach(({mesh},i)=>{mesh.material.map.dispose();mesh.material.map=pageTexture(i,mode,lang);});
  }
  function showPhoto(i,canvas,t){
    const target=photos[i];target.addedAt=t;
    target.picture.mesh.material.map?.dispose();
    target.picture.mesh.material.map=canvas?new THREE.CanvasTexture(canvas):null;
    if(canvas)target.picture.mesh.material.map.colorSpace=THREE.SRGBColorSpace;
    target.picture.mesh.material.needsUpdate=true;
  }
  function finish(on){ending=on;endingAge=0;}
  function update(t,dt){
    if(ending){endingAge+=dt;if(disk)disk.rotation.y+=dt*.95;}
    if(needle)needle.rotation.y=THREE.MathUtils.damp(needle.rotation.y,ending?-.64:.41,3,dt);
    const minuteEase=THREE.MathUtils.smoothstep(endingAge,.30,1.25);
    if(clockHands.length===2){clockHands[0].rotation.z=.0085*(1-minuteEase);clockHands[1].rotation.z=Math.PI/30*(1-minuteEase);}
    // Gentle midnight chime vibration on the brass twin-bell clock when 12:00 strikes
    const ring=ending&&endingAge>1.1&&endingAge<2.6?Math.sin(endingAge*46)*.038*(1-(endingAge-1.1)/1.5):0;
    clockPivot.rotation.z=ring;
    const k=1-Math.exp(-dt*3.7);
    plan.holder.position.z=THREE.MathUtils.lerp(plan.holder.position.z,ending?-.114:-.066,k);
    pen.position.x=THREE.MathUtils.lerp(pen.position.x,ending?-.47:.29,k);
    pen.position.z=THREE.MathUtils.lerp(pen.position.z,ending?.12:.175,k);
    printHit.position.set(ending?.365:.60,.796,ending?.166:.21);printHit.scale.z=ending?1.36:1;
    photos.forEach(({ref,picture,fanned,addedAt},i)=>{
      // A print block next to the book stays above the captions and menu in
      // portrait as well as wide views. Pull the plan and pen clear first.
      const dest=ending?openPrint(i):fanned;
      ref.holder.position.x=THREE.MathUtils.lerp(ref.holder.position.x,dest[0],k);
      ref.holder.position.z=THREE.MathUtils.lerp(ref.holder.position.z,dest[1],k);
      ref.holder.rotation.y=THREE.MathUtils.lerp(ref.holder.rotation.y,dest[2],k);
      const amount=picture.mesh.material.map?THREE.MathUtils.smoothstep(t-addedAt,0,3):0;
      picture.mesh.material.color.setRGB(.58+amount*.42,.55+amount*.39,.48+amount*.35);
    });
  }
  return {group,proxies,setDiary,showPhoto,finish,update,get clock(){return endingAge>=1.25?'12:00':'11:59';},
    get spread(){return ending&&photos.every(({ref},i)=>{const [x,z]=openPrint(i);return Math.abs(ref.holder.position.x-x)<.008&&Math.abs(ref.holder.position.z-z)<.008;});}};
}
