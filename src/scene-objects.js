import * as T from 'three';
import { regions } from './twin-data.js';

export const tiers=Object.freeze({core:1,city:2,background:3});
export const objectTypes=Object.freeze({core:'CORE_BUILDING',city:'CONTEXT_OBJECT',background:'BACKGROUND_OBJECT'});
export const coreName='大型商业与展示中心综合体';
export const coreObjects=[{id:'complex',name:coreName,category:'消防研究对象',zone:'核心商业综合体',view:'surface',
  position:[0,48,18],description:'双塔拱门、购物中心、会展中心与地下配套空间。'},
  ...regions.filter(r=>r.id!=='plaza').map(r=>({id:r.id,name:r.name,category:'核心建筑区域',
    zone:coreName,view:r.view,position:r.label,floors:r.floors,description:r.detail}))]
  .map(record=>({...record,objectType:objectTypes.core,interactiveLevel:tiers.core,isCoreBuilding:true}));
export const cityZone=(x,z)=>z<-468?'对岸商务区':z<-247?'滨水公共带':x<-196?'西侧城市街区':x>196?'东侧城市街区':'综合体周边';
export function cityObject(id,name,category,position,properties={},interactiveLevel=tiers.city){
  return {id,name,category,position,properties,zone:cityZone(position[0],position[2]),interactiveLevel,isCoreBuilding:false,
    objectType:interactiveLevel===tiers.background?objectTypes.background:objectTypes.city,
    description:'虚构城市 · 演示数据'};
}
export function markSceneObject(mesh,record){mesh.userData.sceneObject=record;return mesh;}
export function cityRoad(id,name,x,z,width,direction){
  const lanes=width>=21?6:width>=16?4:2;
  return cityObject(id,name,lanes>=4?'城市主干道':'城市支路',[x,0,z],{'车道数量':lanes+' 条（双向）','道路方向':direction});
}
export const plazaObject=cityObject('city-plaza','综合体城市广场','公共广场',[0,0,93],{'连接空间':'综合体主入口、地铁 A/B 口、商业落客区'});

// One registry collects model ownership and instance IDs, including unpickable background records.
export function sceneRegistry(roots){
  const records=new Map(coreObjects.map(record=>[record.id,record]));
  const targets=[];
  const matrix=new T.Matrix4();
  const placement=new T.Matrix4();
  function put(record,mesh,instanceId){
    if(!records.has(record.id))records.set(record.id,{...record,bounds:new T.Box3()});
    if(record.interactiveLevel===tiers.background)return;
    const bounds=records.get(record.id).bounds;
    if(mesh.isInstancedMesh&&instanceId===undefined&&!mesh.boundingBox)mesh.computeBoundingBox();
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    matrix.copy(mesh.matrixWorld);
    if(instanceId!==undefined){mesh.getMatrixAt(instanceId,placement);matrix.multiply(placement);}
    bounds.union((mesh.isInstancedMesh&&instanceId===undefined?mesh.boundingBox:mesh.geometry.boundingBox).clone().applyMatrix4(matrix));
  }
  for(const root of roots){
    root.updateWorldMatrix(true,true);
    root.traverse(mesh=>{
      if(!mesh.isMesh)return;
      let inherited=mesh.userData.sceneObject;
      for(let p=mesh.parent;!inherited&&p&&p!==root;p=p.parent)inherited=p.userData.sceneObject;
      const list=mesh.userData.sceneInstances;
      if(list){
        for(const [i,item] of list.entries())if(item)put(item,mesh,i);
        if(list.some(item=>item?.interactiveLevel===tiers.city))targets.push(mesh);
      }else if(inherited){
        put(inherited,mesh);
        if(inherited.interactiveLevel===tiers.city)targets.push(mesh);
      }
      if(inherited)mesh.userData.sceneOwner=inherited;
    });
  }
  return {records,targets,resolve(hit){
    const {object,instanceId}=hit;
    const record=object.userData.sceneInstances?.[instanceId]??object.userData.sceneOwner;
    return record?.interactiveLevel===tiers.city?records.get(record.id):null;
  }};
}
