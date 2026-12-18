import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/assets/', import.meta.url));
const license = 'https://creativecommons.org/publicdomain/zero/1.0/';
const headers = { 'User-Agent': 'CommercialTwinResearch/1.0 (educational visualization)' };
const entries = [];
const failures = [];

async function fetchBytes(url, expected) {
  if (new URL(url).protocol !== 'https:') throw new Error('HTTPS required');
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(32000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} at ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (expected && createHash(expected.kind).update(bytes).digest('hex') !== expected.hash)
    throw new Error('Source checksum mismatch at ' + url);
  return bytes;
}
const json = async url => JSON.parse(await fetchBytes(url));
const polyFiles = id => json('https://api.polyhaven.com/files/' + id);

async function save(record, files) {
  const saved = [];
  for (const file of files) {
    const local = join(root, file.path);
    await mkdir(dirname(local), { recursive: true });
    await writeFile(local, file.bytes);
    saved.push({ path: file.path, bytes: file.bytes.length, sha256: createHash('sha256').update(file.bytes).digest('hex'),
      source: file.source, ...(file.triangles ? { triangles: file.triangles } : {}) });
  }
  entries.push({ license: 'CC0-1.0', licenseUrl: license, ...record, files: saved });
  console.log(record.id, saved.map(file=>file.bytes).reduce((a,b)=>a+b,0)+' bytes');
}

const models = [
  ['mixed-tenant-block','buildings',[1,2],'样板区沿街混合商业与办公'],
  ['pencil-building','buildings',[1,2],'样板区窄面宽地块与特色立面'],
  ['office-tower','buildings',[1,2],'滨湖办公塔，LOD1/LOD2 地块替换'],
  ['korean-apartment-tower','buildings',[1,2],'现代带阳台高层住宅'],
  ['harbour-office','buildings',[1],'滨水低层商务与休闲街区'],
  ['glass-tower-lobby-floor','buildings',[1],'玻璃办公塔入口模块'],
  ['glass-tower-office-floor','buildings',[1],'幕墙办公塔标准层'],
  ['glass-tower-terrace-floor','buildings',[1],'幕墙办公塔退台模块'],
  ['glass-tower-crown','buildings',[1],'幕墙办公塔屋顶构架'],
  ['glass-tower-plant-floor','buildings',[1],'CBD 模块塔机电设备层与立面分带'],
  ['sugar-maple','vegetation',[2],'广场与滨水公园立体树冠'],
  ['city-street-lamp','street-furniture',[2],'沿路灯柱与 LED 灯头'],
  ['glass-bus-shelter','street-furniture',[2],'城市广场公交停靠亭'],
  ['concrete-planter','street-furniture',[2],'湖岸步道及剧院花池'],
  ['hatchback','vehicles',[2],'模拟车流及场地车辆'],
  ['family-sedan','vehicles',[2],'互通快速路轿车'],
  ['delivery-van','vehicles',[2],'快速路商务车辆与应急演示车辆'],
  ['city-bus','vehicles',[2],'快速路公交车辆'],
  ['cargo-hauler-van','vehicles',[2],'快速路厢式货运车辆'],
  ['black-steel-street-bollard','street-furniture',[2],'公共广场和亲水平台防撞柱'],
];
const textures = [
  ['worn_asphalt','asphalt','Amal Kumar','道路沥青、干燥时微反射'],
  ['concrete_pavers','pavers','Amal Kumar','花岗灰色铺装与剧院平台'],
  ['brushed_concrete','concrete','Dario Barresi, Dimitrios Savva','建筑灰色混凝土和石材底座'],
  ['grass_concrete_pavement','grass','Charlotte Baglioni','绿地和停车透水铺装'],
];
async function tevy(catalog,[id,group,lods,purpose]){
  const model=catalog.models.find(item=>item.slug===id);
  if(model?.license!=='CC0-1.0')throw new Error('Unapproved license for '+id);
  const files=await Promise.all(lods.map(async lod=>{
    const file=model.files.find(item=>item.lod===lod);
    const source=new URL(file.path,catalog.site).href;
    const bytes=await fetchBytes(source,{kind:'sha256',hash:file.sha256});
    if(bytes.toString('ascii',0,4)!=='glTF')throw new Error('Invalid GLB '+id);
    return {path:`models/${group}/${id}-lod${lod}.glb`,bytes,source,triangles:file.triangles};
  }));
  await save({id,name:model.name,author:'tevy',page:'https://tevy.dev/models/'+id,purpose,
    changes:'保留原压缩 GLB，运行时按米制包围盒缩放和落地，适配固定夜景材质。'},files);
}

