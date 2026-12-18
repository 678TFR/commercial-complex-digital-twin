import { mountFireVisual } from './fire-visual-system.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { T,V,box,ball,car,cylinder,flow,group,label,link,material,room,smoke,stairs,tube,windowGlass,exit,colors as C } from './pro-scene-kit.js';
import { profiles } from './simulation-config.js';

function dining(scene,area) {
  room(scene,36,23,4.4);
  for(const x of [-12,-4,4,12]){
    box(scene,x,1.58,-8.5,7.45,3.15,.48,0x6c655c);
    windowGlass(scene,x,1.55,-7.93,5.3,2.52);
    box(scene,x,2.99,-7.60,7.27,.55,.31,0x987358);
    box(scene,x,1,-5.76,4.4,1.8,1.12,0x7f7764);
  }
  for(const x of [-12,-6,0,6,12])for(const z of [-2.8,2.7]){
    const table=cylinder(scene,x,1.14,z,1.15,.16,0x9c8170);
    cylinder(scene,x,.59,z,.12,1.1,0x56697a);
    for(const sign of [-1,1]) {
      box(scene,x+sign*1.45,.53,z,.54,.15,.70,0x866e63);
      box(scene,x+sign*1.67,.86,z,.15,.70,.70,0x7f6d64);
    }
  }
  stairs(scene,14,0,4,2.5,6.7,3.5,16);
  label(scene,'商业餐饮区',-7,4.2,-7.6,6.2);
  const x={west:-4,atrium:4,upper:12,'b1-food':-12}[area]??-4;
  box(scene,x-2,1.08,-9.5,2.6,2.1,1.35,0x71848a);
  box(scene,x,2.75,-8.8,4.2,.45,2,0x9ba8a9);
  for(let i=0;i<4;i++)cylinder(scene,x-1.4+i*.91,1.96,-5.76,.28,.09,C.dark);
  box(scene,11.7,.32,5.4,9.9,.58,7.1,0x486776);
  windowGlass(scene,9.1,1.06,5.4,6.0,1.0);
  return [x,1.96,-5.65];
}
function electrical(scene,area) {
  room(scene,36,23,4.45);
  const active={'tower-power':1,'west-power':0,'b1-power':2,'b2-power':3}[area]??1;
  for(let i=0;i<5;i++){
    const x=-13+i*5.7;
    const cabinet=group(scene,x,0,-6.3);
    box(cabinet,0,.22,0,4.4,.44,3.4,C.dark);
    box(cabinet,0,2.15,-1.46,4.05,4.15,.27,0x778a9a);
    for(const s of [-1,1])box(cabinet,s*2,2.19,0,.21,4.2,3.2,C.trim);
    for(let j=0;j<3;j++){
      box(cabinet,0,1+j*.91,-.09,3.86,.45,1.16,C.dark);
      box(cabinet,.9,1.13+j*.91,.51,.27,.10,.10,j===2?C.amber:C.teal,true);
    }
    if(i===active){
      const hinge=group(cabinet,-2,0,1.63);hinge.rotation.y=-.99;
      box(hinge,1.91,2.08,0,3.8,4.14,.17,0x536c7c);
      windowGlass(hinge,1.73,2.72,.09,2.3,1.67);
    }else windowGlass(cabinet,0,2.05,1.62,3.73,3.93);
    for(let j=0;j<3;j++)tube(scene,[[x+j*.47,4.16,-6.64],[x+j*.47,5.06+j*.19,-6.64],[x+j*.47,5.06+j*.19,-9.5],[15.1,5.06+j*.19,-9.5]],.085,[C.gold,C.teal,C.cyan][j]);
  }
  box(scene,1.8,4.83,-9.55,27,.25,.64,C.trim);
  label(scene,'电缆桥架',9,5.44,-9.35,4.5);
  label(scene,'配电室',-4,5.7,-7.6,5.1);
  return [-13+active*5.7,1.23,-5.61];
}
function garage(scene,area) {
  room(scene,39,25,4.45);
  box(scene,0,.035,0,38,.05,6.4,C.dark);
  for(let x=-17;x<18;x+=3.7)box(scene,x,.074,0,1.6,.03,.10,C.amber);
  for(const side of [-1,1])for(let i=0;i<10;i++){
    const x=-17+i*3.7,z=side*7.4;
    box(scene,x-1.75,.045,z,.11,.035,6.2,C.white);
    box(scene,x,.045,z+side*3.0,3.6,.035,.12,C.white);
    if(i%4!==2)car(scene,x,z,[0x8a9aa7,0x476e8a,0xac7c67,0x7a5b62][i%4]).rotation.y=side===1?Math.PI:0;
  }
  for(const x of [-17,-5,5,17])box(scene,x,2,-3.9,.62,4,.65,C.wall);
  label(scene,'地下停车分区',-6,4.2,-8,6);
  tube(scene,[[-17,3.9,-10],[15,3.9,-10],[15,3.9,1]],.29,C.trim);
  return [area==='b3-east'?8.9:-2.2,1.12,-7.45];
}
const factories={dining,electrical,vehicle:garage};

