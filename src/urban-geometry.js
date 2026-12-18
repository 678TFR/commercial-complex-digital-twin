import * as T from 'three';
import { v } from './building.js';

const unit = new T.BoxGeometry();
export const paint = (color, roughness = .9) =>
  new T.MeshStandardMaterial({ color, roughness, side: T.DoubleSide });
export const glow = (color, strength = 1) =>
  new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(strength) });

export function mapSurface(material,key,metres,blend,vertical=false){
  material.userData.nightPbr={key,metres,blend,vertical};
  return material;
}

export const lightQuad=new T.PlaneGeometry().rotateX(-Math.PI/2);
const glowMap=(()=>{
  const size=32,bytes=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const r=Math.hypot((x+.5)/16-1,(y+.5)/16-1);
    bytes.set([255,255,255,Math.round(255*Math.max(0,1-r*r)**2.7)],(y*size+x)*4);
  }
  const texture=new T.DataTexture(bytes,size,size);
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
  return texture;
})();
export const groundLight=(color,opacity)=>new T.MeshBasicMaterial({
  color,map:glowMap,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,
});

// One baked projection per light run, with soft shoulders and almost no
// variation along the carriageway. It adds no per-fixture light sources.
const streetLightMap=(()=>{
  const size=64,bytes=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size;
    const cross=Math.sin(u*Math.PI)**1.7;
    const ends=T.MathUtils.smoothstep(v,0,.14)*T.MathUtils.smoothstep(1-v,0,.14);
    bytes.set([255,255,255,Math.round(255*cross*ends)],(y*size+x)*4);
  }
  const map=new T.DataTexture(bytes,size,size);
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
})();

export const streetLightWash=new T.MeshBasicMaterial({
  color:0xbdab98,map:streetLightMap,transparent:true,opacity:.105,
  depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1,
});

export const materials = {
  asphalt: mapSurface(paint(0x374652,.84),'asphalt',8,.58),
  concrete: mapSurface(paint(0x596674),'concrete',3,.56),
  paving: mapSurface(paint(0x586575),'pavers',2.7,.57),
  curb: paint(0x7c8790),
  grass: mapSurface(paint(0x344b39),'grass',5,.43),
  darkSteel: mapSurface(paint(0x303c4a,.55),'metal',2.1,.40,true),
  whiteMark: paint(0xb8bdaf),
  amberMark: paint(0xb19a61),
  warmLamp: glow(0xffd5a0, 1.55),
  coolLamp: glow(0xb6e2ff, 1.85),
};

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

export function box(parent, material, x, y, z, width, height, depth, yaw = 0) {
  const object = add(parent, unit, material, x, y, z);
  object.scale.set(width, height, depth);
  object.rotation.y = yaw;
  return object;
}

// Each row defines the center, size, yaw, and optional tint of one instance.
export function batch(parent, material, rows, geometry = unit) {
  if (!rows.length) return;
  const mesh = new T.InstancedMesh(geometry, material, rows.length);
  if(rows.some(row=>row.sceneObject))mesh.userData.sceneInstances=rows.map(row=>row.sceneObject??null);
  const transform = new T.Object3D();
  rows.forEach(([x, y, z, sx, sy, sz, yaw = 0, color], i) => {
    transform.position.set(x, y, z);
    transform.scale.set(sx, sy, sz);
    transform.rotation.y = yaw;
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    if (color) mesh.setColorAt(i, color);
  });
  parent.add(mesh);
  return mesh;
}

export function groundRect(parent, bounds, y, material, holes = []) {
  function trace(path, [left, back, right, front]) {
    path.moveTo(left, back);
    path.lineTo(right, back);
    path.lineTo(right, front);
    path.lineTo(left, front);
    path.closePath();
    return path;
  }
  const shape = trace(new T.Shape(), bounds);
  for (const hole of holes) shape.holes.push(trace(new T.Path(), hole));
  const geometry = new T.ShapeGeometry(shape);
  geometry.rotateX(Math.PI / 2);
  return add(parent, geometry, material, 0, y, 0);
}

export function roadCurve(points) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => v(x, 0, z)));
  curve.arcLengthDivisions = 560;
  return curve;
}

export function offsetPoint(curve, t, offset, y) {
  const p = curve.getPointAt(t);
  const d = curve.getTangentAt(t);
  return p.add(v(d.z * offset, y, -d.x * offset));
}

export function ribbon(parent, curve, width, y, material, offset = 0, samples = 160) {
  const positions = [], indices = [], uv=[];
  for (let i = 0; i <= samples; i++) {
    for (const side of [-1, 1]) {
      positions.push(...offsetPoint(curve, i / samples, offset + side * width / 2, y).toArray());
      uv.push((side+1)/2,i/samples);
    }
    if (i < samples) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return add(parent, geometry, material);
}

export function markings(parent, curve, offset, width, dash, gap, material, y = .12) {
  const length = curve.getLength();
  const segments = [];
  for (let distance = gap / 2; distance + dash / 2 < length; distance += dash + gap) {
    const t = distance / length;
    const p = offsetPoint(curve, t, offset, y);
    const tangent = curve.getTangentAt(t);
    segments.push([p.x, y, p.z, width, .025, dash, Math.atan2(tangent.x, tangent.z)]);
  }
  batch(parent, material, segments);
}
