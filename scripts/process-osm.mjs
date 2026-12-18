import { readFileSync, writeFileSync } from 'node:fs';

const data=new URL('../public/data/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,data),'utf8'));
const write=(name,value)=>writeFileSync(new URL(name,data),JSON.stringify(value)+'\n');
const raw=read('jinji-overpass.json'),source=read('jinji-download.json');
const [south,west,north,east]=source.bbox;
const origin=[Number(((west+east)/2).toFixed(7)),Number(((south+north)/2).toFixed(7))];
const radians=Math.PI/180, meters=6378137*radians;
const round=(x,n=2)=>Number(x.toFixed(n));
const local=([lon,lat])=>[round((lon-origin[0])*meters*Math.cos(origin[1]*radians)),round((origin[1]-lat)*meters)];
const kind=t=>t.building?'building':t.highway?(/^(pedestrian|footway|path|cycleway|steps)$/.test(t.highway)?'walking':'road'):
  t.waterway||t.natural==='water'||t.natural==='wetland'?'water':t.leisure?'park':'green';
const same=(a,b)=>Boolean(a&&b&&a[0]===b[0]&&a[1]===b[1]);
const position=g=>g?.filter(p=>Number.isFinite(p?.lon)&&Number.isFinite(p?.lat)).map(p=>[p.lon,p.lat])??[];
const signedArea=ring=>ring.slice(1).reduce((sum,p,i)=>sum+ring[i][0]*p[1]-p[0]*ring[i][1],0)/2;
const boundary=(ring,outer)=>((signedArea(ring)>0)===outer?ring:[...ring].reverse());

function rings(members){
  const fragments=members.map(m=>position(m.geometry)).filter(a=>a.length>1),result=[];
  while(fragments.length){
    let chain=fragments.shift();
    while(!same(chain[0],chain.at(-1))){
      const i=fragments.findIndex(a=>same(a[0],chain.at(-1))||same(a.at(-1),chain.at(-1))||same(a[0],chain[0])||same(a.at(-1),chain[0]));
      if(i<0)break;
      const next=fragments.splice(i,1)[0];
      if(same(next[0],chain.at(-1)))chain.push(...next.slice(1));
      else if(same(next.at(-1),chain.at(-1)))chain.push(...next.reverse().slice(1));
      else if(same(next.at(-1),chain[0]))chain=[...next.slice(0,-1),...chain];
      else chain=[...next.reverse().slice(0,-1),...chain];
    }
    if(chain.length>=4&&same(chain[0],chain.at(-1)))result.push(chain);
  }
  return result;
}
function contains(ring,[x,y]){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}
function geometryFor(item,type){
  if(item.type==='relation'){
    const outer=rings(item.members.filter(m=>m.type==='way'&&m.role!=='inner')).map(r=>[boundary(r,true)]);
    for(const hole of rings(item.members.filter(m=>m.type==='way'&&m.role==='inner'))){
      outer.find(([r])=>contains(r,hole[0]))?.push(boundary(hole,false));
    }
    if(!outer.length)return null;
    return outer.length===1?{type:'Polygon',coordinates:outer[0]}:{type:'MultiPolygon',coordinates:outer};
  }
  const coordinates=position(item.geometry);
  if(coordinates.length<2)return null;
  const closed=coordinates.length>=4&&same(coordinates[0],coordinates.at(-1));
  const area=!['road','walking'].includes(type)||item.tags.area==='yes';
  if(closed&&area)return {type:'Polygon',coordinates:[boundary(coordinates,true)]};
  if(type==='building'||type==='park'||type==='green')return null;
  return {type:'LineString',coordinates};
}
const val=s=>s!==undefined&&/^\d+(?:\.\d+)?$/.test(s.trim())?Number(s):null;
function height(tag){
  const match=/^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?\s*$/.exec(tag??'');
  return match?round(Number(match[1])*(['ft',"'"].includes(match[2])?.3048:1)):null;
}
const attribution='© OpenStreetMap contributors';
const metadata={...source,attribution,source:'https://www.openstreetmap.org/copyright',license:'https://opendatacommons.org/licenses/odbl/1-0/',
  boundsOrder:'south, west, north, east',originLonLat:origin,projection:'Local equirectangular, WGS84; X east, Y up, Z south; 1 unit = 1 metre'};
const usedWays=new Set(raw.elements.filter(x=>x.type==='relation').flatMap(x=>x.members
  .filter(m=>m.type==='way').map(m=>kind(x.tags)+':'+m.ref)));
const skipped=[];
const features=raw.elements.flatMap(item=>{
  const tags=item.tags??{},category=kind(tags),id=item.type+'/'+item.id;
  if(item.type==='way'&&usedWays.has(category+':'+item.id)&&!tags.highway&&!tags.waterway)return [];
  const geometry=geometryFor(item,category);
  if(!geometry){skipped.push(id);return [];}
  return [{type:'Feature',id,properties:{category,tags,heightM:height(tags.height),levels:val(tags['building:levels']),lanes:val(tags.lanes)},geometry}];
});
const counts=Object.fromEntries(['building','road','walking','water','green','park'].map(k=>[k,features.filter(f=>f.properties.category===k).length]));
if(Object.values(counts).some(n=>n===0))throw new Error('Missing feature category in downloaded sample');
write('jinji-reference.geojson',{type:'FeatureCollection',sourceBounds:[west,south,east,north],
  metadata:{...metadata,sourceBoundsNote:'Selected by bbox; complete ways and multipolygon members may continue beyond it.',counts,skipped},features});

const convert=c=>typeof c[0]==='number'?local(c):c.map(convert);
const planar=features.map(f=>({id:f.id,properties:f.properties,geometry:{type:f.geometry.type,coordinates:convert(f.geometry.coordinates)}}));
write('jinji-local.json',{metadata:{...metadata,counts},coordinateOrder:['x','z'],features:planar});

// Reduce the reference to bounded district statistics. The virtual city never consumes geographic footprints directly.
const major=/^(motorway|trunk|primary|secondary|tertiary)$/;
const grid=5, cells=Array.from({length:grid*grid},()=>({buildings:0,green:0,water:0,roads:0,walking:0}));
const [minX,minZ]=local([west,north]),[maxX,maxZ]=local([east,south]);
function cellAt(x,z){
  const u=Math.floor(grid*(x-minX)/(maxX-minX)),v=Math.floor(grid*(z-minZ)/(maxZ-minZ));
  return u>=0&&u<grid&&v>=0&&v<grid?cells[v*grid+u]:null;
}
const line=(coords)=>coords.slice(1).flatMap((b,i)=>{
  const a=coords[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/28));
  return Array.from({length:n},(_,j)=>[a[0]+(b[0]-a[0])*(j+.5)/n,a[1]+(b[1]-a[1])*(j+.5)/n]);
});
const arterialLanes=[];
const topHeights=[];
for(const f of planar){
  const {category,tags,lanes,heightM,levels}=f.properties;
  const {type,coordinates}=f.geometry;
  if(category==='road'&&major.test(tags.highway)&&lanes)arterialLanes.push(lanes);
  if(category==='building'){
    const coords=type==='Polygon'?coordinates[0]:coordinates[0][0];
    const center=coords.reduce(([x,z],[a,b])=>[x+a/coords.length,z+b/coords.length],[0,0]);
    const bin=cellAt(...center);
    if(bin){bin.buildings++;if(heightM||levels)topHeights.push(heightM??levels*3.4);}
  }else{
    const paths=type==='LineString'?[coordinates]:type==='Polygon'?coordinates:coordinates.flat();
    const key=category==='park'?'green':category==='road'?'roads':category;
    for(const path of paths)for(const point of line(path)){
      const bin=cellAt(...point);if(bin)bin[key]++;
    }
  }
}
const average=(a,fallback)=>a.length?a.reduce((sum,v)=>sum+v,0)/a.length:fallback;
const normalize=key=>{const max=Math.max(1,...cells.map(c=>c[key]));return cells.map(c=>round(Math.sqrt(c[key]/max),3));};
const median=a=>{const sorted=a.toSorted((x,y)=>x-y),i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;};
const reference={attribution,license:metadata.license,origin,grid,counts,
  arterialLanes:round(average(arterialLanes,4)),typicalMeasuredHeight:topHeights.length?round(median(topHeights)):32,
  buildingDensity:normalize('buildings'),greenDensity:normalize('green'),waterEdges:normalize('water'),
  roadDensity:normalize('roads'),walkDensity:normalize('walking')};
write('jinji-profile.json',{...reference,metadata});
writeFileSync(new URL('../src/jinji-profile.json',import.meta.url),JSON.stringify(reference)+'\n');
console.log(JSON.stringify({counts,skipped:skipped.length,heights:topHeights.length,laneSamples:arterialLanes.length,metadata},null,2));
