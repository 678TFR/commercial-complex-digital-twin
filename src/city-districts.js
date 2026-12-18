import * as T from 'three';
import { random } from './building.js';
import { batch, glow, paint } from './urban-geometry.js';
import { cityObject, tiers } from './scene-objects.js';
import { fixWorldAtmosphere } from './rendering.js';
import { cityPrototypes, footprints, sectionPlacement } from './city-prototypes.js';
import { createHybridBuildings } from './city-hybrid.js';
import { mapSurface } from './urban-geometry.js';

const concrete=mapSurface(paint(0xe5e6e3,.76),'concrete',3.5,.27,true);
const stone=mapSurface(new T.MeshStandardMaterial({color:0xe8e5de,roughness:.67,metalness:.12,side:T.DoubleSide}),'concrete',2.3,.43,true);
const skinGlass=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.34,metalness:.51,
  clearcoat:.24,clearcoatRoughness:.42,envMapIntensity:1.18,side:T.DoubleSide});
const shopGlass=new T.MeshPhysicalMaterial({color:0xe0eaf0,roughness:.49,metalness:.33,
  clearcoat:.12,clearcoatRoughness:.46,envMapIntensity:.83,side:T.DoubleSide});
const skins={office:skinGlass,hotel:skinGlass,home:concrete,stone,shop:shopGlass};
const roofs=paint(0x283341,.84);
const structure=new T.MeshStandardMaterial({color:0x637a8a,roughness:.37,metalness:.55});
const shutters=new T.MeshStandardMaterial({color:0x3c5667,roughness:.46,metalness:.32});
const glass=new T.MeshStandardMaterial({color:0xffffff,roughness:.33,metalness:.26,envMapIntensity:.28});
const windows=glow(0xffffff,.76);
const windowGeometry=new T.BoxGeometry();
{
  const size=128,width=size*2, pixels=new Uint8Array(width*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<width;x++){
    const u=x%size;
    const edge=Math.min(u,y,size-1-u,size-1-y)/size;
    const frame=T.MathUtils.smoothstep(edge,.014,.044);
    const blind=.84+.16*T.MathUtils.smoothstep(y/size,.18,.77);
    const partition=1-.16*Math.exp(-((u/size-.57)**2)*6200);
    const luminance=x<size?Math.round(54+170*frame*blind*partition):35;
    pixels.set([luminance,luminance,luminance,255],(y*width+x)*4);
  }
  const atlas=new T.DataTexture(pixels,width,size);
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.magFilter=T.LinearFilter;atlas.minFilter=T.LinearMipmapLinearFilter;
  atlas.generateMipmaps=true;atlas.needsUpdate=true;
  windows.map=atlas;
  const uv=windowGeometry.attributes.uv;
  for(let i=0;i<uv.count;i++)
    uv.setX(i,(i>=16?.023:.52)+uv.getX(i)*.453);
}
const block=paint(0x343b40);
const lawn=mapSurface(paint(0x344e41),'grass',4.4,.45);
const path=paint(0x4b4d47);
const trunk=paint(0x414139);
const plants=paint(0xffffff);
const canopy=new T.IcosahedronGeometry(.5,1);
const treeShapes=[canopy,new T.SphereGeometry(.5,9,6),new T.ConeGeometry(.5,1,7)];
treeShapes.forEach(g=>{g.userData.cityCanopy=true;});
export { trunk as cityBark };
const colors=Object.fromEntries(Object.entries({office:[0x394a59,0x4b535a,0x344353,0x444955],
  residential:[0x4a4846,0x525353,0x384650,0x4c4847],retail:[0x51514a,0x3f555b,0x4e4642,0x515663],
  street:[0x574d44,0x485554,0x535452,0x4d4341],business:[0x4d6779,0x415469,0x4a5a69,0x465a68],
  hotel:[0x655e60,0x53576b,0x5a5d65,0x62605d],civic:[0x5f6669,0x626b70,0x5b645f,0x535c64]}).map(([k,p])=>[k,p.map(c=>new T.Color(c))]));
const windowTints=[0xb7a495,0xa6bac8,0x80919d,0xc3af98,0xb5c4ca].map(c=>new T.Color(c));
const glassTints=[0x435c70,0x49667b,0x485969,0x526175].map(c=>new T.Color(c));
const greens=[0x335243,0x3e5743,0x345245,0x4e5c3a].map(c=>new T.Color(c));

