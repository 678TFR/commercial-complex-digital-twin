import { bridgeDeck, bridges, cityExtent, farBank, nearBank, wheelSite } from './city-layout.js';
import { buildWaterfront } from './city-waterfront.js';
import layout from './city-layout.generated.json' with { type:'json' };
import { buildCityDistricts } from './city-districts.js';
import { drawCityStreets } from './city-streets.js';
import * as T from 'three';
import { rail, v } from './building.js';
import { add, box, glow, groundRect, mapSurface, paint } from './urban-geometry.js';
import { cityObject,markSceneObject } from './scene-objects.js';
import { buildCityLandmarks } from './city-landmarks.js';
import { registerLakeReflection } from './city-lake.js';
import { addExternalFurnishings } from './city-hybrid.js';
import { buildInfrastructure } from './city-infrastructure.js';
import { transportGroundOpenings } from './transport-plan.js';

const terrain = mapSurface(paint(0x253b35),'grass',8,.37);

const farRoad = paint(0x222830);
const promenade = paint(0x444d4e);

const cityRoof = paint(0x232c37);

const distantLamp = glow(0xffc98d, .79);


function river(city) {
  // Two connections locate the waterfront on either side of the architectural axis.
  const [from,to]=bridgeDeck,center=(from+to)/2,span=to-from;
  for (const [index,x] of bridges.entries()) {
    const bridge=new T.Group();city.add(bridge);
    markSceneObject(bridge,cityObject('city-bridge-'+index,index===0?'星湾西桥':'星湾东桥','跨湖景观桥',[x,2,center],
      {'通行用途':'机动车与人行连接','桥面宽度':'17 m'}));
    box(bridge, farRoad, x, 1.3, center, 17, 1.4, span);
    for (let z = farBank+4; z < nearBank; z += 29) {
      box(bridge, terrain, x, -.94, z, 4.4, 3.4, 3.1);
      box(bridge, distantLamp, x - 8.15, 3.0, z, .55, .26, .55);
      box(bridge, distantLamp, x + 8.15, 3.0, z, .55, .26, .55);
    }
    for (const side of [-1, 1]){
      box(bridge, promenade, x + side * 8.21, 2.06, center, .42, .59, span);
      const arch=glow(0x93b9d4,.75);
      rail(bridge,t=>v(x+side*7.95,2.79+11.4*4*t*(1-t),from+span*t),.235,arch,false,48);
      for(let i=1;i<12;i++){
        const t=i/12,h=11.4*4*t*(1-t);
        box(bridge,promenade,x+side*7.95,2.79+h/2,from+span*t,.125,h,.14);
      }
    }
  }
}

function landmarks(city) {
  const {x,z,height,radius}=wheelSite;
  const frame = glow(0x99d6ed, 1.28);
  const structure = paint(0x465a70);
  const wheel=new T.Group();city.add(wheel);
  markSceneObject(wheel,cityObject('waterfront-wheel','滨湖观景摩天轮','滨水地标',[x,height,z],
    {'设施用途':'滨水观景','轮体直径':radius*2+' m','连接空间':'对岸休闲步道与滨水绿地'}));
  markSceneObject(box(city,paint(0x294237),x,-.144,z-1,74,.075,38),
    cityObject('waterfront-wheel-park','滨湖观景公园','街区公园',[x,0,z],{'开放空间':'湖岸步道、观景摩天轮及休闲绿地'}));
  const rotor=new T.Group();rotor.position.set(x,height,z);wheel.add(rotor);
  add(rotor, new T.TorusGeometry(radius, .39, 8, 72), frame, 0,0,0);
  add(rotor, new T.TorusGeometry(radius - 1.7, .23, 6, 72), structure, 0,0,-1);
  add(rotor,new T.SphereGeometry(.96,12,8),frame,0,0,0);
  // The visible spokes are thinner than an overview pixel. Pick the physical disc they occupy.
  const hitDisk=new T.CircleGeometry(radius,40);
  add(wheel,hitDisk,new T.MeshBasicMaterial({visible:false,side:T.DoubleSide}),x,height,z);
  const cabins=[];
  const window=new T.MeshPhysicalMaterial({color:0x344b62,metalness:.45,roughness:.29,clearcoat:.31});
  for (let i = 0; i < 24; i++) {
    const angle =i*Math.PI/12;
    const end=v(Math.cos(angle)*radius,Math.sin(angle)*radius,0);
    rail(rotor,t=>v(0,0,-1).lerp(end,t),.119,i%3===0?frame:structure,false,4);
    const cabin=new T.Group();cabin.position.copy(end);rotor.add(cabin);cabins.push(cabin);
    box(cabin,window,0,-.47,.24,1.53,1.28,1.17);
    box(cabin,frame,0,-1.09,.24,1.51,.12,1.17);
    box(cabin,structure,0,.18,.24,1.66,.16,1.26);
  }
  for (const side of [-1, 1]) {
    rail(wheel, t => v(x, height, z + 1).lerp(v(x + side * 15.5, 0, z + 6), t), .57, structure, false, 5);
  }
  box(wheel, cityRoof, x, .5, z + 2, 42, 1.45, 16);
  const tower = -552, depth = -892;
  box(city, structure, tower, 63, depth, 20, 126, 15);
  box(city, structure, tower, 130, depth, 11, 12, 9);
  box(city, structure, tower, 141, depth, 1.0, 12, 1.0);
  box(city, distantLamp, tower, 135.7, depth + .4, 9.2, .50, 8.2);
  box(city, glow(0xdc7f78, .8), tower, 147.2, depth, .65, .46, .65);
  return seconds=>{
    rotor.rotation.z=seconds*.033;
    for(const cabin of cabins)cabin.rotation.z=-rotor.rotation.z;
  };
}

