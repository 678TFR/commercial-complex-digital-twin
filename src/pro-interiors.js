import { T,V,box,ball,car,cylinder,flow,group,label,link,mark,room,smoke,stairs,tube,windowGlass,exit,colors as C } from './pro-scene-kit.js';

function store(parent,x,z,name,w=7){
  const r=group(parent,x,0,z);
  box(r,0,1.6,-2.6,w,3.2,.23,C.wall);
  for(const d of [-1,1]) {
    box(r,d*w/2,1.6,-.5,.27,3.2,4.2,C.wall);
    windowGlass(r,d*w*.305,1.45,1.64,w*.38,2.9);
  }
  box(r,0,3.07,1.65,w,.47,.54,C.gold);
  box(r,0,2.84,1.94,w*.80,.09,.06,C.amber,true);
  if(name) label(r,name,0,3.58,1.6,w*.64);
  return r;
}
function storefronts(scene,items){ for(const [x,z,name,w] of items) store(scene,x,z,name,w); }
function lamp(scene,x,y,z,w=4){box(scene,x,y,z,w,.12,.25,C.white,true);}
function detector(scene,x,y,z,id,kind){
  const d=mark(group(scene,x,y,z),id);
  cylinder(d,0,0,0,.45,.17,0xdfe9ec);
  cylinder(d,0,-.12,0,.33,.17,kind==='heat'?C.amber:0x879aab);
  const dot=ball(d,0,-.20,.12,.09,C.teal,true); dot.material=dot.material.clone();
  return dot;
}
function alarmBox(scene,x,y,z,id,manual=false){
  const g=mark(group(scene,x,y,z),id);
  box(g,0,0,0,.53,.65,.22,0x993d49);
  const light=box(g,0,.055,.145,.35,.23,.11,manual?C.amber:C.white,true);
  light.material=light.material.clone();
  return light;
}

export function fire(scene){
  room(scene,34,23,5.7);
  storefronts(scene,[[-11,-7,'商铺 A',6.3],[-3.4,-7,'商铺 B',7.4],[5,-7,'商铺 C',7]]);
  box(scene,10.5,4.6,-8,11,.4,6,C.wall);
  box(scene,14,2.2,-5,.42,4.5,.42,C.trim);box(scene,7.6,2.2,-5,.42,4.5,.42,C.trim);
  box(scene,10.5,5,-5,11,.21,.19,C.cyan,true); label(scene,'中庭剖面',11,5.7,-4.2,5.4);
  stairs(scene,10.5,0,1.9,2.8,6.5,4.4,16);
  for(const x of [-11,-4,4]){lamp(scene,x,4,0);box(scene,x,4.12,0,6,.14,.35,C.trim);}
  const detectorA=detector(scene,-4,3.92,0,'FA-01','smoke');
  const detectorB=detector(scene,-3.4,3.65,-6.45,'FA-02','heat');
  label(scene,'走廊烟感',-4,4.6,.6,4.3);
  const manual=alarmBox(scene,1.05,1.55,-5.05,'FA-03',true);
  const bell=alarmBox(scene,7.59,3.59,-4.73,'FA-04');
  const cloud=smoke(scene,[-5,1,-6.5]);
  return {target:[0,1,-1], distance:53, actionLevel:'alert', update(t,s){
    const incident=s.incident;
    const weight=incident?Math.min(1,incident.smoke/65):s.level===2?1:s.level===1?.54:0;
    cloud(t,weight*(.35+Math.min(t/5,.65)));
    const alarm=incident?Boolean(incident.triggered):s.level>0;
    const on=alarm && (Math.floor(t*4)%2===0 || !s.running);
    detectorA.material.color.setHex(incident?.faults.detector?C.amber:on?C.red:C.teal);
    detectorB.material.color.setHex(alarm?C.amber:C.teal);
    bell.material.color.setHex(on?C.red:0x71808c);
    manual.material.color.setHex(s.level===2?C.red:C.amber);
  }};
}

