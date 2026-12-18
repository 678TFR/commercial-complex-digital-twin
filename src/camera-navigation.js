import * as T from 'three';
import { eyeHeight, flightLimits, groundSpawn, pedestrianHeight } from './camera-space.js';
import { nearShore, wheelSite } from './city-layout.js';
import { interchange, tunnelEdge, tunnelHeight, tunnelX } from './transport-plan.js';

const up=new T.Vector3(0,1,0);
const vector=values=>new T.Vector3(...values);
const direction=(from,to)=>to.clone().sub(from).normalize();
const keys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight']);

export const cruiseRoutes={
  city:{duration:67,stops:[
    [[-550,365,690],[0,46,0]],[[-650,320,190],[25,35,-180]],[[-680,342,-406],[220,24,-480]],
    [[-360,351,-822],[170,32,-520]],[[270,360,-895],[170,29,-340]],[[835,390,-725],[175,32,-335]],
    [[840,385,-250],[0,34,-120]],[[660,400,640],[0,42,-130]],[[80,430,850],[0,30,-150]],
  ]},
  complex:{duration:58,stops:[
    [[355,204,520],[0,66,10]],[[232,138,220],[0,90,3]],[[206,115,68],[38,90,-9]],
    [[211,138,-92],[18,101,-13]],[[15,181,-103],[0,100,-7]],[[-183,110,-108],[-50,72,-10]],
    [[-195,64,74],[-77,25,52]],[[-120,51,109],[-42,14,82]],[[0,47,117],[0,11,80]],
    [[113,59,105],[84,25,47]],[[197,81,79],[126,34,18]],[[242,244,89],[39,39,14]],
    [[205,390,272],[0,22,18]],
  ]},
  waterfront:{duration:65,stops:[
    [[-640,128,-351],[-295,7,-295]],[[-360,102,-378],[-245,6,-299]],
    [[-35,102,-441],[140,9,-309]],[[284,82,-425],[wheelSite.x,25,wheelSite.z]],[[567,108,-457],[wheelSite.x,25,wheelSite.z]],
    [[830,166,-470],[570,31,-629]],[[1040,250,-196],[485,22,-313]],[[510,355,412],[0,30,-120]],
  ]},
  safety:{duration:61,stops:[
    [[0,96,225],[0,10,81]],[[-110,68,142],[-93,5,111]],[[-173,62,122],[-127,4,109]],
    [[-200,76,38],[-105,18,27]],[[-186,111,-108],[-54,71,-10]],[[0,181,-105],[0,100,8]],
    [[193,115,-95],[133,27,22]],[[202,77,78],[153,12,43]],[[100,38,122],[109,2,121]],[[25,115,185],[0,14,65]],
  ]},
};
export function cruisePath(defaultPose,kind='complex'){
  const {stops,duration}=cruiseRoutes[kind]??cruiseRoutes.complex;
  const complete=[...stops,[[...defaultPose.position],[...defaultPose.target]]];
  const positions=new T.CatmullRomCurve3(complete.map(([p])=>vector(p)));
  const targets=new T.CatmullRomCurve3(complete.map(([,t])=>vector(t)));
  positions.arcLengthDivisions=900;
  return {duration,at(progress){const u=positions.getUtoTmapping(progress);return {position:positions.getPoint(u),target:targets.getPoint(u)};}};
}