function splitTiles(rows,size){
  const tiles=new Map();
  for(const row of rows){
    const key=Math.floor(row[0]/size)+':'+Math.floor(row[2]/size);
    if(!tiles.has(key))tiles.set(key,[]);
    tiles.get(key).push(row);
  }
  return tiles;
}

export function batchedTiles(parent, entries, size=310){
  for(const [material,rows,geometry] of entries){
    const tiles=splitTiles(rows,size);
    for(const tile of tiles.values()){
      const mesh=batch(parent,material,tile,geometry);
      if(geometry?.userData.cityCanopy||geometry?.type==='IcosahedronGeometry')mesh.userData.weatherCanopy=true;
    }
  }
}
function stageFacadeDetails(parent,panes){
  // Silhouettes, picking and luminous windows stay resident. Only non-emissive pane detail is staged.
  const size=172;
  const pending=[...splitTiles(panes,size)].map(([key,rows])=>{
    const [i,j]=key.split(':').map(Number);
    return {x:(i+.5)*size,z:(j+.5)*size,rows};
  });
  const loaded=[];
  return (camera,range=355)=>{
    const {x,y,z}=camera.position;
    for(const tile of loaded){
      tile.model.visible=range>0&&y<325&&Math.hypot(x-tile.x,y*.8,z-tile.z)<range+55;
    }
    if(!range||!pending.length||y>310)return;
    const index=pending.findIndex(tile=>Math.hypot(x-tile.x,y*.8,z-tile.z)<range);
    if(index<0)return;
    const [tile]=pending.splice(index,1);
    const model=batch(parent,glass,tile.rows);
    loaded.push({...tile,model});
    fixWorldAtmosphere(model);
  };
}
export function addCityTree(bark,crowns,x,z,id,small=false){
  const form=Math.floor(random(id+71)*4);
  const h=(small?2.65:4.25)+random(id)*3.6;
  const diameter=h*(form===2?.52:.67+random(id+6)*.48);
  const color=greens[Math.floor(random(id+3)*greens.length)];
  bark.push([x,h*.34-.15,z,h*.044,h*.74,h*.045]);
  function crown(px,py,pz,w,high,d,shape,shade){
    const row=[px,py-.15,pz,w,high,d,id%7,shade];
    row.treeForm=shape;crowns.push(row);
  }
  crown(x,h*.79,z,diameter,h*(form===2?1.11:.74),diameter*.90,form===2?2:form===0?1:0,color);
  if(form!==2&&!small){
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3+id*.73;
      crown(x+Math.cos(a)*diameter*.26,h*(.69+i*.061),z+Math.sin(a)*diameter*.24,
        diameter*.61,h*.48,diameter*.56,i%2,color.clone().multiplyScalar(.87+i*.075));
    }
  }
}
export function cityVegetation(parent,rows,tileSize=310,local=false){
  const shapes=treeShapes.map((geometry,i)=>[plants,rows.filter(row=>(row.treeForm??0)===i),geometry]);
  if(local){
    for(const [material,instances,geometry] of shapes)batch(parent,material,instances,geometry);
  }else batchedTiles(parent,shapes,tileSize);
}
const prismCache=new Map();
function prism(shape,taper){
  const key=shape+'/'+taper;
  if(prismCache.has(key))return prismCache.get(key);
  const ring=footprints[shape],positions=[],triangles=[];
  for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[nx,nz]=ring[(i+1)%ring.length],j=positions.length/3;
    positions.push(x,-.5,z,x*taper,.5,z*taper,nx,-.5,nz,nx*taper,.5,nz*taper);
    triangles.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const faces=T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(...p)),[]);
  for(const top of [false,true]){
    const start=positions.length/3,s=top?taper:1;
    for(const [x,z] of ring)positions.push(x*s,top?.5:-.5,z*s);
    for(const [a,b,c] of faces)triangles.push(start+a,start+(top?c:b),start+(top?b:c));
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(positions,3));result.setIndex(triangles);result.computeVertexNormals();
  prismCache.set(key,result);
  return result;
}

