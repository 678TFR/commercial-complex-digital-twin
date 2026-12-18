import * as T from 'three';
import { cityWeatherFog } from './rendering.js';
import { effectiveWeather, environmentState, weatherWind } from './environment-state.js';

const seed=n=>{const x=Math.sin(n*165.87+43.2)*45731.38;return x-Math.floor(x);};
function hazeTexture(){
  const size=64, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1;
    const amount=Math.max(0,1-Math.hypot(u,v))**1.7*(.82+.18*Math.sin(12*u+5*v));
    pixels.set([200,216,233,Math.round(amount*255)],(y*size+x)*4);
  }
  const texture=new T.DataTexture(pixels,size,size);texture.magFilter=T.LinearFilter;texture.needsUpdate=true;return texture;
}
function windTargets(root){
  const targets=[];
  root.traverse(mesh=>{
    if(!mesh.isInstancedMesh||!mesh.userData.weatherCanopy)return;
    const indices=[];
    for(let i=0;i<mesh.count;i++){
      const matrix=new T.Matrix4();mesh.getMatrixAt(i,matrix);
      const [x,,z]=matrix.elements.slice(12,15);
      if(Math.hypot(x,z)<330)indices.push({i,matrix});
    }
    if(indices.length){mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);targets.push({mesh,indices});}
  });
  return targets;
}
export function createWeatherEffectController(scene,site,city,camera){
  const layer=new T.Group();layer.name='可选三维天气';scene.add(layer);
  const cloudMat=new T.SpriteMaterial({map:hazeTexture(),color:0x738da8,transparent:true,depthWrite:false,opacity:0,fog:false});
  const clouds=Array.from({length:16},(_,i)=>{
    const cloud=new T.Sprite(cloudMat);
    const a=i*Math.PI/8;cloud.position.set(Math.cos(a)*(780+seed(i)*550),390+seed(i+10)*120,Math.sin(a)*(780+seed(i+27)*550));
    cloud.scale.set(510+seed(i+18)*580,105+seed(i+41)*113,1);layer.add(cloud);return cloud;
  });
  const count=820,positions=new Float32Array(count*6);
  const rainGeometry=new T.BufferGeometry();rainGeometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
  const rain=new T.LineSegments(rainGeometry,new T.LineBasicMaterial({color:0x9dc7e1,transparent:true,opacity:.36,depthWrite:false}));
  rain.frustumCulled=false;layer.add(rain);
  const ring=new T.RingGeometry(.87,1,14).rotateX(-Math.PI/2);
  const ripples=new T.InstancedMesh(ring,new T.MeshBasicMaterial({color:0xace0ef,transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide}),64);
  ripples.frustumCulled=false;layer.add(ripples);
  const crowns=[...windTargets(site),...windTargets(city)],m=new T.Matrix4();
  let bending=false,last=0;
  return {update(ms,surface){
    const now=ms/1000, weather=effectiveWeather(),active=surface&&environmentState().effects;
    const wind=weatherWind(weather), gust=Math.hypot(wind.x,wind.z);
    const strength=active?Math.min(1,weather.rain/7):0;
    layer.visible=active;
    cityWeatherFog.value=active?weather.fog:0;
    cloudMat.opacity=active?Math.max(0,(weather.cloud-22)/100)*.68:0;
    clouds.forEach(c=>{c.visible=cloudMat.opacity>.01;});
    rain.visible=ripples.visible=strength>.006;
    if(rain.visible){
      const n=Math.ceil(95+strength*(count-95));rainGeometry.setDrawRange(0,n*2);
      for(let i=0;i<n;i++){
        const phase=(seed(i+66)+now*(.42+seed(i+992)*.46))%1,p=i*6;
        const x=camera.position.x+(seed(i+890)-.5)*155+phase*wind.x*2.4;
        const z=camera.position.z+(seed(i+1290)-.5)*155+phase*wind.z*2.4;
        const y=Math.max(.8,camera.position.y-44)+(1-phase)*98;
        positions.set([x,y,z,x-wind.x*.075,y+1.15+strength*.95,z-wind.z*.075],p);
      }
      rainGeometry.attributes.position.needsUpdate=true;
      ripples.count=Math.ceil(19+strength*45);
      for(let i=0;i<ripples.count;i++){
        const phase=(now*.73+seed(i+436))%1;
        const size=.12+phase*(i<29?.82:2.40);
        const x=(seed(i+9)-.5)*(i<29?37:630),z=i<29?93+(seed(i+83)-.5)*25:-367+(seed(i+57)-.5)*97;
        m.makeScale(size,1,size);m.setPosition(x,i<29?.795:-2.26,z);ripples.setMatrixAt(i,m);
      }
      ripples.instanceMatrix.needsUpdate=true;
    }
    const sway=active&&gust>4.6;
    if((sway||bending)&&now-last>.075){
      for(const {mesh,indices} of crowns){
        for(const {i,matrix} of indices){
          m.copy(matrix);const phase=Math.sin(now*2.4+i*.81)*.034;
          if(sway){m.elements[12]+=wind.x*phase;m.elements[14]+=wind.z*phase;}
          mesh.setMatrixAt(i,m);
        }
        mesh.instanceMatrix.needsUpdate=true;
      }
      last=now;bending=sway;
    }
    return rain.visible||sway;
  }};
}
