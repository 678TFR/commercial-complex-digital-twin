import { T,V,box,ball,cylinder,flow,group,label,link,mark,material,room,smoke,tube,windowGlass,colors as C } from './pro-scene-kit.js';

const blue=0x397fa4, red=0xaf5460, steel=0x91a9b9;
function valve(parent,x,y,z,id){
  const unit=group(parent,x,y,z);if(id)mark(unit,id);
  const flange=cylinder(unit,0,0,0,.58,.37,steel);flange.rotation.z=Math.PI/2;
  cylinder(unit,0,.48,0,.12,.70,steel);
  const handle=group(unit,0,.84,0);
  const wheel=new T.Mesh(new T.TorusGeometry(.40,.08,8,20),material(C.amber));wheel.rotation.x=Math.PI/2;handle.add(wheel);
  box(handle,0,0,0,.69,.09,.09,C.amber);box(handle,0,0,0,.09,.09,.69,C.amber);
  return handle;
}
function pump(scene,x,z,id,name){
  const g=mark(group(scene,x,0,z),id);
  box(g,0,.19,0,4.4,.38,2.6,C.dark);
  const motor=cylinder(g,.7,.93,0,.68,2.3,blue);motor.rotation.z=Math.PI/2;
  const volute=cylinder(g,-.94,.92,0,.84,.8,red);volute.rotation.z=Math.PI/2;
  const rotor=group(g,1.86,.93,0);
  const face=cylinder(rotor,0,0,0,.57,.20,C.dark);face.rotation.z=Math.PI/2;
  for(let i=0;i<6;i++){const blade=box(rotor,.115,0,0,.035,.93,.062,steel);blade.rotation.x=i*Math.PI/6;}
  for(let i=0;i<8;i++){const flange=cylinder(g,-.35+i*.26,.93,0,.73,.071,steel);flange.rotation.z=Math.PI/2;}
  const lamp=ball(g,.7,1.73,0,.125,C.teal,true);lamp.material=lamp.material.clone();
  label(g,name,0,2.55,0,4.3);
  return {rotor,lamp};
}
export function water(scene){
  room(scene,42,27,5);
  const tank=mark(group(scene,-14,0,-5.6),'WT-01');
  box(tank,0,.22,0,7,.44,5.7,C.dark);box(tank,0,2.15,-2.6,6.7,4.2,.23,steel);
  box(tank,0,4.27,0,6.7,.24,5.3,steel);
  for(const x of [-3.32,3.32])box(tank,x,2.15,0,.24,4.25,5.3,steel);
  windowGlass(tank,0,2.16,2.62,6.3,3.78);
  const fill=box(tank,0,1.64,0,6,2.8,4.96,new T.MeshStandardMaterial({color:0x397ba2,transparent:true,opacity:.63}));
  label(tank,'消防水箱',0,4.87,0,5);
  const primary=pump(scene,-5,-1,'WT-02','消防主泵');const standby=pump(scene,-5,5.7,'WT-03','备用泵');
  const outlet=valve(scene,1,3.65,-1,'WT-04');valve(scene,1,2.45,5.7);valve(scene,-11,1,-5.6);
  const gauge=mark(group(scene,4,4.85,-1.1),'WT-05');
  link(scene,[4,3.65,-1.1],[4,4.85,-1.1],.11,steel);
  const rim=cylinder(gauge,0,0,0,.59,.18,C.dark);rim.rotation.x=Math.PI/2;
  const dial=cylinder(gauge,0,0,.10,.49,.065,C.white);dial.rotation.x=Math.PI/2;
  const hand=group(gauge,0,0,.18);box(hand,0,.20,0,.06,.42,.043,C.red,true);
  for(let i=0;i<9;i++){const a=i*Math.PI*2/11;const notch=box(gauge,Math.sin(a)*.37,Math.cos(a)*.37,.162,.028,.085,.012,C.dark);notch.rotation.z=-a;}
  label(gauge,'出水压力',0,1.03,0,4.45);
  const paths=[
    tube(scene,[[-10.7,1,-5.6],[-8.1,1,-5.6],[-8.1,1,5.7],[-6.3,1,5.7]],.32,blue),
    tube(scene,[[-8.1,1,-1],[-6.35,1,-1]],.29,blue),
    tube(scene,[[-5.94,1,-1],[-5.94,3.65,-1],[8.5,3.65,-1],[8.5,5.4,-1],[18,5.4,-1]],.30,red),
    tube(scene,[[-5.94,1,5.7],[-5.94,2.45,5.7],[5.7,2.45,5.7],[5.7,3.65,5.7],[5.7,3.65,-1]],.26,red),
    tube(scene,[[8.5,5.4,-1],[8.5,5.4,-8],[17.6,5.4,-8]],.21,red),
    tube(scene,[[13.7,5.4,-8],[13.7,5.4,8],[17.6,5.4,8]],.18,red),
    tube(scene,[[8.5,3.65,-1],[10.5,3.65,-1],[10.5,2.3,2],[17,2.3,2]],.20,blue),
    tube(scene,[[17,2.3,2],[17,2.3,8],[17,3.80,8]],.17,blue),
  ];
  const dots=paths.map((p,i)=>flow(scene,p,i<2?C.cyan:C.teal,i<4?19:15,.11));
  const sprinkler=mark(group(scene,0,0,0),'WT-06');
  const sprays=[];
  for(const [x,z] of [[10.2,-8],[14,-8],[17.4,-8],[13.7,4.4],[17.3,8],[13.7,-3.5]]) {
    link(sprinkler,[x,5.4,z],[x,4.92,z],.09,red);
    const head=cylinder(sprinkler,x,4.88,z,.22,.12,C.amber);
    head.material=material(C.amber,true);
    for(const side of [-1,1]) {
      const curve=new T.QuadraticBezierCurve3(V(x,4.89,z),V(x+side*.55,4.34,z+.14),V(x+side*.96,2.22,z+.45));
      sprays.push(flow(sprinkler,curve,C.cyan,8,.056));
    }
  }
  label(scene,'高位喷淋支路',14,6.14,4.3,6.1);
  return {target:[0,1.5,0],distance:58,update(t,s){
    const live=s.incident?.effects,pump=live?live.pump:!s.aux;
    const pressure=live?.pressure??(.65-s.level*.17);
    primary.rotor.rotation.x=pump?t*11:0;standby.rotor.rotation.x=!live&&s.aux?t*11:0;
    primary.lamp.material.color.setHex(s.incident?.faults.pump?C.red:pump?C.teal:C.amber);standby.lamp.material.color.setHex(!live&&s.aux?C.teal:0x4e6572);
    outlet.rotation.y=live?(live.sprinkler?1.08:.08):(s.level===2?1.1:s.level===1?.55:0);
    hand.rotation.z=pressure*2.45+Math.sin(t*3)*.032;
    fill.scale.y=live?1-(live.pump?t*.002:0):1-s.level*.082;fill.position.y=.21+1.43*fill.scale.y;
    dots.forEach((f,i)=>f(t,pressure<.3?.65:1.45,live?pump&&i!==3:(i!==2||!s.aux)&&(i!==3||s.aux)));
    sprays.forEach(f=>f(t,pressure<.3?.82:1.8,live?live.sprinkler:s.level>0));
  }};
}