function heatZone(scene,origin){
  const surface=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{level:{value:0},time:{value:0}},
    vertexShader:'varying vec2 tex; void main(){ tex=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 tex; uniform float level; uniform float time; void main(){float d=length((tex-.5)*2.);float a=1.-smoothstep(.29,1.,d);float p=.9+.1*sin(16.*d-time*5.);gl_FragColor=vec4(1.,.19+(.23*d),.075,a*p*level*.58);}',
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  }));
  surface.rotation.x=-Math.PI/2;surface.position.set(origin[0],.113,origin[2]);scene.add(surface);
  return (t,level)=>{surface.visible=level>.01;surface.scale.setScalar(3.1+level*5.2);surface.material.uniforms.level.value=level;surface.material.uniforms.time.value=t;};
}

function protection(scene,origin){
  const sensor=group(scene,origin[0]-1.25,4.03,origin[2]+1.05);
  cylinder(sensor,0,0,0,.39,.21,C.white);cylinder(sensor,0,-.13,0,.29,.20,C.dark);
  const dot=ball(sensor,0,-.23,0,.125,C.teal,true);dot.material=dot.material.clone();
  label(sensor,'模拟探测器',0,.65,0,4.2);
  const thermometer=ball(sensor,.55,-.13,0,.14,C.gold,true);thermometer.material=thermometer.material.clone();
  const alarm=box(scene,origin[0]+4.25,3.7,origin[2],.53,.42,.33,C.red,true);
  alarm.material=alarm.material.clone();
  const waterPipes=tube(scene,[[origin[0]-5,4.1,origin[2]-2],[origin[0]+4,4.1,origin[2]-2],[origin[0]+4,4.1,origin[2]+2]],.095,0x9f5360);
  const sprinklers=[];
  for(const [x,z] of [[origin[0]-3,origin[2]-2],[origin[0],origin[2]-2],[origin[0]+4,origin[2]+1]]){
    link(scene,[x,4.1,z],[x,3.79,z],.08,0xac6c70);
    const head=cylinder(scene,x,3.77,z,.20,.12,C.amber);
    for(let i=0;i<7;i++){
      const direction=i/7*Math.PI*2;
      const path=new T.QuadraticBezierCurve3(V(x,3.75,z),V(x+Math.cos(direction)*.66,2.98,z+Math.sin(direction)*.66),
        V(x+Math.cos(direction)*1.34,.18,z+Math.sin(direction)*1.34));
      sprinklers.push(flow(scene,path,C.cyan,7,.061));
    }
  }
  const water=flow(scene,waterPipes,C.cyan,20,.09);
  const pump=group(scene,12,0,6.7);
  box(pump,0,.21,0,4.7,.42,2.35,C.wall);
  const motor=cylinder(pump,0,1.02,0,.75,3.05,0x467f9c);motor.rotation.z=Math.PI/2;
  const pumpRotor=group(pump,1.61,1.02,0);
  const pumpFace=cylinder(pumpRotor,0,0,0,.61,.15,C.dark);pumpFace.rotation.z=Math.PI/2;
  for(let i=0;i<5;i++){const bar=box(pumpRotor,.09,0,0,.05,1,.07,C.white);bar.rotation.x=i*Math.PI/5;}
  const pumpLED=ball(pump,.4,1.89,0,.15,C.teal,true);pumpLED.material=pumpLED.material.clone();
  label(pump,'消防泵',0,2.62,0,3.8);
  const fan=group(scene,13.9,2.25,-10.3);
  box(fan,0,0,-.37,4.2,3.26,.57,C.wall);
  const ring=new T.Mesh(new T.TorusGeometry(1.19,.155,11,25),material(C.trim));fan.add(ring);
  const rotor=group(fan);cylinder(rotor,0,0,0,.26,.47,C.dark).rotation.x=Math.PI/2;
  for(let i=0;i<8;i++){const arm=group(rotor);arm.rotation.z=i*Math.PI/4;box(arm,.63,.16,.05,.77,.26,.11,C.cyan);}
  const flap=box(fan,-2,0,0,.18,1.82,.8,C.amber);
  const fanLED=ball(fan,1.54,1.36,.09,.12,C.teal,true);fanLED.material=fanLED.material.clone();
  label(fan,'排烟风机',0,2.08,0,4.3);
  const air=flow(scene,new T.LineCurve3(V(10.9,.89,-3.8),V(13.9,2.2,-10.1)),0x78b5d7,27,.075);
  return (time,run)=>{
    const active=Boolean(run),e=run?.effects;
    const blink=Math.floor(time*4)%2===0;
    dot.material.color.setHex(active&&run.faults.detector?C.amber:active&&run.triggered&&blink?C.red:C.teal);
    thermometer.material.color.setHex(run?.heat>.23?C.red:C.gold);
    alarm.material.color.setHex(active&&run.triggered&&blink?0xffe5bc:0x723543);
    pumpRotor.rotation.x=e?.pump?time*12:0;
    pumpLED.material.color.setHex(active&&run.faults.pump?C.red:e?.pump?C.teal:0x526c75);
    rotor.rotation.z=e?.fan?time*9*e.fanLevel:0;
    fanLED.material.color.setHex(active&&run.faults.fan?C.red:e?.fan?C.teal:0x567080);
    flap.rotation.y=e?.fan?1.1:0;
    water(time,1.4,e?.pump);
    air(time,e?.fanLevel*3,Boolean(e?.fan));
    sprinklers.forEach((spray,i)=>spray(time+i*.017,e?.pressure<.3?.72:1.6,e?.sprinkler));
  };
}

