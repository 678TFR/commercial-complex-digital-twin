import { T,V,box,cylinder,exit,group,label,mark,room,stairs,windowGlass,disposeSceneObjects,colors as C } from './pro-scene-kit.js';
import { evacuation,fire,garage } from './pro-interiors.js';
import { electric,water } from './pro-systems.js';
import { isIncidentActive } from './incident-state.js';

function deviceMarker(root,id,x,y,z){
  const device=mark(group(root,x,y,z),id);
  cylinder(device,0,0,0,.43,.25,C.white);
  box(device,0,-.18,0,.3,.12,.3,C.teal,true);
  label(device,id,0,.65,0,2.6);
}

function schematic(root,{bounds,zone,regionName,floor,devices}){
  const size=bounds?.getSize(new T.Vector3());
  const width=T.MathUtils.clamp(size?.x??36,26,86),depth=T.MathUtils.clamp(size?.z??24,18,56);
  const middle=zone?.layout==='atrium';
  room(root,width,depth,middle?8:3.9);
  const sections=middle?['商业入口','中庭公共大厅','环廊连接']:[
    regionName?.includes('塔楼')?'办公区':'功能分区', '公共走廊', '消防通道'];
  const bay=width/3;
  for(const [i,name] of sections.entries()){
    const x=(i-1)*bay;
    box(root,x,.035,-depth*.20,bay-.6,.05,depth*.49,[0x324b5d,0x285969,0x364d5a][i]);
    label(root,name,x,.75,-depth*.38,Math.min(9,bay-1));
    if(i!==1){
      box(root,x,1.2,-depth*.04,bay-2,2.4,.18,C.trim);
      windowGlass(root,x,1.55,-depth*.035,bay-3,2.1);
    }
  }
  for(let x=-width*.43;x<=width*.46;x+=2.4)box(root,x,.065,depth*.22,1.4,.055,.1,C.teal,true);
  if(middle){
    stairs(root,0,0,depth*.31,2.4,depth*.48,3.1,15);
    for(const side of [-1,1]){
      const x=side*width*.36;
      box(root,x,3,-depth*.12,.45,6,.45,C.trim);
      box(root,side*width*.38,3.22,0,width*.24,.38,depth*.86,C.wall);
      box(root,side*width*.255,3.87,0,.12,.88,depth*.86,C.trim);
      windowGlass(root,x,5,-depth*.38,width*.19,2.4);
    }
    box(root,0,3.22,-depth*.35,width*.56,.36,depth*.15,C.wall);
    label(root,'二层环廊',0,4.25,-depth*.35,6);
  }
  const count=devices.length;
  devices.forEach((id,i)=>deviceMarker(root,id,(i-(count-1)/2)*Math.min(5,width/Math.max(1,count)),2.4,depth*.31));
  if(floor)label(root,floor+' · '+(regionName??''),0,4.7,-depth*.31,Math.min(12,width*.45));
  return {target:[0,.9,0],distance:Math.max(width,depth)*1.58};
}

function dining(root){
  const layout=fire(root);
  label(root,'餐饮后厨',-9,4.5,-8.1,6);
  for(const x of [-12,-9.9,-7.8]){
    box(root,x,.54,-8.8,1.8,1.08,1.2,0x8193a0);
    box(root,x,1.11,-8.8,1.87,.09,1.23,C.white);
  }
  box(root,-10,2.82,-8.8,5.5,.34,1.45,C.trim);
  exit(root,14,5,'EV-02');
  deviceMarker(root,'IC-D1',-9,2.55,-7.4);
  return layout;
}

function shop(root){
  room(root,26,19,4);
  windowGlass(root,-7,1.53,2.7,9.5,3);
  windowGlass(root,6,1.53,2.7,6,3);
  box(root,0,.036,5.65,25.6,.055,5.8,0x314c5d);
  for(const x of [-9,-5,2,6]){
    box(root,x,.71,-5.85,2.5,1.4,1.15,C.trim);
    box(root,x,1.46,-5.85,2.55,.10,1.2,C.white);
  }
  box(root,9,.56,-2.4,3,1.12,1.7,C.gold);
  label(root,'典型商铺',-2,3.8,2.85,6);
  label(root,'商业走廊',-1,.75,6,4);
  deviceMarker(root,'FA-02',-4,2.85,-2.6);
  deviceMarker(root,'FA-03',8,1.35,2.9);
  deviceMarker(root,'SC-201',-6,2.9,5.1);
  return {target:[0,.8,0],distance:42};
}

const factories={dining,electric,water,garage,evacuation,shop};

export function createDrilldownInterior(scene,options){
  const {zone,devices}=options;
  const root=new T.Group();
  root.name=zone?.name??'楼层功能剖面';
  root.position.set(0,-170,0);
  const factory=factories[zone?.layout];
  const layout=factory?factory(root):schematic(root,options);
  const anchors=new Map();
  root.traverse(object=>{if(object.userData.deviceId)anchors.set(object.userData.deviceId,object);});
  if(factory){
    const supplemental=devices.filter(id=>!anchors.has(id));
    supplemental.forEach((id,i)=>{
      const previous=root.children.length;
      deviceMarker(root,id,-8+i*4,2.1,6.2);
      anchors.set(id,root.children[previous]);
    });
  }
  for(const [id,anchor] of anchors)if(!devices.includes(id))delete anchor.userData.deviceId;
  const ray=new T.Raycaster(),pointer=new T.Vector2();
  const focusRing=new T.Mesh(new T.TorusGeometry(.68,.065,8,24),new T.MeshBasicMaterial({color:0x80ddff}));
  focusRing.rotation.x=-Math.PI/2;focusRing.visible=false;root.add(focusRing);
  const targets=[];
  for(const id of devices)anchors.get(id)?.traverse(object=>{if(object.isMesh)targets.push(object);});
  scene.add(root);
  root.updateWorldMatrix(true,true);
  const target=root.localToWorld(V(...layout.target));
  return {target,distance:layout.distance,
    pick(camera,x,y){
      ray.setFromCamera(pointer.set(x,y),camera);
      const object=ray.intersectObjects(targets,false)[0]?.object;
      if(!object)return null;
      let anchor=object;
      while(anchor!==root&&!anchor.userData.deviceId)anchor=anchor.parent;
      return anchor.userData.deviceId??null;
    },
    devicePosition(id){
      const anchor=anchors.get(id);
      if(!anchor)return null;
      const bounds=new T.Box3().setFromObject(anchor);
      const point=bounds.isEmpty()?anchor.getWorldPosition(new T.Vector3()):bounds.getCenter(new T.Vector3());
      focusRing.visible=true;
      focusRing.position.copy(root.worldToLocal(point.clone())).add(V(0,.75,0));
      return point;
    },
    clearDevice(){focusRing.visible=false;},
    update(ms,data,selected,dt){
      if(!zone||!layout.update)return;
      const {incident}=data;
      const active=isIncidentActive(incident)&&(devices.includes(incident.area.device)||
        ['water','evacuation'].includes(zone.layout)||
        (zone.layout==='garage'&&zone.floor.toLowerCase()===incident.area.view));
      const level=devices.reduce((previous,id)=>Math.max(previous,{normal:0,watch:1,alert:2}[data.deviceIndex[id]?.status]??0),0);
      layout.update(active?incident.elapsed:ms*.001,{incident:active?incident:null,selected,level,running:true,aux:false},dt);
    },
    dispose(){root.removeFromParent();disposeSceneObjects(root);},
  };
}