export function electric(scene){
  room(scene,35,22,5.4);
  const cabinets=[];const circuits=[];
  const ids=['ELC-01','ELC-02','ELC-03'];
  for(let i=0;i<3;i++){
    const x=-10+i*8.25;const g=mark(group(scene,x,0,-4),ids[i]);
    box(g,0,.21,0,5.3,.42,3.15,C.dark);
    box(g,0,2.35,-1.43,5.2,4.65,.27,steel);box(g,0,4.67,0,5.2,.21,3.04,C.trim);
    for(const d of [-1,1])box(g,d*2.54,2.43,0,.23,4.62,3,steel);
    for(let row=0;row<4;row++){
      box(g,0,1+row*.90,.15,4.8,.14,2.45,C.trim);
      for(let j=0;j<4;j++){
        box(g,-1.75+j*1.18,1.38+row*.9,.54,.65,.56,.4,C.dark);
        box(g,-1.75+j*1.18,1.55+row*.9,.77,.15,.073,.045,(row+j)%2?C.teal:C.amber,true);
      }
    }
    const hinge=group(g,-2.56,0,1.49);
    box(hinge,2.5,2.44,0,5,4.51,.18,C.wall);
    windowGlass(hinge,2.5,2.85,.12,3.31,2.13);
    box(hinge,4.57,2.24,.18,.25,.64,.19,C.white);
    label(g,['进线柜','动力柜','消防负荷柜'][i],0,5.33,0,4.6);
    const local=group(scene,0,0,0);
    for(let j=0;j<3;j++){
      const path=tube(local,[[x-.9+j*.54,4.5,-4],[x-.9+j*.54,6.05+j*.30,-4],[x-.9+j*.54,6.05+j*.30,-8.1],[12.4,6.05+j*.30,-8.1]],.105,[C.cyan,C.teal,C.gold][j]);
      const wire=flow(scene,path,i===1?C.red:C.teal,14,.082);circuits.push([i,wire]);
    }
    cabinets.push(hinge);
  }
  const probe=mark(group(scene,-2.32,6.36,-6.8),'ELC-04');
  box(probe,0,0,0,.76,.38,.81,C.amber,true); label(probe,'电缆测温',-.1,.92,0,4);
  const hotspot=ball(scene,-1.97,6.42,-7.98,.55,C.red,true);hotspot.material=hotspot.material.clone();
  return {target:[0,2,-2],distance:48,update(t,s,dt){
    cabinets.forEach((g,i)=>{
      const target=s.aux&&(s.selected===ids[i]||(s.selected==='ELC-04'&&i===1))?-1.28:0;
      g.rotation.y=T.MathUtils.lerp(g.rotation.y,target,Math.min(1,(dt||.016)*6));
    });
    circuits.forEach(([i,f])=>f(t,s.level>0&&i===1?2.5:1,s.level>0&&i===1));
    hotspot.visible=s.incident?s.incident.heat>.08:s.level>0;
    hotspot.scale.setScalar(.65+(s.incident?s.incident.heat*.5:s.level*.24)+Math.sin(t*6)*.17);
  }};
}