export function mountCameraNavigation({camera,controls,canvas,space,pose,requestFrame,onMode}){
  const held=new Set();
  const movement=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3(),velocity=new T.Vector3();
  let state='orbit',motion=null,tour=null,last=0,viewTarget=controls.target.clone(),drag=null,lookDistance=1;
  let speed=1, paused=false, progress=0, surface=true, enabled=true;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  canvas.tabIndex=0;
  const manual=()=>state==='fly'||state==='walk';
  const lock=()=>document.pointerLockElement===canvas;
  function release(){drag=null;held.clear();velocity.set(0,0,0);if(lock())document.exitPointerLock();}
  function setState(next){
    if(next!==state)release();
    state=next;controls.enabled=next==='orbit'&&!motion;
    onMode(next,paused,progress,Boolean(motion));requestFrame();
  }
  function arrive(position,target,next,smooth=true){
    tour=null;paused=false;progress=0;
    const start=camera.position.clone();
    if(surface&&start.y>=1&&start.y<1.5)start.setY(2);
    const route=surface&&smooth?space.route(start,position):[position.clone()];
    if(!route)return false;
    const startDirection=direction(camera.position,viewTarget);
    const endDirection=direction(position,target);
    if(surface&&camera.position.y>=1&&camera.position.y<1.5)camera.position.copy(start);
    if(!smooth){
      camera.position.copy(position);viewTarget.copy(target);motion=null;
      controls.target.copy(target);setState(next);return true;
    }
    motion={points:[start,...route],startDirection,endDirection,target:target.clone(),next,time:0};
    motion.lengths=motion.points.slice(1).map((p,i)=>p.distanceTo(motion.points[i]));
    motion.distance=motion.lengths.reduce((a,b)=>a+b,0);
    motion.duration=reduced?.35:T.MathUtils.clamp(.68+motion.distance/530,.85,3.1);
    setState('transition');return true;
  }
  function orient(name,smooth=true){const p=pose(name);return arrive(p.position,p.target,'orbit',smooth);}
  function begin(kind,route){
    if(kind==='cruise'){
      const path=cruisePath(pose(route?'city':'overview'),route);
      const first=path.at(0);
      if(arrive(first.position,first.target,'cruise'))tour=path;
    }else if(kind==='junctionwalk'){
      const x=interchange.x+37,z=interchange.z+36,y=pedestrianHeight(x,z);
      arrive(new T.Vector3(x,y,z),new T.Vector3(interchange.x,7,interchange.z),'walk');
    }else if(kind==='tunnelwalk'){
      const x=tunnelX+7.15,z=tunnelEdge.covered[0]-12,y=tunnelHeight(z)+eyeHeight;
      arrive(new T.Vector3(x,y,z),new T.Vector3(tunnelX+1.7,y-.10,z+27),'walk');
    }else if(kind==='walk'||kind==='waterwalk'){
      const x=-266,z=nearShore(x)+7.9;
      const p=kind==='walk'?vector(groundSpawn):new T.Vector3(x,pedestrianHeight(x,z),z);
      const t=kind==='walk'?new T.Vector3(0,p.y,55):new T.Vector3(x-23,p.y-.35,z-21);
      arrive(p,t,'walk');
    }else if(kind==='fly'){
      if(state==='walk'){
        const launch=camera.position.z<-220?camera.position.clone().setY(38):vector(groundSpawn).setY(36);
        const target=launch.clone().add(new T.Vector3(0,-.32,-1));
        arrive(launch,target,'fly');return;
      }
      const bounded=camera.position.clone().clamp(vector(flightLimits.min),vector(flightLimits.max));
      if(bounded.distanceToSquared(camera.position)>.001){
        const target=bounded.clone().add(direction(camera.position,viewTarget));
        arrive(bounded,target,'fly');return;
      }
      motion=null;tour=null;paused=false;
      lookDistance=Math.max(1,camera.position.distanceTo(viewTarget));
      setState('fly');canvas.focus({preventScroll:true});
    }
  }
  function setLook(yaw,pitch){
    camera.getWorldDirection(forward);
    const spherical=new T.Spherical().setFromVector3(forward.clone().negate());
    spherical.theta-=yaw*.0022;spherical.phi=T.MathUtils.clamp(spherical.phi-pitch*.0022,.035,Math.PI-.035);
    viewTarget.copy(camera.position).add(new T.Vector3().setFromSpherical(spherical).negate().multiplyScalar(Math.max(1,lookDistance)));
    camera.lookAt(viewTarget);requestFrame();
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!manual()||event.button!==0)return;
    canvas.focus({preventScroll:true}); drag=[event.clientX,event.clientY]; canvas.setPointerCapture(event.pointerId);
  });
  window.addEventListener('pointermove',event=>{
    if(!manual()||!enabled)return;
    if(lock())setLook(event.movementX,event.movementY);
    else if(drag){setLook(event.clientX-drag[0],event.clientY-drag[1]);drag=[event.clientX,event.clientY];}
  });
  window.addEventListener('pointerup',()=>{drag=null;});
  canvas.addEventListener('dblclick',()=>{
    if(manual()&&canvas.requestPointerLock){try{canvas.requestPointerLock()?.catch?.(()=>{});}catch{/* drag remains available */}}
  });
  document.addEventListener('pointerlockchange',()=>{if(!lock()&&manual())orient('overview');});
  window.addEventListener('keydown',e=>{
    if(!enabled||!surface)return;
    if(e.code==='Escape'&&state!=='orbit'){orient('overview');return;}
    if(!manual()||!keys.has(e.code)||e.ctrlKey||e.metaKey||/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName))return;
    e.preventDefault();held.add(e.code);requestFrame();
  });
  window.addEventListener('keyup',e=>held.delete(e.code));
  window.addEventListener('blur',()=>{held.clear();drag=null;velocity.set(0,0,0);});
  function update(ms){
    const dt=last?Math.min(.06,(ms-last)/1000):0;last=ms;
    if(motion){
      const m=motion;
      const ratio=Math.min(1,(m.time+=dt)/m.duration), eased=ratio*ratio*(3-2*ratio);
      let distance=eased*m.distance,i=0;
      for(;i<m.lengths.length-1&&distance>m.lengths[i];i++)distance-=m.lengths[i];
      if(m.lengths.length){
        const t=m.lengths[i]?distance/m.lengths[i]:1;
        camera.position.lerpVectors(m.points[i],m.points[i+1],t*t*(3-2*t));
      }
      const q0=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(),m.startDirection,up));
      const q1=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(),m.endDirection,up));
      camera.quaternion.copy(q0.slerp(q1,eased));
      viewTarget.copy(camera.position).add(new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion));
      if(ratio===1){
        motion=null;viewTarget.copy(m.target);lookDistance=camera.position.distanceTo(viewTarget);
        controls.target.copy(viewTarget);camera.lookAt(viewTarget);setState(m.next);
        if(manual())canvas.focus({preventScroll:true});
      }
      return true;
    }
    if(state==='cruise'&&tour&&!paused){
      progress=Math.min(1,progress+dt*speed/tour.duration);
      const {position,target}=tour.at(progress);
      if(space.segment(camera.position,position))camera.position.copy(position);
      viewTarget.copy(target);camera.lookAt(target);
      if(progress===1){tour=null;controls.target.copy(target);setState('orbit');}
      else onMode(state,paused,progress,false);
      return true;
    }
    if(manual()){
      camera.getWorldDirection(forward).setY(0).normalize();side.crossVectors(forward,up);
      const axis=(a,b)=>Number(held.has(a))-Number(held.has(b));
      movement.copy(forward).multiplyScalar(axis('KeyW','KeyS')).addScaledVector(side,axis('KeyD','KeyA'));
      if(state==='fly')movement.y=axis('KeyE','KeyQ');
      const fast=held.has('ShiftLeft')||held.has('ShiftRight');
      movement.normalize().multiplyScalar(state==='walk'?(fast?4.6:2.4):(fast?110:44));
      velocity.lerp(movement,1-Math.exp(-dt*10));
      if(velocity.lengthSq()<.0004)return false;
      const previous=camera.position.clone();
      camera.position.copy(space.travel(previous,previous.clone().addScaledVector(velocity,dt),state));
      viewTarget.add(camera.position.clone().sub(previous));camera.lookAt(viewTarget);
      return true;
    }
    if(state==='orbit'){
      const previous=camera.position.clone();controls.update();
      if(surface&&(!space.segment(previous,camera.position)||space.blocked(camera.position)))camera.position.copy(previous);
      if(surface)camera.position.clamp(vector([flightLimits.min[0],1.1,flightLimits.min[2]]),vector([flightLimits.max[0],1450,flightLimits.max[2]]));
      camera.lookAt(controls.target);viewTarget.copy(controls.target);
    }
    return false;
  }
  return {update,orient,arrive,begin,manual,mode:()=>state,setSurface(value){surface=value;},
    currentPose(){return {position:camera.position.clone(),target:controls.target.clone()};},
    setEnabled(value){enabled=value;last=0;if(!value)release();},
    pause(){if(state==='cruise'){paused=!paused;onMode(state,paused,progress,false);requestFrame();}},
    setSpeed(value){speed=value;},reset(){orient('overview');}};
}
