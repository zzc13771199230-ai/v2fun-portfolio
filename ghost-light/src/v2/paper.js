import { seeded } from '../art.js';

export const PRINT = Object.freeze({x:18,y:23,width:228,height:304});
export const BOARD = Object.freeze({width:560,height:350});
export const SNAP_DISTANCE=44;

// Every internal edge is generated exactly once. Adjacent faces traverse the
// same polyline in opposite directions, including the two common junctions.
export function tornPrint(width=PRINT.width,height=PRINT.height){
  const points={NW:[0,0],T:[.59,0],NE:[1,0],R1:[1,.29],R2:[1,.68],SE:[1,1],
    B:[.375,1],SW:[0,1],L2:[0,.74],L1:[0,.31],M1:[.417,.437],M2:[.562,.612]};
  for(const p of Object.values(points)){p[0]*=width;p[1]*=height;}
  const rand=seeded(1989);
  const paths=new Map();
  for(const [a,b] of [['T','M1'],['M1','M2'],['M2','B'],['L1','M1'],['M1','R1'],['L2','M2'],['M2','R2']]){
    const from=points[a],to=points[b],dx=to[0]-from[0],dy=to[1]-from[1],length=Math.hypot(dx,dy);
    const total=Math.ceil(length/6.4),q=[from];
    for(let i=1;i<total;i++){
      const t=i/total,fade=Math.sin(t*Math.PI);
      const zig=((i%2?-.87:.87)*(1.1+rand()*2.5)+Math.sin(t*7.7+length)*1.85+(rand()-.5)*1.15)*fade;
      q.push([from[0]+dx*t-dy/length*zig,from[1]+dy*t+dx/length*zig]);
    }
    q.push(to);paths.set(`${a}/${b}`,q);paths.set(`${b}/${a}`,[...q].reverse());
  }
  const outline=[['NW','T','M1','L1'],['T','NE','R1','M1'],['L1','M1','M2','L2'],
    ['M1','R1','R2','M2'],['L2','M2','B','SW'],['M2','R2','SE','B']];
  return outline.map((face,id)=>{
    const polygon=face.flatMap((a,i)=>{
      const b=face[(i+1)%face.length];return paths.get(`${a}/${b}`)?.slice(0,-1)??[points[a]];
    });
    let twice=0,mx=0,my=0,l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    polygon.forEach(([x,y],i)=>{
      const [nx,ny]=polygon[(i+1)%polygon.length],cross=x*ny-nx*y;
      twice+=cross;mx+=(x+nx)*cross;my+=(y+ny)*cross;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    });
    return {id,polygon,area:twice*.5,centre:[mx/(3*twice),my/(3*twice)],bounds:{l,r,t,b}};
  });
}

export function placeInTray(fragments){
  const stack=[2,1,4,0,3,5];
  const slots=[[337,65],[470,71],[332,172],[469,176],[336,283],[470,285]];
  const twists=[-.068,.062,.047,-.087,.091,-.049];
  return fragments.map(f=>{
    const slot=stack.indexOf(f.id),[x,y]=slots[slot],{l,r,t,b}=f.bounds;
    const rotation=twists[slot],w=r-l,h=b-t;
    const scale=Math.min(.925,119/(w+h*.115),94/(h+w*.115));
    const ox=(l+r)*.5-f.centre[0],oy=(t+b)*.5-f.centre[1],c=Math.cos(rotation),s=Math.sin(rotation);
    return {x:x-(ox*c-oy*s)*scale,y:y-(ox*s+oy*c)*scale,rotation,scale};
  });
}
