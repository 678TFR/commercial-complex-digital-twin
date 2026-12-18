import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const assetUrl=path=>import.meta.env.BASE_URL+'assets/'+path;
const models={
  office:['buildings/office-tower-lod1.glb','buildings/office-tower-lod2.glb'],
  residence:['buildings/korean-apartment-tower-lod1.glb','buildings/korean-apartment-tower-lod2.glb'],
  harbor:['buildings/harbour-office-lod1.glb'],
  mixed:['buildings/mixed-tenant-block-lod1.glb','buildings/mixed-tenant-block-lod2.glb'],
  pencil:['buildings/pencil-building-lod1.glb','buildings/pencil-building-lod2.glb'],
  lobby:['buildings/glass-tower-lobby-floor-lod1.glb'],
  floor:['buildings/glass-tower-office-floor-lod1.glb'],
  terrace:['buildings/glass-tower-terrace-floor-lod1.glb'],
  crown:['buildings/glass-tower-crown-lod1.glb'],
  plant:['buildings/glass-tower-plant-floor-lod1.glb'],
  maple:['vegetation/sugar-maple-lod2.glb'],
  lamp:['street-furniture/city-street-lamp-lod2.glb'],
  shelter:['street-furniture/glass-bus-shelter-lod2.glb'],
  planter:['street-furniture/concrete-planter-lod2.glb'],
  bollard:['street-furniture/black-steel-street-bollard-lod2.glb'],
  bench:['street-furniture/park-bench.glb'],
  car:['vehicles/hatchback-lod2.glb'],
  sedan:['vehicles/family-sedan-lod2.glb'],
  van:['vehicles/delivery-van-lod2.glb'],
  bus:['vehicles/city-bus-lod2.glb'],
  truck:['vehicles/cargo-hauler-van-lod2.glb'],
};
const limit=(p,ms=12000)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('资源加载超时')),ms);
  p.then(result=>{clearTimeout(timer);resolve(result);},error=>{clearTimeout(timer);reject(error);});
});
const grade = {
  office:[0x8fa7c1,0xa4cbf4,.78],residence:[0xa4afa6,0xffdbab,.73],
  harbor:[0xa1b6c8,0xffdfbc,.68], modules:[0x9cb1cd,0xa6caf3,.71],
  mixed:[0xb5b3aa,0xe4cdb0,.59],pencil:[0x9aa6af,0xd3dfe5,.63],
};

function adaptModel(gltf,key){
  const root=gltf.scene;
  const shared=new Map();
  const [base,tint,gain]=grade[key]??(grade[(['lobby','floor','terrace','crown','plant'].includes(key)?'modules':'')]??[0xa8b9c8,0xe3ebff,.74]);
  function gradeMaterial(original){
    if(shared.has(original))return shared.get(original);
    const material=original.clone();
    material.color?.multiply(new T.Color(base).lerp(new T.Color(0xffffff),.36));
    if(key==='mixed'||key==='pencil')material.userData.quietFacade=true;
    if(material.emissive){
      // Keep the source window atlas and its dark panes. The fixed lift restores
      // lit glazing after the low-saturation blue or warm night grade.
      material.emissive.multiply(new T.Color(tint).lerp(new T.Color(0xffffff),.28));
      const windowLift=material.emissiveMap?1.12:1;
      material.emissiveIntensity=Math.min(2,material.emissiveIntensity*gain*windowLift);
    }
    if(material.transmission>0){
      material.transmission=0;
      material.transparent=true;
      material.opacity=.61;
      material.depthWrite=false;
      material.roughness=Math.max(.29,material.roughness);
    }
    if(key==='maple'){
      const leaf=/leaves/i.test(material.name);
      if(leaf)material.color.multiply(new T.Color(/autumn/i.test(material.name)?0x74865c:0xabbf8e));
    }
    if('envMapIntensity' in material)material.envMapIntensity=.84;
    shared.set(original,material);
    return material;
  }
  root.traverse(object=>{
    if(object.isMesh)object.material=Array.isArray(object.material)?object.material.map(gradeMaterial):gradeMaterial(object.material);
  });
  root.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(root);
  const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
  if(bounds.isEmpty()||[size.x,size.y,size.z].some(value=>!(value>0)))throw new Error('无法确认模型三轴尺寸');
  root.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));
  const pivot=new T.Group();pivot.add(root);pivot.updateMatrixWorld(true);
  return {pivot,size};
}