export function garage(scene){
  room(scene,40,24,4.0);
  box(scene,0,.027,0,39,.065,6.8,C.dark);
  for(let x=-18;x<18;x+=3.5) box(scene,x,.072,0,1.5,.034,.11,C.amber);
  const palette=[0x9faaa9,0x5d8ba4,0x744959,0xadc0c9,0x8c705a];
  for(const side of [-1,1]){
    for(let i=0;i<10;i++){
      const x=-17.5+i*3.77,z=side*7.5;
      box(scene,x-1.87,.045,z,.12,.028,5.9,C.white);
      box(scene,x,.045,z+side*2.88,3.7,.028,.11,C.white);
      if((i+(side===1?1:0))%4!==2) car(scene,x,z,palette[i%5]).rotation.y=side<0?0:Math.PI;
    }
  }
  const fireZone=mark(group(scene,-6.2,.02,-7.4),'PK-01');
  box(fireZone,0,.06,0,3.8,.05,.15,C.amber,true);
  const flame=group(fireZone,0,.9,0);
  for(let i=0;i<4;i++){const f=ball(flame,(i-1.5)*.26,.2+i%2*.19,0,.29,C.amber,true);f.scale.set(1,1.6,1);}
  const cloud=smoke(scene,[-6.2,1,-7.4]);
  const sampler=mark(group(scene,-6,0,-1.5),'B2-201');
  box(sampler,0,1.68,0,.48,3.36,.48,C.trim);box(sampler,.22,2.05,.13,.32,.41,.35,C.amber,true);
  label(sampler,'CO 探头',0,3,.2,3.8);
  const hydrant=mark(group(scene,8,0,-11.4),'HY-221');
  box(hydrant,0,1.19,0,.96,2.2,.55,0xb33f4d);windowGlass(hydrant,0,1.62,.3,.65,.57);
  const fan=mark(group(scene,8,3.55,-5.9),'B3-201');
  box(fan,0,0,0,10,1.1,1.35,C.trim);
  box(fan,-4.94,0,0,.23,.91,1.17,C.dark); lamp(scene,6,3.45,3);
  const path=tube(scene,[[3,3.25,-5.9],[-5,3.25,-5.9],[-5,3.25,0]],.06,C.cyan);
  const airflow=flow(scene,path,C.teal,25,.11);
  for(const x of [-15,-8,0,8,16])lamp(scene,x,3.72,0,4.6);
  return {target:[0,0,0],distance:57,update(t,s){
    const ventilating=s.incident?s.incident.effects.fan:s.aux;
    cloud(t,s.incident?Math.min(1,s.incident.smoke/64):s.level===2?.93:s.level===1?.38:0,ventilating?.75:0);
    flame.visible=s.incident?s.incident.flame>.05:s.level===2;
    flame.scale.y=(.73+Math.sin(t*9)*.28)*(s.incident?s.incident.flame:1);
    airflow(t,ventilating?1.9:.8,ventilating);
  }};
}

