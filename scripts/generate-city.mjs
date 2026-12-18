import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { bridgeApproaches, bridgeDeck, bridges, cbdBoundary, civicSites, generateCityLayout, roadWidth, surfaceRoadSpans, zoneHeight } from '../src/city-layout.js';
import { roadRoutes } from '../src/traffic-service.js';
import { drivingPaths, interchange, transportEdges, transportGroundOpenings } from '../src/transport-plan.js';

const city=generateCityLayout();
writeFileSync(new URL('../src/city-layout.generated.json',import.meta.url),JSON.stringify(city)+'\n');
writeFileSync(new URL('../public/data/jinji-fictional-layout.json',import.meta.url),JSON.stringify(city)+'\n');
console.log(`City seed ${city.seed}, ${city.lots.length} blocks, ${city.buildings.length} buildings`);

const assets=new URL('../public/assets/data/',import.meta.url);
for(const entry of ['raw','processed','city-plan','transport','terrain'])mkdirSync(new URL(entry+'/',assets),{recursive:true});
const data=new URL('../public/data/',import.meta.url);
const write=(path,value)=>writeFileSync(new URL(path,assets),JSON.stringify(value)+'\n');
const read=(path,base=assets)=>JSON.parse(readFileSync(new URL(path,base),'utf8'));
for(const file of ['jinji-overpass.json','jinji-download.json','jinji-query.overpassql'])copyFileSync(new URL(file,data),new URL('raw/'+file,assets));
for(const file of ['jinji-reference.geojson','jinji-local.json'])copyFileSync(new URL(file,data),new URL('processed/'+file,assets));
const rawPath='raw/jinji-infrastructure.json';
if(existsSync(new URL(rawPath,assets))){
  const raw=read(rawPath),source=read('raw/jinji-infrastructure-source.json');
  const {metadata}=read('jinji-local.json',data),[lon,lat]=metadata.originLonLat;
  const m=6378137*Math.PI/180;
  const position=p=>[+((p.lon-lon)*m*Math.cos(lat*Math.PI/180)).toFixed(2),+((lat-p.lat)*m).toFixed(2)];
  const features=raw.elements.map(item=>{
    const tags=item.tags,coordinates=item.geometry?.map(position)??(Number.isFinite(item.lon)?[position(item)]:[]);
    return {id:item.type+'/'+item.id,tags,nodes:item.nodes??[],coordinates,
      elevationM:Number.isFinite(Number(tags.ele))?Number(tags.ele):null,layer:tags.layer??null};
  });
  write('processed/jinji-infrastructure-local.json',{...source,attribution:metadata.attribution,license:metadata.license,
    timestamp:raw.osm3s.timestamp_osm_base,originLonLat:metadata.originLonLat,axes:['east','south'],features});
}
for(const region of ['suzhou','shanghai']){
  const file=`raw/expressway-${region}.json`;
  if(!existsSync(new URL(file,assets)))continue;
  const raw=read(file),source=read(`raw/expressway-${region}-source.json`);
  const [south,west,north,east]=source.bounds.split(',').map(Number);
  const lon=(west+east)/2,lat=(south+north)/2;
  const metres=6378137*Math.PI/180,rad=lat*Math.PI/180;
  const waysByNode=new Map();
  const ways=raw.elements.map(item=>{
    for(const id of item.nodes){
      if(!waysByNode.has(id))waysByNode.set(id,new Set());
      waysByNode.get(id).add(item.id);
    }
    return {id:'way/'+item.id,nodeIds:item.nodes,tags:item.tags,
      centerline:item.geometry.map(p=>[+((p.lon-lon)*metres*Math.cos(rad)).toFixed(2),+((lat-p.lat)*metres).toFixed(2)])};
  });
  const links=ways.filter(way=>way.tags.highway.endsWith('_link'));
  const joins=[...waysByNode].filter(([,ids])=>ids.size>1).map(([id,ids])=>({id:'node/'+id,ways:[...ids].map(value=>'way/'+value)}));
  write(`processed/expressway-${region}-topology.json`,{...source,originLonLat:[lon,lat],axes:['east','south'],
    snapshot:raw.osm3s.timestamp_osm_base,attribution:city.source.attribution,license:city.source.license,
    linkCount:links.length,junctions:joins,ways});
}
const towers=city.buildings.filter(b=>b.h>=180),inside=towers.filter(b=>b.zone==='cbd').length;
write('city-plan/cbd-zones.json',{source:city.source,seed:city.seed,design:'虚构城市规划',boundary:cbdBoundary,zoneHeight,civicSites,
  highRiseThresholdMetres:180,highRiseCount:towers.length,insideCbdCount:inside,buildings:city.buildings});