function evacuation(scene) {
  const left=exit(scene,-15,7.3,'EXIT-W'),right=exit(scene,16.9,3.1,'EXIT-E');
  left.material=left.material.clone();
  label(scene,'西侧出口',-15,3.45,7.3,4.2);label(scene,'东侧出口',16.9,3.45,3.1,4.2);
  const routes=[
    new T.CatmullRomCurve3([V(0,.12,3.2),V(-6,.12,3.4),V(-12,.12,6),V(-15,.12,7.4)]),
    new T.CatmullRomCurve3([V(0,.12,3.2),V(5,.12,3.2),V(12,.12,2.4),V(16.9,.12,3.1)]),
  ];
  const lines=routes.map(route=>{
    const map=new T.Line(new T.BufferGeometry().setFromPoints(route.getPoints(56)),
      new T.LineDashedMaterial({color:C.teal,dashSize:.51,gapSize:.30}));
    map.computeLineDistances();scene.add(map);return map;
  });
  const people=new T.InstancedMesh(new T.CapsuleGeometry(.22,.68,4,8),material(0xa3d8eb),82);
  people.frustumCulled=false;scene.add(people);
  const m=new T.Matrix4();
  return (t,run)=>{
    const moving=run&&Object.hasOwn(run.milestones,'evacuate');
    const blocked=run?.faults.exit;
    left.material.color.setHex(blocked?C.red:C.teal);
    lines[0].visible=moving&&!blocked;lines[1].visible=Boolean(moving);
    const groupCount=run?.people??38,remaining=Math.ceil(Math.min(82,groupCount)*(1-(run?.evacuated??0)/groupCount));
    for(let i=0;i<82;i++){
      const visible=i<remaining;
      const phase=moving?T.MathUtils.clamp((run.evacuated/groupCount)*.93+(i%9)*.024,0,.98):0;
      const point=routes[blocked||i%2?1:0].getPoint(phase);
      const spread=moving?.74:3.4;
      point.x+=Math.sin(i*2.41)*spread;point.z+=Math.cos(i*4.13)*(moving?.61:3.1);
      m.makeScale(visible?1:0,visible?(.95+(moving?.05*Math.sin(t*11+i):0)):0,visible?1:0);
      m.setPosition(point.x,.55,point.z);people.setMatrixAt(i,m);
    }
    people.instanceMatrix.needsUpdate=true;
  };
}

