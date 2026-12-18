import * as T from 'three';
import { cityObject, markSceneObject, tiers } from './scene-objects.js';
import { fitAsset, instanceAsset } from './city-assets.js';
import { civicSites, nearShore } from './city-layout.js';

const reservedBuildings=new Map([
  [25120,'stacked'],[24110,'office'],[23101,'office'],[22110,'office'],[9210,'office'],
  [22120,'stacked'],[24190,'stacked'],[26190,'stacked'],
  [25190,'residence'],[22201,'residence'],[9200,'residence'],
  [21210,'harbor'],[22190,'harbor'],
  [24130,'mixed'],[24160,'mixed'],[25170,'mixed'],[25120,'pencil'],[25180,'pencil'],
]);
const modelLabels={office:'玻璃幕墙办公塔',residence:'阳台住宅塔',harbor:'滨水商务楼',stacked:'组合幕墙与退台',
  mixed:'沿街混合商业',pencil:'窄面宽特色塔楼'};
const pickMaterial=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});
const pickBox=new T.BoxGeometry();

function stackTower(spec,assets){
  const [base,floor,terrace,crown]=['lobby','floor','terrace','crown'].map(key=>assets[key]?.[0]);
  const plant=assets.plant?.[0];
  if(!base||!floor||!terrace||!crown)return null;
  const group=new T.Group(),count=Math.max(5,Math.round(spec.h/4.5)-2);
  const first=spec.h*.11,cap=spec.h*.125,story=(spec.h-first-cap)/count;
  group.add(fitAsset(base,spec.w,first,spec.d));
  for(let i=0;i<count;i++){
    const set=i===Math.floor(count*.45)||i===Math.floor(count*.72);
    const scale=i>=count*.72?.72:i>=count*.45?.86:1;
    const mechanical=plant&&i>2&&i%9===0;
    const part=fitAsset(set?terrace:mechanical?plant:floor,spec.w*scale,story,spec.d*scale);
    part.position.set((1-scale)*spec.w*(spec.variant%2?.33:-.33),first+i*story,(1-scale)*spec.d*.17);
    group.add(part);
  }
  const top=fitAsset(crown,spec.w*.72,cap,spec.d*.72);
  top.position.set(.28*spec.w*(spec.variant%2?.33:-.33),spec.h-cap,.28*spec.d*.17);
  group.add(top);
  return group;
}

export function createHybridBuildings(city,assets={}){
  const dynamic=[],selected=[];
  return {
    selected,
    place(spec,record){
      const key=reservedBuildings.get(spec.id);
      if(!key)return false;
      const [main,far]=assets[key]??[];
      const model=key==='stacked'?stackTower(spec,assets):main?fitAsset(main,spec.w,spec.h,spec.d):null;
      if(!model)return false;
      const group=new T.Group();
      group.name=record.name;group.position.set(spec.x,-.145,spec.z);
      if(far){
        const lod=new T.LOD();
        lod.autoUpdate=false;
        lod.addLevel(model,0);lod.addLevel(fitAsset(far,spec.w,spec.h,spec.d),360,.13);
        group.add(lod);dynamic.push(lod);
      }else group.add(model);
      const proxy=new T.Mesh(pickBox,pickMaterial);
      proxy.position.y=spec.h*.5;
      proxy.scale.set(spec.w,spec.h,spec.d);
      record.properties['建筑原型']=modelLabels[key];
      record.properties['模型来源']='tevy · CC0';
      markSceneObject(proxy,record);group.add(proxy);city.add(group);
      selected.push(spec.id);
      return true;
    },
    update(camera){
      for(const item of dynamic)item.update(camera);
    },
  };
}

const placement=(x,y,z,yaw,scale,record)=>({position:[x,y,z],yaw,scale,record});
function prop(id,name,x,z,type,source='tevy'){
  return cityObject(id,name,type,[x,0,z],{'模型来源':source+' · CC0'});
}

export function addExternalFurnishings(city,assets){
  if(!assets)return [];
  const volumes=[],groups={lamp:[],shelter:[],planter:[],bench:[],bollard:[],maple:[]};
  const parks=civicSites.filter(site=>site.type==='park'||site.type==='square');
  for(const [i,park] of parks.entries()){
    const {x,z,w,d}=park;
    for(const [n,[dx,dz]] of [[-.39,-.29],[.38,.31],[.38,-.32],[-.32,.32]].entries()){
      const tx=x+w*dx,tz=z+d*dz,k=.65+(n+i)%3*.075;
      groups.maple.push(placement(tx,0,tz,n*1.4+i,[k,k,k],cityObject('import-tree-'+i+'-'+n,'公园乔木','城市植被',[tx,0,tz],{},tiers.background)));
    }
    for(const off of [-1,1]){
      const bx=x+w*.29*off,bz=z+d*.16;
      groups.bench.push(placement(bx,.02,bz,off*.35,[1.5,1.5,1.5],prop('import-bench-'+i+'-'+off,'景观休憩座椅',bx,bz,'公共设施','Poly Haven')));
      groups.planter.push(placement(bx,.03,z-d*.40,Math.PI/2,[1.45,1,1.45],
        prop('import-park-planter-'+i+'-'+off,'广场绿化花池',bx,z-d*.40,'景观设施')));
    }
  }
  for(const x of [-180,185,261,342,455]){
    const z=nearShore(x)+6.35;
    groups.planter.push(placement(x,.02,z,0,[1.22,1,1.2],prop('import-shore-planter-'+x,'湖滨组合花池',x,z,'景观设施')));
    const px=x+6;
    groups.bench.push(placement(px,.01,z-.35,Math.PI,[1.32,1.1,1.24],
      prop('import-shore-bench-'+x,'滨湖座椅',px,z-.35,'公共设施','Poly Haven')));
  }
  for(const [i,[x,z,yaw]] of [[219,166,0],[-224,166,0],[357,-231,Math.PI],[127,161,0]].entries()){
    groups.shelter.push(placement(x,.01,z,yaw,[1,1,1],prop('import-bus-station-'+i,'综合体周边公交停靠亭',x,z,'公交设施')));
    if(assets.shelter){
      const {x:w,y:h,z:d}=assets.shelter.size;
      volumes.push({box:[x-w/2,z-d/2,x+w/2,z+d/2],min:h*.73,max:h});
    }
  }
  for(const [i,[x,z,yaw]] of [[208,177,Math.PI/2],[-212,177,-Math.PI/2],[343,-186,-Math.PI/2],
    [382,-230,Math.PI],[425,-230,Math.PI],[466,-230,Math.PI],[-358,243,Math.PI/2],[216,288,Math.PI/2],
    [220,334,Math.PI/2],[220,377,Math.PI/2]].entries()){
    groups.lamp.push(placement(x,-.13,z,yaw,[.78,.78,.78],prop('import-avenue-lamp-'+i,'城市道路 LED 路灯',x,z,'道路设施')));
  }
  for(let i=0;i<7;i++){
    const x=124+i*7.6,z=179;
    groups.bollard.push(placement(x,.035,z,0,[1,1,1],cityObject('import-bollard-'+i,'广场防撞柱','道路设施',[x,0,z],{},tiers.background)));
  }
  for(const [key,items] of Object.entries(groups))instanceAsset(city,assets[key],items);
  return volumes;
}