function facadeLamps(spec,part,{x,z,w,d,y,h},skin,out){
  const {id,tier,variant}=spec;
  const detailed=tier==='district';
  const ring=footprints[part.shape],office=skin==='office',frontage=skin==='shop';
  const floorCount=Math.max(1,Math.floor(h/(office?4.1:frontage?4.8:3.65)));
  const floorHeight=h/floorCount;
  for(let face=0;face<ring.length;face++){
    const a=ring[face],b=ring[(face+1)%ring.length];
    const sx=(a[0]+b[0])*w/2,sz=(a[1]+b[1])*d/2;
    const tx=(b[0]-a[0])*w,tz=(b[1]-a[1])*d,side=Math.hypot(tx,tz);
    if(side<1.35)continue;
    const dx=tz/side,dz=-tx/side,angle=Math.atan2(dx,dz);
    const bays=Math.max(1,Math.round(side/(detailed?(office?3.55:skin==='hotel'?3.25:4.5):tier==='horizon'?10:5.4)));
    const step=tier==='horizon'?3:1;
    for(let floor=0;floor<floorCount;floor+=step){
      const relative=(floor+.57)/floorCount;
      const taper=T.MathUtils.lerp(1,part.taper,relative);
      const py=y+relative*h;
      const occupancy=random(id+face*41.12+floor*29.78+part.base*217);
      for(let bay=0;bay<bays;bay++){
        const bayGroup=Math.floor(bay/(office||frontage?3:2));
        const key=id+face*154.7+floor*37.51+bayGroup*19.73;
        const occupancyRate=frontage?.65:office?.14+occupancy*.43:skin==='hotel'?.44:.29+occupancy*.16;
        const lit=random(key)<occupancyRate*(tier==='horizon'?.82:1);
        if(!lit&&!detailed)continue;
        const shift=(bay+.5)/bays-.5;
        const wx=x+(sx+tx*shift)*taper+dx*.105,wz=z+(sz+tz*shift)*taper+dz*.105;
        const paletteIndex=Math.floor(random(key+28)*windowTints.length);
        const tint=(office?windowTints[paletteIndex%2?1:4]:skin==='home'?windowTints[paletteIndex%2?0:3]:windowTints[paletteIndex]).clone();
        if(tier!=='district')tint.multiplyScalar(tier==='horizon'?.29:.52);
        const width=side*taper/bays*(office?.87:frontage?.88:skin==='hotel'?.66:.60+variant*.068);
        const height=Math.min(3.5,floorHeight*(office?.66:frontage?.78:.46));
        (lit?out.lights:out.panes).push([wx,py,wz,width,height,.14,angle,lit?tint:glassTints[variant]]);
      }
      if(tier!=='horizon'&&side>3&&(office||frontage)){
        const floorY=y+floor*h/floorCount;
        const ratio=T.MathUtils.lerp(1,part.taper,floor/floorCount);
        const horizontal=[x+sx*ratio+dx*.13,floorY+.08,z+sz*ratio+dz*.13,side*ratio,.15,.27,angle];
        out.joints.push(horizontal);
      }
      if(detailed&&(out.trim==='balcony'||out.trim==='bands')&&(floor%2===0||frontage)&&side>5){
        const width=side*taper*(out.trim==='balcony'?.73:.98);
        const offset=out.trim==='balcony'?.48:.12;
        out.detail.push([x+sx*taper+dx*offset,py-floorHeight*.36,z+sz*taper+dz*offset,width,.22,out.trim==='balcony'?1.26:.39,angle]);
      }
    }
    if(detailed&&out.trim==='fins'&&side>5)for(let bay=1;bay<bays;bay+=2){
      const t=bay/bays-.5,mid=(1+part.taper)/2;
      out.detail.push([x+(sx+tx*t)*mid+dx*.10,y+h*.51,z+(sz+tz*t)*mid+dz*.10,.17,h*.92,.26,angle]);
    }
    if(detailed&&out.trim==='frame'&&side>4){
      for(const end of [-.405,.405])out.detail.push([x+(sx+tx*end)*part.taper+dx*.16,y+h*.50,
        z+(sz+tz*end)*part.taper+dz*.16,.34,h,.33,angle]);
    }
    if(detailed&&part.top>.70&&side>2){
      out.detail.push([x+sx*part.taper,y+h+.25,z+sz*part.taper,side*part.taper,.55,.28,angle]);
    }
    if(out.trim==='edge'||out.trim==='crown'){
      out.crowns.push([x+sx*part.taper,y+h-.15,z+sz*part.taper,side*part.taper,.17,.19,angle]);
    }
  }
}
export function buildCityDistricts(parent,layout,buildingAssets){
  const masses=new Map();
  const hybrid=createHybridBuildings(parent,buildingAssets);
  parent.userData.hybridBuildings=hybrid;
  const caps=[],lights=[],panes=[],pads=[],parkLand=[],paths=[],bark=[],crowns=[],trim=[],frames=[],joints=[],volumes=[];
  for(const lot of layout.lots){
    const [a,b,c,d]=lot.bounds,w=c-a,l=d-b,x=(a+c)/2,z=(b+d)/2;
    const detailed=lot.tier==='district';
    const surface=[x,-.205,z,w,.09,l];
    if(lot.park)surface.sceneObject=cityObject('city-park-'+lot.seed,lot.civic?'中央绿轴':'街区绿地 '+lot.seed,
      lot.civic?'公共绿地':'街区公园',[x,0,z],{'开放空间':'步行与休闲'},lot.tier==='horizon'?tiers.background:tiers.city);
    (lot.park?parkLand:pads).push(surface);
    if(!lot.park)continue;
    if(detailed){
      paths.push([x,-.141,z,w,.036,2.4],[x,-.141,z,2.3,.036,l]);
      const n=Math.min(12,Math.max(2,Math.floor(w*l/390)));
      for(let i=0;i<n;i++){
        const px=a+3+random(lot.seed+i*13.19)*(w-6),pz=b+3+random(lot.seed+i*17.17)*(l-6);
        if(Math.abs(px-x)>2&&Math.abs(pz-z)>2)addCityTree(bark,crowns,px,pz,lot.seed+i*26.73);
      }
    }
  }
  for(const spec of layout.buildings){
    const {x,z,w,d,h,type,tier,variant}=spec;
    const prototype=cityPrototypes[spec.prototype];
    const color=colors[type][variant];
    const detailed=tier==='district';
    const use={office:'写字楼',residential:'住宅楼',retail:'商业楼',street:'沿街商铺',hotel:'商务酒店',civic:'公共建筑',business:'商务大厦'}[type];
    const floors=Math.max(1,Math.floor(h/(type==='office'?4.4:type==='residential'?3.9:4)));
    const info=cityObject('city-building-'+spec.id,use+' '+spec.id,use,[x,0,z],
      {'建筑用途':use,'建筑原型':prototype.name,'楼层数量':floors+' 层','模拟建筑高度':h.toFixed(1)+' m'},tier==='horizon'?tiers.background:tiers.city);
    Object.assign(info,{height:h,floors});
    if(hybrid.place(spec,info)){
      volumes.push({box:[x-w*.5,z-d*.5,x+w*.5,z+d*.5],min:-.15,max:h});
      continue;
    }
    for(const part of prototype.sections){
      const placement=sectionPlacement(spec,part);
      const skin=part.skin??prototype.facade;
      const geo=prism(part.shape,part.taper);
      const material=skins[skin];
      if(!masses.has(material))masses.set(material,new Map());
      const geometryRows=masses.get(material);
      if(!geometryRows.has(geo))geometryRows.set(geo,[]);
      const row=[placement.x,placement.y+placement.h/2,placement.z,placement.w,placement.h,placement.d,0,color];
      row.sceneObject=info;
      geometryRows.get(geo).push(row);
      const points=footprints[part.shape].map(([u,v])=>[placement.x+placement.w*u,placement.z+placement.d*v]);
      volumes.push({points,min:placement.y,max:placement.y+placement.h+.65});
      facadeLamps(spec,part,placement,skin,{lights,panes,detail:frames,joints,crowns:trim,trim:prototype.trim});
      if(detailed&&part.top>.74&&placement.w>10){
        caps.push([placement.x,placement.y+placement.h+.45,placement.z,placement.w*.28,.83,placement.d*.28]);
        caps.push([placement.x+placement.w*.15,placement.y+placement.h+.35,placement.z-placement.d*.10,placement.w*.13,.67,placement.d*.22]);
      }
    }
  }
  batchedTiles(parent,[[block,pads],[lawn,parkLand],[path,paths],[trunk,bark],
    ...[...masses].flatMap(([material,forms])=>[...forms].map(([geometry,rows])=>[material,rows,geometry])),
    [roofs,caps],[structure,frames],[shutters,joints],[windows,lights,windowGeometry],[glow(0x9ac0d7,.78),trim]]);
  cityVegetation(parent,crowns);
  parent.userData.stageFacadeDetails=stageFacadeDetails(parent,panes);
  parent.userData.windowAtlas=windows.map;
  return volumes;
}
