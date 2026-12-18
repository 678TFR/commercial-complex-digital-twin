import * as T from 'three';
export { T };
export const V = (x,y,z) => new T.Vector3(x,y,z);
const cache = new Map();
export const material = (color, glow = false) => {
  const key = color + ':' + glow;
  if (!cache.has(key)) cache.set(key, glow ? new T.MeshBasicMaterial({color})
    : new T.MeshStandardMaterial({color, roughness:.68, metalness:.2}));
  return cache.get(key);
};
export function disposeSceneObjects(root){
  const shared=new Set(cache.values()), geometries=new Set(), materials=new Set(), textures=new Set();
  root.traverse(object=>{
    if(object.isInstancedMesh)object.dispose();
    if(object.geometry)geometries.add(object.geometry);
    for(const mat of Array.isArray(object.material)?object.material:object.material?[object.material]:[])
      if(!shared.has(mat))materials.add(mat);
  });
  for(const mat of materials){
    if(mat.map)textures.add(mat.map);
    mat.dispose();
  }
  geometries.forEach(geometry=>geometry.dispose());
  textures.forEach(texture=>texture.dispose());
}
export const colors = { floor:0x26374a, wall:0x40576c, trim:0x6b8ca4, glass:0x67a8c0, teal:0x61dece,
  amber:0xffb96c, red:0xf36d73, white:0xd8e8f0, dark:0x172333, cyan:0x68bdf4, gold:0xd99960 };
