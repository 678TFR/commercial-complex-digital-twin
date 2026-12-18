import * as T from 'three';
import { oval, rail, random, surface, v } from './building.js';
import { accessOpenings, createAccess } from './access.js';
import { createTraffic, lamps } from './traffic.js';
import { add, batch, box, glow, groundRect, materials as m, paint, ribbon, roadCurve } from './urban-geometry.js';
import { cityObject, markSceneObject, plazaObject } from './scene-objects.js';

const grass = paint(0x294234);
const soil = paint(0x343836);
const stone = paint(0x737f87);
const plazaStone = paint(0x586574);
const waterEdge = paint(0x445d6a, .5);
const fountainLight = glow(0xa0dfff, 1.87);
const poolLight = glow(0x75bfe7, 1.13);

export { accessOpenings };

function ellipse(parent, x, z, rx, rz, y, material, inner = 0) {
  return surface(parent, (t, r) => {
    const radius = T.MathUtils.lerp(inner, 1, r);
    return oval(x, z, rx * radius, rz * radius, 1, t).setY(y);
  }, 112, 1, material);
}

function waterFinish() {
  const width = 96, height = 96;
  const data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const u = i / width * Math.PI * 2, w = j / height * Math.PI * 2;
      const index = (j * width + i) * 4;
      data[index] = 128 + Math.cos(u * 4 + w * 5) * 19 + Math.sin(u * 7 - w * 3) * 8;
      data[index + 1] = 128 + Math.cos(u * 4 + w * 5) * 17 + Math.cos(u * 3 - w * 8) * 7;
      data[index + 2] = 247;
      data[index + 3] = 255;
    }
  }
  const normalMap = new T.DataTexture(data, width, height);
  normalMap.magFilter = normalMap.minFilter = T.LinearFilter;
  normalMap.needsUpdate = true;
  return new T.MeshPhysicalMaterial({
    color: 0x225b78, metalness: .49, clearcoat: .91, roughness: .17,
    clearcoatRoughness: .20, envMapIntensity: 1.55, normalMap, normalScale: new T.Vector2(.39, .39),
    clearcoatNormalMap: normalMap, clearcoatNormalScale: new T.Vector2(.26, .26),
  });
}

function fountain(plaza, centerZ) {
  const rx = 32.5, rz = 22.5;
  ellipse(plaza, 0, centerZ, rx + 1.8, rz + 1.8, .69, stone);
  const rim = (t, w) => oval(0, centerZ, rx + 1.8, rz + 1.8, 1, t).setY(.21 + .48 * w);
  surface(plaza, rim, 110, 1, waterEdge);
  const water = new T.CircleGeometry(1, 112);
  water.rotateX(-Math.PI / 2);
  const basin = add(plaza, water, waterFinish(), 0, .735, centerZ);
  basin.scale.set(rx, 1, rz);
  for (const scale of [.35, .63, .965]) {
    rail(plaza, t => oval(0, centerZ, rx * scale, rz * scale, 1, t).setY(.78),
      scale > .90 ? .105 : .065, poolLight, true, 75);
  }
  for (let i = 0; i < 22; i++) {
    const q = i / 22;
    const p = oval(0, centerZ, 12.8, 8.4, 1, q);
    const height = 3.7 + 4 * random(i + 21);
    rail(plaza, t => v(p.x * (1 - .13 * t), .81 + height * t,
      centerZ + (p.z - centerZ) * (1 - .13 * t)), .092, fountainLight, false, 8);
    const tip = r => oval(p.x, p.z, .82, .56, 1, r).setY(.78);
    rail(plaza, tip, .042, poolLight, true, 20);
  }
  const nozzles = [];
  for (let i = 0; i < 7; i++) {
    const p = oval(0, centerZ, 3.4, 2.35, 1, i / 7);
    nozzles.push([p.x, .83 + (9.3 + i * .55) / 2, p.z, .19, 9.3 + i * .55, .19]);
  }
  batch(plaza, fountainLight, nozzles, new T.CylinderGeometry(.32, .56, 1, 7));
  for (const x of [-14, 14]) {
    const light = new T.PointLight(0x79cffa, 75, 12, 2);
    light.position.set(x, 2.3, centerZ);
    plaza.add(light);
  }
}