export function mountIncidentScene(view,config,getState) {
  const {type,area}=config;
  const reduced=(navigator.hardwareConcurrency||4)<=4;
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.25));
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  renderer.domElement.setAttribute('aria-label','事故动态三维场景');view.append(renderer.domElement);
  const scene=new T.Scene();scene.background=new T.Color(0x091522);
  scene.add(new T.HemisphereLight(0xd4e7ff,0x62748b,1.9));
  const key=new T.DirectionalLight(0xd9edff,2.22);key.position.set(11,23,19);scene.add(key);
  const origin=factories[type](scene,area);
  const centers=[origin,[0,.3,.4],[10,.2,5.35]];
  const fire=mountFireVisual(scene,origin);
  const heatZones=centers.map(point=>heatZone(scene,point));
  const smokeZones=centers.map((point,i)=>smoke(scene,point,reduced?35:56,i===0?1:.75));
  centers.forEach(([x,,z],i)=>label(scene,profiles[type].zones[i],x,4.7,z,5.25));
  box(scene,-8.5,1.6,-3.1,15,3.2,.16,0x385669);
  const hinge=group(scene,-1,0,-3.1),door=box(hinge,1.24,1.35,0,2.45,2.67,.17,0x7e959d);
  label(scene,'防火门',.25,3.43,-3.15,3.5);
  const assets=protection(scene,origin),people=evacuation(scene);
  const camera=new T.PerspectiveCamera(36,1,.2,150);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.47;controls.minDistance=13;controls.maxDistance=95;
  let interacted=false;controls.addEventListener('start',()=>{interacted=true;});
  function reset(preset='overview'){
    controls.target.set(...(preset==='fire'?origin:[0,.7,0]));
    const distance=Math.max(53,50/Math.max(.45,camera.aspect));
    const direction=preset==='top'?[.02,1,.13]:[.47,.66,1];
    camera.position.set(...direction).normalize().multiplyScalar(preset==='fire'?distance*.50:distance).add(controls.target);
    controls.update();
  }
  const size=new ResizeObserver(()=>{
    const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);if(!interacted)reset();
  });
  size.observe(view);reset();
  let frame=0,lastTime=0;
  function draw(ms){
    frame=requestAnimationFrame(draw);if(document.hidden||ms-lastTime<29)return;
    lastTime=ms;
    const run=getState(),time=run?.simulationTime??0;
    fire(time,run?.flame??0);
    for(let i=0;i<centers.length;i++){
      const zone=run?.zones[i];
      heatZones[i](time,zone?.risk??0);
      smokeZones[i](time,Math.min(1,(zone?.smoke??0)/41),run?.effects.fanLevel??0);
    }
    if(run?.parameters)hinge.rotation.y=run.parameters.door?-.95:0;
    door.material.color.setHex(run?.parameters?.connected===0?0xa56c6f:0x7e959d);
    assets(time,run);people(time,run);
    renderer.domElement.dataset.simulationTime=String(time);
    renderer.domElement.dataset.fire=String(run?.flame??0);
    controls.update();renderer.render(scene,camera);
  }
  frame=requestAnimationFrame(draw);
  return {reset,dispose(){
    cancelAnimationFrame(frame);size.disconnect();controls.dispose();
    const geometries=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){materials.add(m);if(m.map)textures.add(m.map);}
    });
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }};
}