function horizon(city){
  for(const [depth,shade,scale] of [[-3850,0x182b43,1.08],[-3130,0x15283e,.83],[-2700,0x122438,.62]]){
    const positions=[],indices=[];
    const height=(x,depthOffset)=>{
      const wave=Math.max(0,Math.sin(x*.0021+depth*.002))*.51+Math.max(0,Math.cos(x*.0039-.47))*.24;
      return (50+wave*205+Math.sin(x*.0107+depthOffset)*14+Math.cos(x*.025)*8)*scale;
    };
    for(let i=0;i<=134;i++){
      const x=(i-67)*59, front=depth+30*Math.cos(i*.14);
      positions.push(x,0,front+160,x,height(x,1),front,x+22,height(x,1)*.68,front-190,x,0,front-310);
      if(i<134)for(let band=0;band<3;band++){
        const j=i*4+band;indices.push(j,j+4,j+1,j+1,j+4,j+5);
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    const mat=new T.MeshBasicMaterial({color:shade,side:T.DoubleSide,fog:false});
    add(city,geo,mat);
  }
}

export function createCity(scene, openings, assets={}) {
  const city = new T.Group();
  city.name = '三维城市街区与滨水天际线';
  scene.add(city);
  groundRect(city, [-3250, nearBank, 3250, cityExtent[3]+160], -.24, terrain, [...openings,...transportGroundOpenings]).receiveShadow=true;
  groundRect(city, [-3250, cityExtent[1]-990, 3250, farBank], -.24, terrain);
  const roadVolumes=drawCityStreets(city);
  city.userData.cameraVolumes=[...buildCityDistricts(city,layout,assets.buildings),...roadVolumes];
  city.userData.cameraVolumes.push(...buildWaterfront(city));
  city.userData.cameraVolumes.push(...buildInfrastructure(city));
  river(city);
  const animateWheel=landmarks(city),landscape=buildCityLandmarks(city);
  city.userData.animateWater=seconds=>{city.userData.lake.userData.updateScene(seconds);animateWheel(seconds);landscape.animate(seconds);};
  city.userData.cameraVolumes.push(...landscape.volumes);
  city.userData.cameraVolumes.push(...addExternalFurnishings(city,assets.furnishings));
  horizon(city);
  registerLakeReflection(city);
  const {x,z,radius,height}=wheelSite;
  city.userData.cameraVolumes.push({box:[x-radius-1,z-3,x+radius+1,z+8],min:0,max:height+radius+1},
    {box:[-562,-900,-542,-884],min:0,max:148},
    ...bridges.map(x=>({box:[x-9,bridgeDeck[0],x+9,bridgeDeck[1]],min:-2.3,max:2.7})));
  for(const x of bridges)for(const side of [-1,1])for(let i=0;i<12;i++){
    const a=i/12,b=(i+1)/12,t=(a+b)/2;
    const [from,to]=bridgeDeck,span=to-from;
    city.userData.cameraVolumes.push({box:[x+side*7.95-.34,from+a*span,x+side*7.95+.34,from+b*span],min:2.3,max:2.8+11.4*4*t*(1-t)});
  }
  return city;
}