write('terrain/vertical-datum.json',{unit:'metre',verticalAxis:'Y',datum:'教学场景相对高程',demImported:false,
  source:'设计剖面及既有三维地形',portalOpenings:transportGroundOpenings});

const planar=surfaceRoadSpans().map(({axis,c,a,b})=>({id:`city-road-${axis}-${c}-${a}`,axis,c,a,b,width:roadWidth(axis,c)}));
const shorelineBridges=bridges.map((x,index)=>{
  const start=bridgeApproaches[0][0],end=bridgeApproaches[1][1],length=end-start;
  return {id:`city-bridge-${index}`,name:index===0?'星湾西桥':'星湾东桥',type:'滨水连梁桥',width:17,lanes:4,
    centerline:[[x,start],[x,end]],profile:[[0,-.145],[(bridgeDeck[0]-start)/length,2],[(bridgeDeck[1]-start)/length,2],[1,-.145]],
    direction:'both',bridge:true,tunnel:false,from:`public-bridge-${index}-start`,to:`public-bridge-${index}-end`,
    source:'既有虚构跨湖连接',modified:true,traffic:'模拟'};
});
const gradedEdges=[...transportEdges,...shorelineBridges];
for(const route of roadRoutes)planar.push({id:route.id,axis:route.axis==='x'?'z':'x',c:route.center,a:route.from,b:route.to,width:22});
const nodeId=([x,z])=>`surface:${x}:${z}`;
const joinNodes=new Map(),groundEdges=[];
function remember(point){const id=nodeId(point);joinNodes.set(id,{id,position:[point[0],-.145,point[1]]});return id;}
const sameAxis=(route,point)=>route.c===point[route.axis==='x'?0:1];
for(const route of planar){
  const {axis,c,a,b,width,id}=route,point=t=>axis==='x'?[c,t]:[t,c];
  const stations=new Set([a,b]);
  for(const other of planar)if(other.axis!==axis&&other.c>a&&other.c<b&&c>=other.a&&c<=other.b)stations.add(other.c);
  for(const road of gradedEdges)for(const p of [road.centerline[0],road.centerline.at(-1)]){
    const station=p[axis==='x'?1:0];
    if(sameAxis(route,p)&&station>a&&station<b)stations.add(station);
  }
  const split=[...stations].sort((p,q)=>p-q);
  for(let i=1;i<split.length;i++){
    const centerline=[point(split[i-1]),point(split[i])];
    groundEdges.push({id:id+'/'+i,parent:id,name:id,type:'地面道路',width,lanes:width>=17?4:2,centerline,profile:[[0,-.145],[1,-.145]],
      from:remember(centerline[0]),to:remember(centerline[1]),direction:'both',bridge:false,tunnel:false,source:'OSM 统计参考及既有虚构街网',modified:true,traffic:'模拟'});
  }
}
const links=[];
for(const edge of gradedEdges)for(const [index,id] of [edge.from,edge.to].entries()){
  const point=index?edge.centerline.at(-1):edge.centerline[0],elevation=edge.profile.at(index?-1:0)[1];
  joinNodes.set(id,{id,position:[point[0],elevation,point[1]]});
  if(elevation===-.145&&joinNodes.has(nodeId(point))&&!links.some(link=>link.node===id))links.push({node:id,surface:nodeId(point)});
}
write('transport/road-network.json',{axes:['east','height','south'],unit:'metre',nodes:[...joinNodes.values()],
  groundLinks:links,edges:[...gradedEdges,...groundEdges],drivingPaths,groundOpenings:transportGroundOpenings,
  gradeSeparatedCrossings:[{center:[interchange.x,interchange.z],lower:'west-south',upper:'south-cross-express',
    profiles:[interchange.low,interchange.high],directNode:false}],sourceReferences:['processed/expressway-suzhou-topology.json','processed/expressway-shanghai-topology.json']});
