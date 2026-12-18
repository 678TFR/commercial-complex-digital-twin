import * as T from 'three';
import { environmentState } from './environment-state.js';
import { roadRoutes,simulatedRoad } from './traffic-service.js';
import { groundLight,lightQuad } from './urban-geometry.js';
import { cityObject,tiers } from './scene-objects.js';

const color=[0x7bccaa,0xdcb868,0xec7565];
const vehicleColors=[0x6d828f,0x4c5962,0x887d69,0x905f5a,0x89a4b8].map(c=>new T.Color(c));
const fleet={
  sedan:[1.82,1.45,4.58,'sedan'],suv:[1.98,1.77,4.70,'car'],
  van:[1.98,2.22,5.05,'van'],bus:[2.48,2.98,10.3,'bus'],
  truck:[2.36,2.68,5.75,'truck'],emergency:[1.99,2.32,5.25,'van'],
};
const distribution=['sedan','suv','sedan','sedan','van','suv','sedan','truck','sedan','bus','suv','emergency'];
const laneAt=(agent)=>agent.lane+agent.laneBlend;
export function createTrafficVisualizationController(parent,extraRoutes=[],assets={},camera){
  const group=new T.Group();group.name='教学模拟车流';parent.add(group);
  const geometry=new T.BoxGeometry(1,1,1);
  const agents=[];
  const marks=[];
  const routes=[...roadRoutes,...extraRoutes];
  routes.forEach((route,j)=>{
    for(const side of route.oneway?[1]:[-1,1]){
      const span=route.to-route.from,center=(route.to+route.from)/2;
      if(!route.supplemental){
        const zonal=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x7bccaa,transparent:true,opacity:.44,depthWrite:false,toneMapped:false}));
        if(route.axis==='x'){zonal.position.set(center,.179,route.center+side*9.47);zonal.scale.set(span,.018,.46);}
        else{zonal.position.set(route.center+side*9.47,.179,center);zonal.scale.set(.46,.018,span);}
        group.add(zonal);marks.push({zonal,id:route.id});
      }
      const count=route.express?Math.min(route.turning?7:39,Math.max(4,Math.floor(span/(route.turning?73:57)))):
        route.supplemental?Math.min(6,Math.max(2,Math.floor(span/175))):8;
      for(let i=0;i<count;i++){
        const lane=route.lanes?.[i%route.lanes.length]??route.lane??(i%2?3.39:7.57);
        const slot=[0,4,2,6,1,5,3,7][i];
        const offset=route.supplemental?(i+.23+(j*.193+side*.17+1)%1*.47)/count:(slot+side*.20+j*.11+.35)/8;
        const type=route.express?distribution[(i+j*5+Number(side<0)*3)%distribution.length]:'sedan';
        const spec=fleet[type];
        agents.push({route,side,lane,index:i,count,type,spec,laneBlend:0,laneGoal:0,nextChange:5+i*1.4,
          along:route.from+span*offset,speed:0,frame:null,gap:Infinity});
      }
    }
  });
  const imported=[];
  const details=new Map();
  for(const agent of agents){
    const key=agent.route.express?agent.spec[3]:!agent.route.supplemental&&agent.index<3||agent.route.id==='waterfront-drive'&&agent.index<2?'car':null;
    if(!key||!assets[key])continue;
    if(!details.has(key))details.set(key,[]);
    details.get(key).push(agent);
  }
  const record=cityObject('city-traffic-dynamic','虚构动态车流','模拟交通',[0,0,0],{'模型来源':'tevy · CC0'},tiers.background);
  for(const [key,detailed] of details){
    const asset=assets[key],batches=[];
    detailed.forEach((agent,index)=>{agent.external={index,batches,asset};});
    asset.pivot.traverse(part=>{
      if(!part.isMesh)return;
      const mesh=new T.InstancedMesh(part.geometry,part.material,detailed.length);
      mesh.userData.sceneObject=record;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;group.add(mesh);
      const batch={mesh,local:part.matrixWorld.clone()};batches.push(batch);imported.push(batch);
    });
  }
  const parts=[
    [new T.MeshStandardMaterial({color:0xffffff,roughness:.57}),[0,.60,0],[1.95,.63,4.45]],
    [new T.MeshStandardMaterial({color:0x233746,roughness:.30}),[0,1.08,-.31],[1.62,.42,2.15]],
    [new T.MeshBasicMaterial({color:0xe8f3ff}),[-.63,.69,2.24],[.41,.18,.10]],
    [new T.MeshBasicMaterial({color:0xe8f3ff}),[.63,.69,2.24],[.41,.18,.10]],
    [new T.MeshBasicMaterial({color:0xd76854}),[0,.67,-2.24],[1.31,.14,.076]],
    [groundLight(0xaac5df,.24),[0,.098,5.0],[2.5,1,6.9],lightQuad],
    [new T.MeshBasicMaterial({color:0xff614b}),[0,.80,-2.26],[1.38,.19,.062]],
    [new T.MeshBasicMaterial({color:0xffbd78}),[.78,.74,-2.26],[.27,.17,.065]],
    [new T.MeshBasicMaterial({color:0x78b6e4}),[0,1.51,0],[1.02,.11,.15]],
  ].map(([material,offset,scale,shape=geometry])=>{
    const mesh=new T.InstancedMesh(shape,material,agents.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;group.add(mesh);
    return {mesh,offset,scale};
  });
  agents.forEach((agent,i)=>parts[0].mesh.setColorAt(i,vehicleColors[(i*3+Math.floor(i/8))%vehicleColors.length]));
  const pose=new T.Object3D(),curvePoint=new T.Vector3(),curveHeading=new T.Vector3(),externalPose=new T.Matrix4();
  const room=new Map();
  const tracks=agents.filter(agent=>agent.route.express);
  const trailBuffer=new Float32Array(tracks.length*12),trailColors=new Float32Array(tracks.length*12);
  const trailGeometry=new T.BufferGeometry();
  trailGeometry.setAttribute('position',new T.BufferAttribute(trailBuffer,3).setUsage(T.DynamicDrawUsage));
  for(let index=0;index<tracks.length;index++){
    tracks[index].trailIndex=index;
    trailColors.set([.19,.22,.24,.68,.75,.81,.24,.047,.035,.77,.14,.09],index*12);
  }
  trailGeometry.setAttribute('color',new T.BufferAttribute(trailColors,3));
  const trails=new T.LineSegments(trailGeometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.36,depthWrite:false}));
  trails.frustumCulled=false;group.add(trails);
  function trackGroups(){
    room.clear();
    for(const a of tracks){
      if(!a.active)continue;
      a.frame=a.route.pointAt(a.along,laneAt(a),a.side);
      const key=a.frame.edgeId+':'+a.frame.edgeSide;
      if(!room.has(key))room.set(key,[]);
      room.get(key).push(a);
    }
    for(const vehicles of room.values())vehicles.sort((a,b)=>a.frame.edgeSide*(a.frame.edgeStation-b.frame.edgeStation));
  }
  function follow(a,limit,seconds){
    const f=a.frame;
    if(!f)return limit;
    const neighbors=room.get(f.edgeId+':'+f.edgeSide)??[];
    const location=f.edgeStation*f.edgeSide*f.edgeLength;
    let distance=Infinity,leader=limit;
    for(const other of neighbors){
      if(other===a)continue;
      const gap=other.frame.edgeStation*f.edgeSide*f.edgeLength-location;
      const lateral=f.turning?0:Math.abs(laneAt(other)-laneAt(a));
      if(gap>=0&&gap<distance&&lateral<2.65){distance=gap;leader=other.speed;}
    }
    if(a.route.lanes.length>1&&!f.turning&&seconds>a.nextChange){
      a.nextChange=seconds+8+(a.index%5)*2;
      const desired=a.laneGoal===0?(a.lane+3.5<=9.56?3.5:-3.5):0;
      const adjacent=a.lane+desired;
      const occupied=neighbors.some(other=>other!==a&&Math.abs(laneAt(other)-adjacent)<2.65&&
        Math.abs((other.frame.edgeStation-f.edgeStation)*f.edgeLength)<19);
      if(!occupied&&adjacent>1.5&&adjacent<10)a.laneGoal=desired;
    }
    a.gap=distance;
    if(f.turning)limit*=.64;
    const clearance=5+a.spec[2]*.54;
    return Math.min(limit,Math.max(0,Math.min(leader+(distance-clearance)*.38,(distance-clearance)*1.3)));
  }
  function setTrail(agent,position,heading,visible,dt){
    const offset=agent.trailIndex*12;
    if(!visible){trailBuffer.fill(0,offset,offset+12);agent.trailPosition=null;return;}
    const earlier=agent.trailPosition??position.clone();
    earlier.lerp(position,1-Math.exp(-dt*1.85));
    if(earlier.distanceToSquared(position)>230)earlier.copy(position);
    agent.trailPosition=earlier;
    const end=agent.spec[2]*.5;
    position.clone().addScaledVector(heading,end).toArray(trailBuffer,offset+3);
    earlier.clone().addScaledVector(heading,end).toArray(trailBuffer,offset);
    position.clone().addScaledVector(heading,-end).toArray(trailBuffer,offset+9);
    earlier.clone().addScaledVector(heading,-end).toArray(trailBuffer,offset+6);
  }
  let last=0;
  return {update(ms,surface,lightweight=false){
    group.visible=surface;
    if(!surface){last=0;return;}
    if(last&&ms-last<(lightweight?65:27))return;
    const dt=last?Math.min(.12,(ms-last)/1000):0;last=ms;
    const state=environmentState();const roads=new Map(state.traffic.map(r=>[r.id,r]));
    for(const route of extraRoutes)roads.set(route.id,simulatedRoad(route,state.scenario));
    for(const {zonal,id} of marks){zonal.visible=state.roadColors;zonal.material.color.setHex(color[(roads.get(id)?.status??1)-1]);}
    trails.visible=!lightweight&&(camera?.position.y??0)>50;
    for(const {mesh} of imported)mesh.visible=!lightweight;
    parts[5].mesh.visible=!lightweight;
    for(const a of agents){
      const {route}=a,row=roads.get(route.id);
      a.active=a.index<Math.ceil(a.count*(route.express?[0,.76,.88,1]:[0,.57,.77,1])[row.status]);
    }
    trackGroups();
    agents.forEach((a,i)=>{
      const {route,side}=a,row=roads.get(route.id);
      const lane=laneAt(a),[width,height,length]=a.spec;
      const visible=a.active&&(!route.network||Math.min(a.along-route.from,route.to-a.along)>12);
      const limit=row.speed/3.6*(route.express?row.status===1?1.8:1.18:1);
      const stops=route.signals??(route.axis==='x'?[-196,196]:[-94,154]);
      const red=(Math.floor(ms/9000)%2===0)===(route.axis==='x');
      const upcoming=stops.map(v=>(v-a.along)*side).filter(d=>d>9&&d<28);
      const trafficTarget=route.express&&a.active?follow(a,limit,ms*.001):limit;
      const target=red&&upcoming.length?Math.min(trafficTarget,Math.max(0,(Math.min(...upcoming)-12)*.87)):trafficTarget;
      const braking=target<a.speed-.42;
      a.laneBlend+=T.MathUtils.clamp(a.laneGoal-a.laneBlend,-dt*.9,dt*.9);
      a.speed+=(target-a.speed)*Math.min(1,dt*2.8);
      a.along+=a.speed*dt*side;
      if(a.along>route.to)a.along=route.from;
      if(a.along<route.from)a.along=route.to;
      const horizontal=route.axis==='x';
      let yaw=(horizontal?Math.PI/2:0)+(side<0?Math.PI:0);
      let x=horizontal?a.along:route.center-side*lane,z=horizontal?route.center+side*lane:a.along;
      let elevation=route.supplemental?-.145:.05,pitch=0;
      if(route.curve){
        const t=a.along/route.to,u=route.curve.getUtoTmapping(t);
        route.curve.getPoint(u,curvePoint);route.curve.getTangent(u,curveHeading);
        x=curvePoint.x-side*curveHeading.z*lane;
        z=curvePoint.z+side*curveHeading.x*lane;
        yaw=Math.atan2(curveHeading.x*side,curveHeading.z*side);
        elevation=curvePoint.y-.079;
      }
      let frame;
      if(route.pointAt){frame=route.pointAt(a.along,lane,side);({x,y:elevation,z}=frame.p);({yaw,pitch}=frame);}
      const sin=Math.sin(yaw),cos=Math.cos(yaw);
      const external=!lightweight&&a.external&&(!camera||camera.position.distanceToSquared(new T.Vector3(x,elevation,z))<900**2);
      const directionLamp=(frame?.merge||Math.abs(a.laneGoal-a.laneBlend)>.12)&&Math.floor(ms/375)%2===0;
      if(route.express)setTrail(a,new T.Vector3(x,elevation+height*.51,z),new T.Vector3(sin,Math.sin(pitch),cos),visible&&trails.visible&&a.speed>3,dt);
      for(const [partIndex,{mesh,offset,scale}] of parts.entries()){
        const forward=offset[2]*length/4.48,lateral=offset[0]*width/1.95*(partIndex===7&&a.laneGoal<a.laneBlend?-1:1);
        pose.position.set(x+sin*forward+cos*lateral,offset[1]*height/1.48+elevation+forward*Math.sin(pitch),z+cos*forward-sin*lateral);
        pose.rotation.set(-pitch,yaw,0,'YXZ');
        const effect=partIndex===6?braking:partIndex===7?directionLamp:partIndex===8?a.type==='emergency'&&Math.floor(ms/340)%2===0:true;
        if(visible&&effect&&(!external||partIndex>=2))pose.scale.set(scale[0]*width/1.95,scale[1]*height/1.48,scale[2]*length/4.48);
        else pose.scale.setScalar(0);
        pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
      }
      if(a.external&&!lightweight){
        const {asset,batches,index}=a.external;
        pose.position.set(x,elevation,z);pose.rotation.set(-pitch,yaw,0,'YXZ');
        const {x:w,y:h,z:d}=asset.size;
        if(visible&&external)pose.scale.set(width/w,height/h,length/d);else pose.scale.setScalar(0);
        pose.updateMatrix();
        for(const {mesh,local} of batches){
          externalPose.multiplyMatrices(pose.matrix,local);
          mesh.setMatrixAt(index,externalPose);
        }
      }
    });
    for(const {mesh} of parts)mesh.instanceMatrix.needsUpdate=true;
    if(!lightweight)for(const {mesh} of imported)mesh.instanceMatrix.needsUpdate=true;
    trailGeometry.attributes.position.needsUpdate=true;
  }};
}