async function polyTexture([id,key,author,purpose]){
  const meta=await polyFiles(id);
  const files=await Promise.all(Object.entries({color:'Diffuse',normal:'nor_gl',orm:'arm'}).map(async ([usage,format])=>{
    const file=meta[format]?.['1k']?.jpg;
    if(!file)throw new Error('Missing selected map '+id+'/'+format);
    return {path:`textures/pbr/${key}-${usage}.jpg`,
      bytes:await fetchBytes(file.url,{kind:'md5',hash:file.md5}),source:file.url};
  }));
  await save({id,name:id.replaceAll('_',' '),author,page:'https://polyhaven.com/a/'+id,purpose,
    changes:'选用 1K JPEG 漫反射、OpenGL 法线和打包 AO/粗糙度/金属度。'},files);
}

// Embed the authoritative glTF buffers and images in one browser-ready GLB.
async function polyBench(){
  const id='painted_wooden_bench';
  const f=(await polyFiles(id)).gltf['1k'].gltf;
  const gltf=JSON.parse(await fetchBytes(f.url,{kind:'md5',hash:f.md5}));
  const sources=[f.url];
  const add=async name=>{
    const file=f.include[name];
    if(!file)throw new Error('Unlisted glTF dependency '+name);
    sources.push(file.url);
    return fetchBytes(file.url,{kind:'md5',hash:file.md5});
  };
  if(gltf.buffers.length!==1)throw new Error('Unexpected buffer count');
  const chunks=[await add(gltf.buffers[0].uri)];
  let offset=chunks[0].length;
  for(const image of gltf.images){
    const data=await add(image.uri),pad=(4-offset%4)%4;
    chunks.push(Buffer.alloc(pad),data);offset+=pad;
    image.bufferView=gltf.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length})-1;
    image.mimeType=extname(image.uri)==='.png'?'image/png':'image/jpeg';
    delete image.uri;offset+=data.length;
  }
  const bin=Buffer.concat([...chunks,Buffer.alloc((4-offset%4)%4)]);
  gltf.buffers=[{byteLength:bin.length}];
  const raw=Buffer.from(JSON.stringify(gltf));
  const body=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,0x20)]);
  const head=Buffer.alloc(12);head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+body.length+bin.length,8);
  function chunk(type,data){const h=Buffer.alloc(8);h.writeUInt32LE(data.length);h.write(type,4);return [h,data];}
  await save({id,name:'Painted Wooden Bench',author:'Kirill Sannikov',page:'https://polyhaven.com/a/'+id,
    purpose:'公园、亲水平台可实例化长椅',changes:'外部 glTF 和 1K 依赖封装为自包含 GLB，运行时统一夜景。',
    sourceFiles:sources},[{path:'models/street-furniture/park-bench.glb',source:f.url,triangles:630,
    bytes:Buffer.concat([head,...chunk('JSON',body),...chunk('BIN\0',bin)])}]);
}

async function sky(){
  const id='rooftop_night',file=(await polyFiles(id)).hdri['1k'].hdr;
  await save({id,name:'Rooftop Night',author:'Greg Zaal',page:'https://polyhaven.com/a/'+id,
    purpose:'低亮度城市蓝调时刻玻璃及金属环境反射',changes:'使用 1K Radiance HDR，经 PMREM 预滤波并校准环境反射强度。'},
  [{path:'hdri/rooftop-night-1k.hdr',source:file.url,bytes:await fetchBytes(file.url,{kind:'md5',hash:file.md5})}]);
}

