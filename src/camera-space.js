import * as T from 'three';
import { cityExtent, nearShore } from './city-layout.js';
import { tunnelBounds, tunnelEdge, tunnelHeight, tunnelX } from './transport-plan.js';

export const eyeHeight=1.68;
export const groundSpawn=[0,pedestrianHeight(0,67.6),67.6];
export const flightLimits={min:[cityExtent[0]+40,2,cityExtent[1]+40],max:[cityExtent[2]-40,1050,cityExtent[3]-40]};
const footLimits={min:[-680,-12,-344],max:[540,12,775]};

function bounds(points){
  return points.reduce(([a,b,c,d],[x,z])=>[Math.min(a,x),Math.min(b,z),Math.max(c,x),Math.max(d,z)],
    [Infinity,Infinity,-Infinity,-Infinity]);
}
function intersects(point,volume,r){
  const {x,y,z}=point;
  const [left,back,right,front]=volume.box;
  if(y<volume.min-r||y>volume.max+r||x<left-r||x>right+r||z<back-r||z>front+r)return false;
  if(!volume.points)return true;
  let inside=false;
  const polygon=volume.points;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[j],[c,d]=polygon[i];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
    const dx=c-a,dz=d-b,size=dx*dx+dz*dz;
    if(size){
      const t=T.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/size,0,1);
      if((x-a-t*dx)**2+(z-b-t*dz)**2<r*r)return true;
    }
  }
  return inside;
}
export function pedestrianHeight(x,z){
  if(Math.abs(x)<17.25&&z>=58.45&&z<=65)return .34+eyeHeight;
  if(Math.abs(x)<20.5&&z>=65&&z<=71)return eyeHeight+T.MathUtils.lerp(.34,.19,(z-65)/6);
  return eyeHeight+(((x/56)**2+((z-93)/31)**2<=1)?.28:Math.abs(x)>182||z<-79||z>140?-.12:.025);
}
export function createCameraSpace(complex,city,openings){
  const site=[{points:Array.from({length:56},(_,i)=>[34.3*Math.cos(i*Math.PI/28),93+24.3*Math.sin(i*Math.PI/28)]),min:-2,max:1.8},
    ...openings.slice(0,2).map(([a,b,c,d])=>({box:[a-1.1,b-1,c+1.1,d+1],min:-4,max:5.8})),
    ...openings.slice(2).map(box=>({box,min:-9,max:2.1}))];
  const volumes=[...complex.children.flatMap(child=>child.userData.cameraVolumes??[]),...city.userData.cameraVolumes,...site]
    .map(volume=>({...volume,box:volume.box??bounds(volume.points)}));
  const tile=44;
  const cells=new Map();
  for(const volume of volumes){
    const [a,b,c,d]=volume.box.map((v,i)=>Math.floor((v+(i<2?-1:1))/tile));
    for(let x=a;x<=c;x++)for(let z=b;z<=d;z++){
      const key=x+':'+z;
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(volume);
    }
  }
  function blocked(point,r=.72){
    return (cells.get(Math.floor(point.x/tile)+':'+Math.floor(point.z/tile))??[]).some(v=>intersects(point,v,r));
  }
  const probe=new T.Vector3();
  function segment(start,end,r=.72){
    const n=Math.ceil(start.distanceTo(end)/.7);
    for(let i=1;i<=n;i++)if(blocked(probe.lerpVectors(start,end,i/n),r))return false;
    return true;
  }
  function travel(position,goal,kind){
    const range=kind==='walk'?footLimits:flightLimits;
    const desired=goal.clone().clamp(new T.Vector3(...range.min),new T.Vector3(...range.max));
    const onTunnelFloor=position.y<1.15||position.z<tunnelEdge.covered[0]||position.z>tunnelEdge.covered[1];
    const inBore=point=>Math.abs(point.x-tunnelX)<8.22&&point.z>=tunnelBounds[0]&&point.z<=tunnelBounds[1];
    const level=point=>{
      if(kind==='walk'){
        const deck=Math.abs(point.x)<11?21.3:Math.abs(point.x+305)<7.5?16.15:0;
        point.z=Math.max(nearShore(point.x)+.75-deck,point.z);
        point.y=onTunnelFloor&&inBore(point)?tunnelHeight(point.z)+eyeHeight:pedestrianHeight(point.x,point.z);
      }
      return point;
    };
    level(desired);
    const r=kind==='walk'?.36:.72;
    const grounded=(from,to)=>{
      if(kind!=='walk')return true;
      const count=Math.ceil(from.distanceTo(to)/.8);
      for(let i=1;i<=count;i++){
        const point=from.clone().lerp(to,i/count);
        const adjusted=level(point.clone());
        if(adjusted.z>point.z+.011||Math.abs(adjusted.y-point.y)>1.05)return false;
      }
      return true;
    };
    if(grounded(position,desired)&&segment(position,desired,r))return desired;
    const result=position.clone();
    for(const axis of ['x','y','z']){
      if(axis==='y'&&kind==='walk')continue;
      const trial=result.clone();trial[axis]=desired[axis];level(trial);
      if(grounded(result,trial)&&segment(result,trial,r))result.copy(trial);
    }
    return result;
  }
  function escape(point,safe){
    for(const radius of [0,1.5,3,6,12,24,48,84]){
      for(let i=0;i<(radius?20:1);i++){
        const angle=i*Math.PI/10;
        const exit=point.clone().add(new T.Vector3(radius*Math.cos(angle),0,radius*Math.sin(angle)));
        const upper=exit.clone().setY(safe);
        if(!blocked(exit)&&segment(point,exit)&&segment(exit,upper))return [exit,upper];
      }
    }
    return null;
  }
  function route(start,goal){
    if(blocked(goal))return null;
    if(segment(start,goal))return [goal.clone()];
    // A walking pose may be closer to a wall than the flight clearance. Retreat on foot before climbing.
    if(blocked(start)&&!blocked(start,.36)&&start.y<3){
      const plaza=new T.Vector3(...groundSpawn);
      if(segment(start,plaza,.36)){
        const remaining=route(plaza,goal);
        if(remaining)return [plaza,...remaining];
      }
    }
    if(start.y<1&&Math.abs(start.x-tunnelX)<8.22){
      for(const end of tunnelBounds.toSorted((a,b)=>Math.abs(start.z-a)-Math.abs(start.z-b))){
        const count=Math.ceil(Math.abs(end-start.z)/4),passage=[];
        for(let i=1;i<=count;i++){
          const z=T.MathUtils.lerp(start.z,end,i/count);
          passage.push(new T.Vector3(start.x,tunnelHeight(z)+eyeHeight,z));
        }
        const exit=passage.at(-1)?.clone().setY(2);
        if(!exit)continue;
        const outer=route(exit,goal);
        if(outer)return [...passage,exit,...outer];
      }
      return null;
    }
    const safe=Math.max(330,start.y,goal.y);
    const a=escape(start,safe),b=escape(goal,safe);
    if(!a||!b||!segment(a[1],b[1]))return null;
    return [...a,...b.reverse(),goal.clone()].filter((point,i,all)=>point.distanceTo(i?all[i-1]:start)>.001);
  }
  return {blocked,segment,travel,route};
}
