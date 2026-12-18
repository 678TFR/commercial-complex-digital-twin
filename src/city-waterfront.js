import * as T from 'three';
import { add, box, glow, groundLight, lightQuad, mapSurface, markings, paint, ribbon, roadCurve } from './urban-geometry.js';
import { addCityTree, batchedTiles, cityVegetation } from './city-districts.js';
import { bridges, farBank, farShore, nearBank, nearShore } from './city-layout.js';
import { cityObject, cityRoad, markSceneObject } from './scene-objects.js';
import { createLake } from './city-lake.js';

const stone=mapSurface(paint(0x58646a),'pavers',2.8,.57);
const embankment=paint(0x334047);
const wood=paint(0x575047);
const grass=mapSurface(paint(0x384e40),'grass',5,.52);
const paving=mapSurface(paint(0x505654),'pavers',3.2,.52);
const bike=paint(0x524747);
const steel=paint(0x405260);
const shoreLamp=glow(0xe9b486,.88);
const shorePool=groundLight(0xdfcbb8,.11);
const deckLight=glow(0x8ab3c7,.73);
const scenicAsphalt=mapSurface(paint(0x334554),'asphalt',7,.53);

function strip(parent,from,to,edges,material,step=18){
  const count=Math.ceil((to-from)/step),points=[],uv=[],indices=[];
  for(let i=0;i<=count;i++){
    const x=T.MathUtils.lerp(from,to,i/count);
    for(const [y,z] of edges(x)){points.push(x,y,z);uv.push(x/19,z/10);}
    if(i<count){const j=i*2;indices.push(j,j+1,j+2,j+2,j+1,j+3);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  return material?add(parent,geometry,material):geometry;
}
const limits=[-1510,1510];
const rampGap=x=>bridges.some(b=>Math.abs(x-b)<12);

export function buildWaterfront(city){
  // Both banks and the water mesh share their vertices with the curving promenade layout.
  const lake=createLake(strip(city,-3250,3250,x=>[[-2.30,nearShore(x)],[-2.30,farShore(x)]]));
  city.add(markSceneObject(lake,cityObject('city-waterfront','双岸景观水域','滨水水体',[0,-2.3,(nearBank+farBank)/2],{'岸线':'滨水步道、观景栈桥及跨河桥梁'})));
  city.userData.lake=lake;
  const volumes=[];
  const trunks=[],crowns=[],seats=[],poles=[],lights=[],edge=[],rails=[],pools=[];
  const points=[[-537,-247],[-515,-258],...Array.from({length:22},(_,i)=>{
    const x=-482+i*53.5;return [x,nearShore(x)+13.1];
  }),[678,-261],[700,-247]];
  const scenic=roadCurve(points);
  const scenicRecord=cityRoad('waterfront-drive','环湾景观路',90,-259,8.2,'沿近岸南侧连接两端城市支路');
  const route={id:scenicRecord.id,name:scenicRecord.name,axis:'x',curve:scenic,from:0,to:scenic.getLength(),
    lane:2.28,center:0,bias:.23,signals:[],supplemental:true};
  scenicRecord.traffic=route;city.userData.routeSpecs.push(route);
  ribbon(city,scenic,10.4,-.112,stone,0,144);
  markSceneObject(ribbon(city,scenic,8.2,-.079,scenicAsphalt,0,144),scenicRecord);
  markings(city,scenic,0,.13,3.2,5.4,paint(0x8d8270),-.061);
  for(const [shore,sign,baseline] of [[nearShore,1,nearBank],[farShore,-1,farBank]]){
    const paths=[limits[0],...bridges.flatMap(x=>[x-10,x+10]),limits[1]];
    strip(city,-3250,3250,x=>[[-.217,shore(x)],[-.217,baseline+sign*9]],grass);
    strip(city,-3250,3250,x=>[[-2.34,shore(x)],[-.15,shore(x)]],embankment);
    for(let i=0;i<paths.length;i+=2){
      const mid=(paths[i]+paths[i+1])/2;
      markSceneObject(strip(city,paths[i],paths[i+1],x=>[[-.105,shore(x)+sign*.6],[-.105,shore(x)+sign*5.9]],paving),
        cityObject(`water-walk-${sign}-${i}`,sign===1?'近岸滨水步道':'对岸休闲步道','公共步行空间',[mid,0,shore(mid)],{'连接空间':'沿岸公园与观景栈桥'}));
      strip(city,paths[i],paths[i+1],x=>[[-.142,shore(x)+sign*7.2],[-.142,shore(x)+sign*9.65]],bike);
    }
    for(let x=limits[0]+8;x<limits[1];x+=9){
      if(rampGap(x))continue;
      const z=shore(x),z2=shore(x+9),length=Math.hypot(9,z2-z);
      if(!rampGap(x+9))rails.push([x+4.5,.72,(z+z2)/2+sign*.25,length,.10,.12,-Math.atan2(z2-z,9)]);
      edge.push([x,.24,z+sign*.30,.14,.73,.18]);
      if(Math.round((x-limits[0]-8)/9)%3===0){
        poles.push([x,1.02,z+sign*4.75,.15,2.34,.15]);lights.push([x,2.17,z+sign*4.75,.47,.22,.33]);
        pools.push([x,-.081,z+sign*3.7,10,1,6.4]);
        if(Math.abs(x)<510){
          seats.push([x+6,.29,z+sign*5.4,2.2,.38,.64]);
          if(Math.abs(shore(x)-baseline)>10)addCityTree(trunks,crowns,x+6,z+sign*12,x*6.71+sign);
        }
      }
    }
  }
  for(const [x,side,width,length] of [[0,1,24,22],[-305,1,17,17],[309,-1,20,18]]){
    const shore=(side===1?nearShore:farShore)(x),end=shore-side*length,z=(shore+end)/2;
    box(city,wood,x,-.04,z,width,.27,length+1.8);
    for(const sx of [-1,1]){
      box(city,steel,x+sx*(width/2-.3),.79,z,.1,.085,length);
      for(let j=0;j<4;j++)poles.push([x+sx*(width*.456),-.6,shore-side*(2+j*length/4),.15,2.75,.15]);
      lights.push([x+sx*(width*.44),.29,end+side*.55,.43,.35,.34]);
    }
    volumes.push({box:[x-width/2,Math.min(shore,end),x+width/2,Math.max(shore,end)],min:-1.9,max:.4});
  }
  // A low waterside shelter, set away from the towers' central sightline.
  const shelterX=-301,shelterZ=nearShore(shelterX)+14;
  box(city,stone,shelterX,.035,shelterZ,21,.32,11);
  box(city,steel,shelterX,3.54,shelterZ,17,.4,7.2);
  box(city,deckLight,shelterX,3.31,shelterZ+3.35,16,.07,.15);
  for(const x of [-7.2,7.2])for(const z of [-2.6,2.6])box(city,steel,shelterX+x,1.62,shelterZ+z,.31,3.4,.31);
  volumes.push({box:[shelterX-8.6,shelterZ-3.7,shelterX+8.6,shelterZ+3.7],min:3.1,max:3.77});
  batchedTiles(city,[[steel,rails],[steel,poles],[deckLight,edge],[shoreLamp,lights],[wood,seats],
    [steel,trunks],[shorePool,pools,lightQuad]],320);
  cityVegetation(city,crowns,320);
  return volumes;
}