export function createCityAssetService(renderer){
  const manager=new T.LoadingManager();
  const offlineAsset=globalThis.offlineTwinAsset;
  if(offlineAsset)manager.setURLModifier(url=>offlineAsset(url)??url);
  const ktx=new KTX2Loader(manager).setTranscoderPath(assetUrl('data/basis/')).setWorkerLimit(2).detectSupport(renderer);
  const gltf=new GLTFLoader(manager).setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  const textures=new T.TextureLoader(manager);
  const cache=new Map(),warnings=[];
  function cached(key,load){
    if(!cache.has(key))cache.set(key,limit(load()).catch(error=>{warnings.push(key+' '+error.message);return null;}));
    return cache.get(key);
  }
  function model(key){
    return Promise.all(models[key].map(path=>cached(path,()=>gltf.loadAsync(assetUrl('models/'+path)).then(value=>adaptModel(value,key)))));
  }
  function texture(path,srgb){
    return cached(path,()=>textures.loadAsync(assetUrl(path)).then(value=>{
      value.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
      value.wrapS=value.wrapT=T.RepeatWrapping;
      value.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      return value;
    }));
  }
  function surfaces(){
    return Promise.all(['asphalt','pavers','concrete','grass','metal'].map(async key=>{
      const maps=key==='metal'?{map:'color',normalMap:'normalgl',roughnessMap:'roughness',metalnessMap:'metalness'}:
        {map:'color',normalMap:'normal',orm:'orm'};
      const loaded=await Promise.all(Object.entries(maps).map(async ([field,channel])=>
        [field,await texture('textures/pbr/'+key+'-'+channel+'.jpg',field==='map')]));
      return [key,Object.fromEntries(loaded.filter(([,value])=>value))];
    })).then(Object.fromEntries);
  }
  return {model,surfaces,warnings,
    hdr:()=>cached('rooftop-night-1k.hdr',()=>new HDRLoader(manager).loadAsync(assetUrl('hdri/rooftop-night-1k.hdr'))),
    async buildings(){
      const keys=['office','residence','harbor','mixed','pencil','lobby','floor','terrace','crown','plant'];
      return Object.fromEntries(await Promise.all(keys.map(async key=>[key,await model(key)])));
    },
    async furnishings(){
      const keys=['maple','lamp','shelter','planter','bollard','bench','car','sedan','van','bus','truck'];
      return Object.fromEntries(await Promise.all(keys.map(async key=>[key,(await model(key))[0]])));
    },
  };
}

export function fitAsset(asset,width,height,depth){
  const group=new T.Group();
  const node=asset.pivot.clone();
  group.scale.set(width/asset.size.x,height/asset.size.y,depth/asset.size.z);
  group.add(node);
  return group;
}

export function instanceAsset(parent,asset,placements){
  if(!asset||!placements.length)return [];
  const groups=[];
  const pose=new T.Object3D(),matrix=new T.Matrix4();
  asset.pivot.traverse(part=>{
    if(!part.isMesh)return;
    const batch=new T.InstancedMesh(part.geometry,part.material,placements.length);
    for(const [i,item] of placements.entries()){
      pose.position.fromArray(item.position);
      pose.rotation.y=item.yaw??0;
      pose.scale.fromArray(item.scale??[1,1,1]);
      pose.updateMatrix();
      matrix.multiplyMatrices(pose.matrix,part.matrixWorld);
      batch.setMatrixAt(i,matrix);
    }
    if(placements.some(item=>item.record))batch.userData.sceneInstances=placements.map(item=>item.record??null);
    parent.add(batch);
    groups.push(batch);
  });
  return groups;
}
