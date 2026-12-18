import * as T from 'three';
import { rail, random, v } from './building.js';
import { civicSites, nearShore } from './city-layout.js';
import { cityObject, markSceneObject } from './scene-objects.js';
import { add, batch, box, glow, groundLight, lightQuad, mapSurface, paint, ribbon, roadCurve } from './urban-geometry.js';
import { addCityTree, cityBark, cityVegetation } from './city-districts.js';

const shell=mapSurface(new T.MeshPhysicalMaterial({color:0x93a6b9,metalness:.56,roughness:.40,clearcoat:.27,side:T.DoubleSide}),
  'metal',4.5,.40);
const glass=new T.MeshPhysicalMaterial({color:0x344b61,roughness:.24,metalness:.39,clearcoat:.40,side:T.DoubleSide});
const wall=mapSurface(paint(0x536775,.64),'concrete',2.45,.39,true);
const stone=mapSurface(paint(0x888982,.68),'pavers',2,.64);
const grass=mapSurface(paint(0x435746),'grass',3.7,.66),soil=paint(0x384536);
const warm=glow(0xffd7a3,1.21), cool=glow(0x9bd9fc,1.38), jet=glow(0xb2e2ed,.89);
const pond=new T.MeshPhysicalMaterial({color:0x183d51,roughness:.63,metalness:.27,clearcoat:.12,clearcoatRoughness:.58});
const disk=new T.CircleGeometry(.5,48).rotateX(-Math.PI/2);
const cylinder=new T.CylinderGeometry(.5,.5,1,36);
const pathsLight=groundLight(0xe6d1b7,.115);