async function ambientMetal(){
  const id='Metal001',url='https://ambientcg.com/api/v2/full_json?id='+id+'&include=downloadData';
  const data=(await json(url)).foundAssets?.[0];
  const zip=data?.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads?.find(item=>item.attribute==='1K-JPG');
  if(!zip?.downloadLink)throw new Error('No public Metal001 1K JPG archive');
  const bytes=await fetchBytes(zip.downloadLink);
  const tail=bytes.lastIndexOf(Buffer.from([0x50,0x4b,5,6]));
  if(tail<0)throw new Error('Invalid archive');
  const count=bytes.readUInt16LE(tail+10);
  let position=bytes.readUInt32LE(tail+16);
  const files=[];
  for(let i=0;i<count;i++){
    if(bytes.readUInt32LE(position)!==0x02014b50)throw new Error('Invalid directory');
    const method=bytes.readUInt16LE(position+10),length=bytes.readUInt32LE(position+20);
    const nameLength=bytes.readUInt16LE(position+28),local=bytes.readUInt32LE(position+42);
    const name=bytes.toString('utf8',position+46,position+46+nameLength);
    const channel=name.match(/_(Color|NormalGL|Roughness|Metalness)\.jpg$/i)?.[1];
    if(channel){
      const offset=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28);
      const contents=bytes.subarray(offset,offset+length);
      if(![0,8].includes(method))throw new Error('Unsupported ZIP compression');
      files.push({path:'textures/pbr/metal-'+channel.toLowerCase()+'.jpg',source:zip.downloadLink,
        bytes:method===0?contents:inflateRawSync(contents,{maxOutputLength:3500000})});
    }
    position+=46+nameLength+bytes.readUInt16LE(position+30)+bytes.readUInt16LE(position+32);
  }
  if(files.length!==4)throw new Error('Incomplete Metal001 PBR set');
  await save({id,name:'Metal 001',author:'Lennart Demes / ambientCG',page:'https://ambientcg.com/view?id='+id,
    purpose:'剧院银灰屋面与滨水金属设施',changes:'提取 1K 颜色、OpenGL 法线、粗糙度和金属度。'},files);
}

const catalog=await json('https://tevy.dev/models.json');
let jobs=[
  ...models.map(item=>[item[0],()=>tevy(catalog,item)]),
  ...textures.map(item=>[item[0],()=>polyTexture(item)]),
  ['painted_wooden_bench',polyBench],['rooftop_night',sky],['Metal001',ambientMetal],
];
const requested=process.argv.slice(2);
const dataDir=join(root,'data');
const manifestPath=join(dataDir,'night-assets.json');
if(requested.length){
  const known=new Set(jobs.map(([id])=>id));
  if(requested.some(id=>!known.has(id)))throw new Error('Unknown asset ID');
  jobs=jobs.filter(([id])=>requested.includes(id));
  const previous=JSON.parse(await readFile(manifestPath,'utf8'));
  entries.push(...previous.entries.filter(entry=>!requested.includes(entry.id)));
  failures.push(...previous.failures.filter(entry=>!requested.includes(entry.id)));
}
for(let start=0;start<jobs.length;start+=5)await Promise.all(jobs.slice(start,start+5).map(async ([id,run])=>{
  try{await run();}catch(error){failures.push({id,error:error.message});console.warn(id,error.message);}
}));
await mkdir(dataDir,{recursive:true});
if(requested.length&&failures.some(entry=>requested.includes(entry.id)))process.exit(1);
await writeFile(manifestPath,JSON.stringify({
  schema:1,retrievedAt:new Date().toISOString(),entries:entries.sort((a,b)=>a.id.localeCompare(b.id)),failures,
},null,2)+'\n');
if(!entries.some(item=>item.id==='rooftop_night')||!entries.some(item=>item.id==='office-tower'))process.exitCode=1;