export function exhaust(scene){
  room(scene,39,24,4.6);
  for(const x of [-12,0,12]) {
    box(scene,x,3.8,-3,7.9,.17,16,C.trim);box(scene,x,4.0,-2.8,2,.17,1.05,C.white,true);
  }
  box(scene,6,2.2,-5.3,5.9,4.4,.35,C.wall);windowGlass(scene,6,2.1,-5.04,4.3,2.8);
  const fan=mark(group(scene,-13,2.75,3.6),'EXH-01');
  box(fan,0,-2.52,0,4.4,.43,4.15,C.dark);
  const casing=new T.Mesh(new T.TorusGeometry(1.48,.20,12,28),material(steel));casing.rotation.y=Math.PI/2;fan.add(casing);
  const rotor=group(fan,0,0,0);
  const hub=cylinder(rotor,0,0,0,.39,.73,colorsForHub());hub.rotation.z=Math.PI/2;
  function colorsForHub(){return 0x4a667a;}
  for(let i=0;i<8;i++){const g=group(rotor);g.rotation.x=i*Math.PI/4;const blade=box(g,0,.88,0,.19,.92,.51,0x739bb2);blade.rotation.y=.2;}
  label(fan,'排烟风机',0,2.15,0,5);
  const transparent=new T.MeshPhysicalMaterial({color:0x7596a1,opacity:.30,transparent:true,depthWrite:false,side:T.DoubleSide,roughness:.68});
  const ducts=[
    [-5.8,2.75,3.6,11.7,2.1,2.45], [3.4,2.75,3.6,6.7,2.1,2.45], [6.6,3.0,-1.1,2.3,2.45,9.6],
    [13.2,3.1,-5.8,13.1,1.66,2.05], [15.2,3.1,-.6,2.1,1.62,10.42],
  ];
  for(const [x,y,z,w,h,d] of ducts){
    box(scene,x,y,z,w,h,d,transparent); const e=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w,h,d)),new T.LineBasicMaterial({color:0x83b1c9}));
    e.position.set(x,y,z);scene.add(e);
  }
  const blades=mark(group(scene,-.5,2.75,3.6),'EXH-02');
  const dampers=[];
  for(let i=0;i<4;i++)dampers.push(box(blades,0,-.69+i*.45,0,.12,.40,2.09,C.amber));
  label(blades,'排烟风阀',0,1.66,0,5);
  const grille=mark(group(scene,15.2,2.11,4.53),'EXH-03');
  for(let i=0;i<7;i++)box(grille,-.8+i*.266,0,0,.12,.14,1.2,steel);
  const sensor=mark(group(scene,7,3.7,-1),'EXH-04');ball(sensor,0,0,0,.27,C.amber,true);
  const routes=[
    tube(scene,[[-12,2.75,3.6],[6.5,2.75,3.6],[6.5,3,-5.8],[18,3.1,-5.8]],.068,C.cyan),
    tube(scene,[[6.5,3,-5.8],[15.2,3,-5.8],[15.2,3,4.5],[15.2,1.8,4.5]],.062,C.cyan),
  ];
  const streams=routes.map(path=>flow(scene,path,C.teal,31,.115));
  const cloud=smoke(scene,[9,1.1,1]);
  return {target:[0,1,0],distance:55,update(t,s){
    const moving=s.incident?s.incident.effects.fan:!s.aux&&s.level!==2;
    rotor.rotation.x=moving?t*(s.level===1?5:11):t;
    dampers.forEach(blade=>blade.rotation.z=s.incident?(moving?1.47:0):s.level===2?0:s.level===1?.48:1.47);
    streams.forEach(f=>f(t,s.level===1?.58:1.35,moving));
    cloud(t,s.incident?Math.min(1,s.incident.smoke/63):s.level===2?1:s.level===1?.57:.045,moving?1:0);
  }};
}