export function evacuation(scene){
  room(scene,38,24,3.6);
  storefronts(scene,[[-13,-7,'零售区',7],[-4.7,-7,'餐饮区',7.6],[7.3,-7,'展示区',8],[14.5,6,'商铺',5]]);
  const west=exit(scene,-15.7,-7.15,'EV-01');
  west.material=west.material.clone();
  exit(scene,17.2,-7.15,'EV-02');
  label(scene,'西侧楼梯间',-15.7,4,-7.2,4.8); label(scene,'东侧安全出口',17.2,4,-7.2,5);
  stairs(scene,-16,0,-7.6,1.9,3.5,3.1,12); stairs(scene,17.2,0,-7.6,1.9,3.5,3.1,12);
  const esc=mark(group(scene,0,0,7),'EV-04'); stairs(esc,-1,0,0,1.7,5,2.65,17); stairs(esc,1,0,0,1.7,5,2.65,17);
  mark(lampGroup(),'EL-401');
  function lampGroup(){const g=group(scene,0,0,0);for(const x of [-13,-6,0,6,13])lamp(g,x,3.56,-2.4,3);return g;}
  function route(points){
    const curve=new T.CatmullRomCurve3(points.map(a=>V(...a)));
    const line=new T.Line(new T.BufferGeometry().setFromPoints(curve.getPoints(60)),
      new T.LineDashedMaterial({color:C.teal,dashSize:.56,gapSize:.31}));
    line.computeLineDistances(); scene.add(line); return {curve,line};
  }
  const left=route([[0,.11,5],[-5,.11,1],[-15.7,.11,1],[-15.7,.11,-7]]);
  const right=route([[0,.11,5],[5,.11,1],[17.2,.11,1],[17.2,.11,-7]]);
  const people=new T.InstancedMesh(new T.CapsuleGeometry(.20,.64,3,7),new T.MeshStandardMaterial({color:0x9fdbeb}),82);
  people.frustumCulled=false; scene.add(people); const m=new T.Matrix4();
  return {target:[0,0,0],distance:57,update(t,s){
    const incident=s.incident;
    const blocked=incident?incident.faults.exit:s.aux||s.level>0;
    west.material.color.setHex(blocked?C.red:C.teal); left.line.visible=!blocked;
    for(let i=0;i<82;i++){
      const path=blocked||i%2?right:left;
      const initial=incident?.people??[28,38,52][s.level];
      const fraction=incident?incident.evacuated/initial:Math.min(1,Math.max(0,t/35));
      const p=path.curve.getPoint(fraction);
      p.x+=Math.sin(i*4.45)*1.1;p.z+=Math.cos(i*6.7)*1.05;
      const shown=i<Math.round(initial*(1-fraction))?1:0;
      m.makeScale(shown,shown,shown);m.setPosition(p.x,.48,p.z);
      people.setMatrixAt(i,m);
    }
    people.instanceMatrix.needsUpdate=true;
  }};
}

export function video(scene){
  room(scene,32,22,4.4);
  storefronts(scene,[[-10.5,-7,'通道商铺',7],[-2.7,-7,'精品商铺',7],[10,-7,'会展入口',7]]);
  box(scene,7,.06,4,10,.11,7,0x3a566c); box(scene,7,2.6,8.5,10,5,.35,C.wall);windowGlass(scene,7,2.35,8.74,8.2,4);
  stairs(scene,6,0,5,2.6,4.8,2.9,15);
  const feeds=new Map(); const cones=[];
  const cameras=[
    ['CAM-01',[6,4.25,-4],[-1,1.1,5]],
    ['CAM-02',[-12.4,4.1,1.3],[-3.4,1.5,-5]],
    ['CAM-03',[11,4.2,7.5],[3.5,1.25,0]],
  ];
  for(const [id,p,target] of cameras){
    const root=mark(group(scene,...p),id);
    box(root,0,0,0,.82,.49,.53,C.white); ball(root,.42,0,0,.2,C.dark); box(root,0,.48,0,.21,.75,.21,C.trim);
    label(root,id,0,.97,0,3.04);
    const direction=V(...target).sub(V(...p)).normalize();
    const camera=new T.PerspectiveCamera(49,1.55,.24,90);
    camera.position.copy(V(...p)).addScaledVector(direction,.62);camera.lookAt(...target);feeds.set(id,camera);
    const height=7.3;const cone=new T.Mesh(new T.ConeGeometry(2.95,height,16,1,true),new T.MeshBasicMaterial({color:C.cyan,opacity:.155,transparent:true,depthWrite:false,side:T.DoubleSide}));
    cone.position.copy(V(...p)).addScaledVector(direction,height/2);cone.quaternion.setFromUnitVectors(V(0,1,0),direction.negate());scene.add(cone);cones.push([id,cone]);
  }
  const cloud=smoke(scene,[-4.4,.83,-6.5]);
  for(let i=0;i<6;i++) box(scene,-12+i*3,.09,1.9,1.5,.14,.14,C.white);
  return {target:[0,1,-.5],distance:48,feeds,actionLevel:null,update(t,s){
    cloud(t,s.incident?Math.min(1,s.incident.smoke/62):s.level===2?1:s.level===1?.42:0);
    for(const [id,cone] of cones) cone.visible=s.aux && id===s.selected;
  }};
}