function patch(parent,point,around,across,material){
  const vertices=[],indices=[];
  for(let i=0;i<=around;i++)for(let j=0;j<=across;j++)vertices.push(...point(i/around,j/across));
  for(let i=0;i<around;i++)for(let j=0;j<across;j++){
    const a=i*(across+1)+j;indices.push(a,a+1,a+across+1,a+1,a+across+2,a+across+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  return add(parent,geometry,material);
}

function museum(city,{id,x,z,w,d}){
  const root=new T.Group();root.position.set(x,0,z);city.add(root);
  markSceneObject(root,cityObject(id,'星湾当代艺术馆','滨水文化设施',[x,0,z],{'用途':'常设展廊、开放阶梯广场与临湖展厅'}));
  const roof=(u,t)=>v((u-.5)*w,7.6+12.4*Math.sin(Math.PI*u)**1.7+2.4*t, (t-.5)*d*(.82+.18*Math.sin(Math.PI*u)));
  patch(root,roof,44,12,shell);
  box(root,stone,0,.12,0,w+3,.45,d+6);
  for(const edge of [0,1]){
    patch(root,(u,t)=>roof(u,edge).multiply(new T.Vector3(1,t,1)).add(v(0,1.1*(1-t),0)),44,6,glass);
    rail(root,u=>roof(u,edge).add(v(0,.07,0)),.065,cool,false,56);
  }
  for(const side of [0,1])patch(root,(u,t)=>roof(side,u).multiply(new T.Vector3(1,t,1)),12,6,wall);
  const frames=[],interior=[];
  for(let i=1;i<24;i++){
    const u=i/24;
    for(const side of [0,1]){
      const p=roof(u,side);
      frames.push([p.x,p.y/2,p.z,.14,p.y,.16]);
      if((i+side)%4!==0)interior.push([p.x,2.7,p.z+(side?-1:1)*.8,2.2,2.15,.08]);
    }
  }
  batch(root,wall,frames);batch(root,warm,interior);
  return {box:[x-w/2,z-d/2,x+w/2,z+d/2],min:0,max:23};
}

function theatre(city,{id,x,z,w,d}){
  const root=new T.Group();root.position.set(x,0,z);city.add(root);
  markSceneObject(root,cityObject(id,'星湾城市大剧院','城市文化设施',[x,8,z],
    {'用途':'演出及滨水文化活动','结构':'双曲金属屋面、玻璃前厅'}));
  box(root,stone,0,.18,0,w,.68,d);
  function perimeter(t,s=1){const a=t*Math.PI*2;return [Math.cos(a)*w*.44*s,Math.sin(a)*d*.42*s];}
  function roof(t,r){
    const a=t*Math.PI*2;
    const [px,pz]=perimeter(t,r);
    return v(px,8.6+Math.sin(r*Math.PI*.78)*6.1+(1-r)*2.9+
      r*r*(Math.sin(a*2+.22)*2.85+Math.cos(a*3-.26)*1.1),pz);
  }
  patch(root,roof,92,16,shell);
  patch(root,(t,u)=>{
    const [px,pz]=perimeter(t,.92);return v(px,.47+u*(roof(t,.94).y-.48),pz);
  },88,4,glass);
  rail(root,t=>roof(t,1).add(v(0,.035,0)),.095,cool,false,91);
  const piers=[],windows=[],steps=[];
  for(let i=0;i<56;i++){
    const f=i/56,a=f*Math.PI*2,[px,pz]=perimeter(f,.925),high=roof(f,.94).y;
    piers.push([px,high*.5,pz,.16,high*.94,.19]);
    if(i%7!==1&&i%7!==4){
      const [gx,gz]=perimeter(f,.929);
      windows.push([gx,2.07,gz,Math.max(.7,w/58),2.59,.075,Math.atan2(Math.cos(a)/w,Math.sin(a)/d)]);
    }
  }
  for(let i=0;i<5;i++)steps.push([0,.035+i*.085,d*.425-i*.48,w*.76,.12,.67]);
  batch(root,wall,piers);batch(root,warm,windows);batch(root,stone,steps);
  return {box:[x-w*.46,z-d*.47,x+w*.46,z+d*.47],min:0,max:18.3};
}

function park(city,site,name,category){
  const {id,x,z,w,d}=site,root=new T.Group();root.position.set(x,0,z);city.add(root);
  markSceneObject(root,cityObject(id,name,category,[x,2,z],{'公共空间':'亲水步道、景观设施与休息区'}));
  box(root,category==='景观广场'?stone:grass,0,-.12,0,w,.20,d);
  const path=roadCurve([[-w*.46,d*.16],[-w*.31,d*.26],[-w*.12,-d*.24],[w*.11,-d*.30],[w*.27,d*.11],[w*.45,d*.10]]);
  ribbon(root,path,3.2,.032,stone,0,64);
  const edge=[],lights=[],pools=[],wood=[],bark=[],crowns=[];
  for(let i=1;i<37;i++){
    const [px,,pz]=path.getPointAt(i/38);
    if(i%3===0){
      edge.push([px+.9,.32,pz,.12,.63,.12]);lights.push([px+.9,.66,pz,.19,.18,.19]);
      pools.push([px+.2,.048,pz,4.4,1,4.7]);
    }
    if(i%8===0)wood.push([px-1.7,.52,pz,2.4,.19,.60,Math.sin(i)]);
  }
  for(let i=0;i<27;i++){
    const px=(random(i*3.47+x)-.5)*w*.91,pz=(random(i*5.61+z)-.5)*d*.86;
    if(Math.abs(px)<w*.18&&Math.abs(pz)<d*.22)continue;
    const height=random(i*15)>.24;
    if(height)addCityTree(bark,crowns,px,pz,i*18+x);
    else{
      box(root,stone,px,.16,pz,4.3,.30,2.3);
      box(root,soil,px,.33,pz,3.92,.32,1.9);
      for(let j=0;j<4;j++)crowns.push([px+(j-1.5)*.86,.58,pz,.98,.80,.78,j,new T.Color([0x566140,0x723e47,0x688061,0x445e48][j])]);
    }
  }
  batch(root,wall,edge);batch(root,warm,lights);batch(root,pathsLight,pools,lightQuad);batch(root,paint(0x594739),wood);
  // Local coordinates keep the park's instance buffers compact; wind updates only world-coordinate street batches.
  batch(root,cityBark,bark);cityVegetation(root,crowns,310,true);
  const central=id==='central-park';
  const bw=central?34:Math.min(17,w*.31),bd=central?24:Math.min(12,d*.28);
  add(root,cylinder,stone,0,.10,0).scale.set(bw+.77,.33,bd+.77);
  add(root,disk,pond,0,.27,0).scale.set(bw,1,bd);
  const jets=new T.Group();root.add(jets);
  rail(jets,t=>v(bw*.27*t,.31+1.32*Math.sin(Math.PI*t),0),.027,jet,false,16);
  for(let i=1;i<9;i++)rail(jets,t=>{
    const a=i*Math.PI*2/9;return v(Math.cos(a)*bw*.27*t,.31+1.32*Math.sin(Math.PI*t),Math.sin(a)*bd*.29*t);
  },.027,jet,false,16);
  const gazeboX=-w*.27,gazeboZ=d*.28;
  add(root,new T.CylinderGeometry(.25,3.15,1.2,6),shell,gazeboX,3.08,gazeboZ);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3;
    box(root,wall,gazeboX+2.53*Math.cos(a),1.35,gazeboZ+2.53*Math.sin(a),.18,2.7,.19);
  }
  add(root,new T.TorusGeometry(1.68,.21,7,23),shell,w*.24,1.94,-d*.27).rotation.set(.31,.53,-.36);
  if(central){
    const court=paint(0x4b6659),lines=paint(0xa4a99a);
    const cx=w*.29,cz=d*.29;
    box(root,court,cx,.056,cz,24,.087,15);
    for(const sign of [-1,1]){
      box(root,lines,cx+sign*11.4,.103,cz,.092,.019,13.7);
      box(root,lines,cx,.103,cz+sign*6.85,22.8,.019,.092);
      box(root,wall,cx+sign*11.1,1.59,cz,.16,3.16,.16);
      box(root,stone,cx+sign*10.94,3.14,cz,.15,1.02,1.85);
    }
    box(root,lines,cx,.103,cz,.090,.018,13.7);
  }
  return {jets,volumes:[{box:[x-bw/2,z-bd/2,x+bw/2,z+bd/2],min:0,max:.54}]};
}

export function buildCityLandmarks(city){
  const basins=[],volumes=[];
  const names={'bay-garden':'星湾滨水公园','west-garden':'西街景观花园','south-square':'南门艺术广场',
    'south-green':'南轴街心花园','east-passage':'会展街角广场','central-park':'中央城市公园'};
  for(const site of civicSites){
    if(site.type==='theatre'){volumes.push(theatre(city,site));continue;}
    if(site.type==='museum'){volumes.push(museum(city,site));continue;}
    if(site.type==='terrace'){
      const {x,z,w,d}=site;
      markSceneObject(box(city,stone,x,.085,z,w,.29,d),cityObject(site.id,'星湾亲水平台','滨水公共设施',[x,0,z],{'用途':'近岸观景、休憩'}));
      const rows=[];
      for(let j=-5;j<=5;j++)rows.push([x+j*4,.70,z-d*.46,.15,1.2,.16]);
      batch(city,wall,rows);
      box(city,wall,x,1.25,z-d*.46,w*.96,.096,.13);
      box(city,cool,x,.32,z-d*.475,w*.92,.06,.06);
      for(const side of [-1,1])box(city,wall,x+side*(w*.44),-.95,nearShore(x)-4,1.1,2.7,1.2);
      continue;
    }
    const result=park(city,site,names[site.id],site.type==='park'?'街区公园':'景观广场');
    basins.push(result.jets);volumes.push(...result.volumes);
  }
  return {volumes,animate(seconds){
    for(const [i,jets] of basins.entries())jets.scale.y=.77+.19*Math.sin(seconds*1.45+i*2.2);
  }};
}