export function group(parent,x=0,y=0,z=0) {
  const child=new T.Group(); child.position.set(x,y,z); parent.add(child); return child;
}
export function mesh(parent,geometry,color,x=0,y=0,z=0,glow=false) {
  const item=new T.Mesh(geometry,typeof color==='number'?material(color,glow):color); item.position.set(x,y,z); parent.add(item); return item;
}
export const box=(parent,x,y,z,w,h,d,color,glow=false)=>mesh(parent,new T.BoxGeometry(w,h,d),color,x,y,z,glow);
export const ball=(parent,x,y,z,r,color,glow=false)=>mesh(parent,new T.SphereGeometry(r,11,8),color,x,y,z,glow);
export const cylinder=(parent,x,y,z,r,h,color)=>mesh(parent,new T.CylinderGeometry(r,r,h,20),color,x,y,z);
export function link(parent,a,b,r,color){
  const start=V(...a),end=V(...b); const mid=start.clone().lerp(end,.5);
  const segment=cylinder(parent,mid.x,mid.y,mid.z,r,start.distanceTo(end),color);
  segment.quaternion.setFromUnitVectors(V(0,1,0),end.sub(start).normalize()); return segment;
}
export function tube(parent,points,r,color){
  const curve=new T.CurvePath();
  for(let i=1;i<points.length;i++) curve.add(new T.LineCurve3(V(...points[i-1]),V(...points[i])));
  for(const point of points.slice(1,-1)) ball(parent,...point,r,color);
  for(let i=1;i<points.length;i++) link(parent,points[i-1],points[i],r,color);
  return curve;
}
export function mark(parent,id){
  parent.userData.deviceId=id;
  return parent;
}
export function room(parent,w,d,h=4){
  box(parent,0,-.38,0,w,.75,d,colors.floor);
  const grid=new T.GridHelper(Math.max(w,d),Math.round(Math.max(w,d)/2),0x4e6278,0x3b4e62);
  grid.scale.set(w/Math.max(w,d),1,d/Math.max(w,d)); grid.position.y=.014; parent.add(grid);
  box(parent,0,h/2,-d/2,w,h,.33,colors.wall);
  box(parent,-w/2,h/2,0,.33,h,d,colors.wall);
  box(parent,0,-.11,d/2,w,.12,.23,colors.cyan,true);
  box(parent,w/2,-.11,0,.23,.12,d,colors.cyan,true);
}
export function label(parent,text,x,y,z,scale=4){
  const canvas=document.createElement('canvas'); canvas.width=420; canvas.height=120;
  const ctx=canvas.getContext('2d'); ctx.fillStyle='#123047'; ctx.fillRect(4,4,412,112);
  ctx.strokeStyle='#659eb5'; ctx.lineWidth=4; ctx.strokeRect(4,4,412,112);
  ctx.fillStyle='#e2f4ff'; ctx.font='600 45px Microsoft YaHei, sans-serif'; ctx.textAlign='center';
  ctx.textBaseline='middle'; ctx.fillText(text,210,61,385);
  const texture=new T.CanvasTexture(canvas); texture.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false})); sprite.position.set(x,y,z); sprite.scale.set(scale,scale*.286,1);
  parent.add(sprite); return sprite;
}
export function windowGlass(parent,x,y,z,w,h){
  const glass=new T.MeshPhysicalMaterial({color:0x7bc5db,opacity:.37,transparent:true,depthWrite:false,roughness:.29,metalness:.18});
  box(parent,x,y,z,w,h,.14,glass);
  for (const side of [-1,1]) {
    box(parent,x+side*w/2,y,z,.14,h,.21,colors.trim);
    box(parent,x,y+side*h/2,z,w,.14,.21,colors.trim);
  }
}
export function stairs(parent,x,y,z,width,run,rise,steps=12){
  for(let i=0;i<steps;i++) {
    const a=(i+1)/steps;
    box(parent,x,y+rise*a/2,z-run*a,width,rise*a,run/steps+.02,colors.trim);
    box(parent,x,y+rise*a+.012,z-run*a+run/steps*.39,width,.035,.045,colors.amber,true);
  }
  for(const sign of [-1,1]) link(parent,[x+sign*width/2,y+.95,z],[x+sign*width/2,y+rise+.95,z-run],.075,colors.white);
}
export function flow(parent,curve,color,count=19,size=.15){
  const instances=new T.InstancedMesh(new T.SphereGeometry(size,7,5),material(color,true),count);
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage); instances.frustumCulled=false; parent.add(instances);
  const matrix=new T.Matrix4();
  return (time,rate=1,visible=true)=>{
    instances.visible=visible;
    if(!visible)return;
    for(let i=0;i<count;i++){const p=curve.getPointAt((i/count+time*rate*.09)%1); matrix.makeTranslation(p.x,p.y,p.z); instances.setMatrixAt(i,matrix);}
    instances.instanceMatrix.needsUpdate=true;
  };
}
export function smoke(parent,origin,count=95,span=1){
  const art=document.createElement('canvas'); art.width=64; art.height=64; const c=art.getContext('2d');
  const haze=c.createRadialGradient(33,29,0,32,32,32);
  haze.addColorStop(0,'rgba(240,242,241,.78)'); haze.addColorStop(.36,'rgba(205,216,222,.53)'); haze.addColorStop(1,'rgba(140,150,158,0)');
  c.fillStyle=haze; c.fillRect(0,0,64,64);
  const points=new T.BufferGeometry(); const xyz=new Float32Array(count*3);
  points.setAttribute('position',new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));
  const map=new T.CanvasTexture(art);
  const cloud=new T.Points(points,new T.PointsMaterial({map,color:0xb4c2c9,size:3.2,transparent:true,depthWrite:false,opacity:.55}));
  cloud.frustumCulled=false; parent.add(cloud);
  return (time,weight,vent=0,drift=null)=>{
    cloud.visible=weight>.015; cloud.material.opacity=.59*weight; cloud.material.size=2.2+weight*2.6;
    if(!cloud.visible)return;
    const visible=Math.ceil(count*Math.pow(weight,.57));
    points.setDrawRange(0,visible);
    cloud.material.color.setRGB(.76-weight*.26,.80-weight*.24,.83-weight*.21);
    const reach=span*(.47+.53*weight);
    for(let i=0;i<visible;i++){
      const life=(time*(.12+vent*.045)+i*.071)%1;
      xyz[i*3]=origin[0]+(life*(4+vent*8)+Math.sin(i*7.53+time*.7)*life*3.5)*reach+life*(drift?.x??0)*.64;
      xyz[i*3+1]=origin[1]+Math.min(5.6,life*7.3)+Math.sin(i*8.1)*.8;
      xyz[i*3+2]=origin[2]+Math.sin(i*2.6+time*.5)*life*4*reach+life*(drift?.z??0)*.64;
    }
    points.attributes.position.needsUpdate=true;
  };
}
export function car(parent,x,z,color){
  const c=group(parent,x,0,z);
  box(c,0,.53,0,1.9,.58,4.2,color); box(c,0,1.03,-.13,1.58,.47,2.3,0x263c50);
  box(c,0,1.31,-.16,1.42,.13,1.85,color);
  for(const dx of [-.88,.88])for(const dz of [-1.28,1.28]){
    const wheel=cylinder(c,dx,.39,dz,.34,.26,colors.dark);wheel.rotation.z=Math.PI/2;
  }
  for(const dx of [-.61,.61]) box(c,dx,.60,2.108,.37,.16,.034,colors.white,true);
  return c;
}
export function exit(parent,x,z,device){
  const root=mark(group(parent,x,0,z),device);
  box(root,0,1.3,0,2.3,2.6,.37,colors.dark); box(root,0,2.84,.09,2.41,.38,.24,colors.teal,true);
  box(root,-.98,1.36,.1,.12,2.6,.25,colors.trim);box(root,.98,1.36,.1,.12,2.6,.25,colors.trim);
  return root.children[1];
}