function joints(plaza, centerZ) {
  const positions = [];
  const outer = [56, 31], inner = [34.3, 24.3];
  for (const direction of [0, 1]) {
    const cross = 1 - direction;
    for (let p = -outer[direction] + 4; p < outer[direction] - 1; p += 4.2) {
      const reach = outer[cross] * Math.sqrt(Math.max(0, 1 - (p / outer[direction]) ** 2));
      const opening = Math.abs(p) < inner[direction]
        ? inner[cross] * Math.sqrt(1 - (p / inner[direction]) ** 2) : 0;
      const spans = opening ? [[-reach, -opening], [opening, reach]] : [[-reach, reach]];
      for (const [a, b] of spans) {
        if (a >= b) continue;
        for (const q of [a, b]) positions.push(direction ? q : p, .286, centerZ + (direction ? p : q));
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  plaza.add(new T.LineSegments(geometry, new T.LineBasicMaterial({ color: 0x3a4a58, transparent: true, opacity: .73 })));
}

function benches(plaza, centerZ) {
  const slats = [], supports = [];
  const wood = paint(0x80664b, .78);
  for (let i = 0; i < 12; i++) {
    const t = (i + .5) / 12;
    const p = oval(0, centerZ, 49, 27.4, 1, t);
    if (Math.abs(p.x) < 22) continue;
    const yaw = Math.atan2(Math.sin(t * Math.PI * 2) * 49, -Math.cos(t * Math.PI * 2) * 27.4) + Math.PI / 2;
    const co = Math.cos(yaw), si = Math.sin(yaw);
    for (let j = 0; j < 4; j++) {
      const d = (j - 1.5) * .15;
      slats.push([p.x + d * si, .80, p.z + d * co, 2.8, .12, .12, yaw]);
    }
    slats.push([p.x + .27 * si, 1.14, p.z + .27 * co, 2.8, .22, .1, yaw]);
    for (const sign of [-1, 1]) supports.push([p.x + sign * co, .51, p.z - sign * si, .18, .50, .65, yaw]);
  }
  batch(plaza, wood, slats);
  batch(plaza, m.darkSteel, supports);
}

function pedestrians(plaza) {
  const clothing = [0xc3b5a2, 0x546f88, 0x69666a, 0x8c705c, 0x526259].map(c => new T.Color(c));
  const bodies = [], heads = [], legs = [];
  const locations = [[-24, 68], [-13, 67], [9, 69], [20, 69], [-38, 82], [42, 90],
    [-45, 107], [44, 106], [-24, 118], [21, 117], [-40, 133], [45, 135],
    [-96, 135], [-114, 133], [101, 136], [118, 134], [-79, 77], [74, 77]];
  locations.forEach(([x, z], i) => {
    const head = .19 + random(i * 16.1) * .07;
    const height = 1.47 + random(i * 8.7 + 51) * .36;
    const yaw = random(i * 14.12 + 28) * Math.PI * 2;
    bodies.push([x, .19 + height * .65, z, .47, height * .40, .31, yaw, clothing[i % clothing.length]]);
    heads.push([x, .19 + height - head * .4, z, head, head * 1.16, head]);
    for (const sign of [-1, 1]) legs.push([x + sign * Math.cos(yaw) * .12, .19 + height * .25,
      z - sign * Math.sin(yaw) * .12, .16, height * .50, .19, yaw]);
  });
  batch(plaza, paint(0xffffff), bodies, new T.CapsuleGeometry(.5, .35, 2, 6));
  batch(plaza, paint(0xc09b7c), heads, new T.SphereGeometry(1, 7, 5));
  batch(plaza, m.darkSteel, legs);
}

function createPlaza(site) {
  const plaza = new T.Group();
  plaza.name = '城市客厅、镜面喷泉与铺装';
  markSceneObject(plaza,plazaObject);
  site.add(plaza);
  const centerZ = 93.0;
  ellipse(plaza, 0, centerZ, 56, 31, .28, plazaStone);
  rail(plaza, t => oval(0, centerZ, 55.5, 30.6, 1, t).setY(.275), .12, stone, true, 100);
  joints(plaza, centerZ);
  const paths = [
    [[-183, 67], [-149, 69], [-110, 74], [-63, 72], [-31, 68]],
    [[183, 68], [156, 69], [113, 71], [69, 72], [35, 69]],
    [[-104, 142], [-93, 136], [-77, 129], [-67, 119], [-46, 116]],
    [[109, 142], [95, 138], [77, 133], [62, 124], [44, 115]],
    [[-102, 142], [-101, 139], [-102, 133.9]],
    [[107, 142], [109, 138], [109, 134]],
    [[0, 142], [0, 130], [0, 116]],
  ];
  for (let i = 0; i < paths.length; i++) {
    ribbon(plaza, roadCurve(paths[i]), i < 4 ? 5.6 : 4.7, .093, plazaStone, 0, 35);
  }
  for (let i = 0; i < 4; i++) {
    box(plaza, stone, 0, .095 + i * .06, 70 - i * 1.65, 41 - i * 1.8, .19 + i * .12, 1.71);
  }
  box(plaza, plazaStone, 0, .17, 61.7, 34.5, .34, 6.5);
  const fountainGroup=new T.Group();
  markSceneObject(fountainGroup,cityObject('site-fountain','中央镜面喷泉','景观水体',[0,.5,centerZ],{'位置':'综合体城市广场'}));
  plaza.add(fountainGroup);
  fountain(fountainGroup, centerZ);
  benches(plaza, centerZ);
  pedestrians(plaza);
  const bulbs = [], mounts = [];
  for (let i = 0; i < 28; i++) {
    const t = (i + .5) / 28;
    const p = oval(0, centerZ, 54.2, 29.8, 1, t);
    if (Math.abs(p.x) < 19) continue;
    mounts.push([p.x, .61, p.z, .21, .78, .21]);
    bulbs.push([p.x, 1.01, p.z, .25, .12, .25]);
  }
  batch(plaza, m.darkSteel, mounts);
  batch(plaza, m.warmLamp, bulbs);
  lamps(plaza, [[-40, 71, 4.9, 1], [40, 71, 4.9, -1], [-47, 114, 4.9, 1], [47, 114, 4.9, -1],
    [-94, 138, 4.2, -1], [98, 139, 4.2, 1]]);
}

function greenSpace(site) {
  const landscape = new T.Group();
  landscape.name = '行道树、灌木、广场绿地与花池';
  site.add(landscape);
  const trees = [], shrubs = [], flowers = [];
  const beds = [
    [-70, 88, 18, 9], [73, 85, 19, 9], [-92, 109, 14, 6], [95, 111, 14, 7],
    [-119, 73, 17, 4.4], [127, 71, 16, 4.6], [-72, 136, 14, 4.1], [69, 138, 15, 4.2],
    [-171, -1, 6.3, 44], [175, 7, 5.5, 42], [-96, -65, 53, 7], [86, -65, 58, 7],
  ];
  beds.forEach(([x, z, rx, rz], id) => {
    ellipse(landscape, x, z, rx + .58, rz + .58, .175, m.curb);
    ellipse(landscape, x, z, rx, rz, .23, grass);
    const count = Math.ceil(Math.max(rx, rz) / 3.3);
    for (let i = 0; i < count; i++) {
      const p = oval(x, z, rx * .72, rz * .52, 1, i / count);
      trees.push([p.x, .24, p.z, id * 39 + i]);
      const q = oval(x, z, rx * .88, rz * .80, 1, (i + .45) / count);
      shrubs.push([q.x, .26, q.z, id * 72 + i]);
    }
    if (id < 8) {
      ellipse(landscape, x, z, rx * .62, rz * .28, .25, soil);
      for (let i = 0; i < 25; i++) {
        const px = x + (random(i * 23 + id) - .5) * rx * 1.16;
        const pz = z + (random(i * 24 + id) - .5) * rz * .43;
        flowers.push([px, .37 + random(i + id) * .18, pz, .27, .16, .25, i,
          new T.Color(i % 3 === 0 ? 0xbc9c70 : i % 3 === 1 ? 0x926860 : 0x99969c)]);
      }
    }
  });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const z = -242 + i * 16.7;
      if (Math.abs(z + 94) < 17 || Math.abs(z - 154) < 18) continue;
      trees.push([side * 215.5, -.22, z, 553 + i * 7 + side]);
    }
    for (let i = 0; i < 14; i++) trees.push([side * (12 + i * 14), .02, 172.5, 822 + i + side]);
  }
  for (let i = 0; i < 114; i++) {
    const x = (random(i * 13.26) - .5) * 1600;
    const z = -259 + random(i + 213) * 8.5;
    trees.push([x, -.23, z, 1831 + i * 17]);
  }
  const trunks = [], broadleaf = [], conifers = [], bushes = [];
  const treeMaterial = paint(0xffffff);
  for (const [x, y, z, seed] of trees) {
    const scale = .72 + random(seed - 48) * .84;
    const tint = new T.Color().setHSL(.23 + random(seed + 2) * .105, .31 + .13 * random(seed + 5), .15 + .11 * random(seed + 7));
    trunks.push([x, y + 1.41 * scale, z, .29 * scale, 2.82 * scale, .29 * scale, 0]);
    if (random(seed + 27) < .26) {
      for (let level = 0; level < 3; level++) {
        const width = scale * (2.63 - level * .49);
        conifers.push([x, y + (2.22 + level * .77) * scale, z, width, 1.9 * scale, width, seed, tint]);
      }
    } else {
      for (let k = 0; k < 3; k++) {
        broadleaf.push([x + .58 * Math.sin(k * 2.4 + seed) * scale,
          y + (2.57 + .62 * k) * scale, z + .54 * Math.cos(k * 2.4 + seed) * scale,
          (1.51 - k * .20) * scale, (1.18 + random(seed + k) * .43) * scale,
          (1.31 - k * .16) * scale, seed, tint]);
      }
    }
  }
  for (const [x, y, z, seed] of shrubs) {
    const size = .48 + random(seed + 12) * .55;
    const tint = new T.Color().setHSL(.23 + random(seed) * .12, .37, .21);
    bushes.push([x, y + size * .41, z, size, size * .62, size * .73, seed, tint]);
  }
  batch(landscape, paint(0x55483b), trunks, new T.CylinderGeometry(.36, .60, 1, 6));
  for(const [rows,geometry] of [[broadleaf,new T.IcosahedronGeometry(1,1)],[conifers,new T.ConeGeometry(.5,1,7)]]){
    const crown=batch(landscape,treeMaterial,rows,geometry);if(crown)crown.userData.weatherCanopy=true;
  }
  batch(landscape, treeMaterial, bushes, new T.DodecahedronGeometry(1));
  batch(landscape, treeMaterial, flowers, new T.IcosahedronGeometry(1));
}

export function createSite(scene) {
  const site = new T.Group();
  site.name = '商业综合体周边街道与城市广场';
  scene.add(site);
  groundRect(site, [-182, -79, 182, 140], .005, m.paving, accessOpenings);
  createTraffic(site);
  createPlaza(site);
  greenSpace(site);
  createAccess(site);
  return site;
}
