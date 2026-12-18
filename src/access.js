import * as T from 'three';
import { rail, surface, v } from './building.js';
import { add, batch, box, glow, materials as m, paint } from './urban-geometry.js';
import { cityObject, markSceneObject } from './scene-objects.js';

export const stations = [
  { x: -104, z: 122, letter: 'A' },
  { x: 109, z: 122, letter: 'B' },
];
export const garageRamp = { x: -132, back: 74, front: 104, width: 8.6, landingY: -5.31 };
export const metroLandingY = -6.16;
const stairWidth = 7.0;
const stairLength = 17.0;
export const metroLandingZ = stations[0].z - stairLength / 2;
export const commercialOpening = [-4.25, 39, 4.25, 58.45];
const underground = paint(0x364659);
const railSteel = paint(0x8499a6, .46);
const metroGlass = new T.MeshPhysicalMaterial({
  color: 0x83bddb, metalness: .12, clearcoat: .8, roughness: .21,
  transparent: true, opacity: .34, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
});

export const accessOpenings = [
  ...stations.map(({ x, z }) => [x - stairWidth / 2, z - stairLength / 2, x + stairWidth / 2, z + stairLength / 2]),
  [garageRamp.x - garageRamp.width / 2, garageRamp.back, garageRamp.x + garageRamp.width / 2, garageRamp.front],
  commercialOpening,
];

export function placard(parent, text, x, y, z, width, height, color = '#184b71') {
  // The structural sign and its fascia are real meshes with a locally drawn label.
  box(parent, m.darkSteel, x, y, z, width + .22, height + .18, .24);
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = color;
  context.fillRect(0, 0, 512, 128);
  context.fillStyle = '#e2f3fb';
  context.font = '600 49px "Microsoft YaHei", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 256, 66, 456);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  add(parent, new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }), x, y, z + .128);
}

function metroEntry(site, { x, z, letter }) {
  const entry = new T.Group();
  entry.name = '地铁 ' + letter + ' 出入口';
  markSceneObject(entry,cityObject('metro-entry-'+letter,entry.name,'轨道交通出入口',[x,0,z],
    {'所属区域':letter==='A'?'购物中心西侧':'会展中心东侧','连接空间':'城市广场、B1 地下商业街及地铁连廊'}));
  site.add(entry);
  const front = z + stairLength / 2;
  const back = z - stairLength / 2;
  const roofWidth = 10.4, roofLength = 21.8;
  const depth = 6;
  const shells = [];
  box(entry, underground, x - stairWidth / 2 - .21, -depth / 2, z, .44, depth + .72, stairLength);
  box(entry, underground, x + stairWidth / 2 + .21, -depth / 2, z, .44, depth + .72, stairLength);
  // Steps descend from the plaza toward an underground arrival corridor.
  const steps = [], centerSteps = [];
  for (let i = 0; i < 32; i++) {
    const level = i / 31;
    const y = -.16 - depth * level;
    const stepZ = front - .28 - i * .52;
    for (const side of [-1, 1]) {
      steps.push([x + side * 1.75, y - .11, stepZ, 2.81, .26, .53]);
      centerSteps.push([x + side * 1.75, y + .023, stepZ + .21, 2.55, .034, .045]);
    }
  }
  batch(entry, m.darkSteel, steps);
  batch(entry, m.amberMark, centerSteps);
  for (const position of [-3.19, 0, 3.19]) {
    for (const side of position === 0 ? [-.24, .24] : [0]) {
      const hand = t => v(x + position + side, .88 - depth * t, front - .09 - t * 17.2);
      rail(entry, hand, .09, railSteel, false, 12);
      surface(entry, (t, w) => hand(t).add(v(0, -.69 * w, 0)), 16, 1, metroGlass);
    }
  }
  const roof = (u, w) => v(x + roofWidth * (u - .5),
    4.25 + 1.35 * Math.sin(Math.PI * u) + .25 * w, z + roofLength * (w - .5));
  surface(entry, roof, 24, 18, metroGlass);
  for (let i = 0; i <= 7; i++) rail(entry, t => roof(t, i / 7), .115, railSteel, false, 24);
  for (const u of [0, .25, .5, .75, 1]) rail(entry, t => roof(u, t), .095, railSteel, false, 18);
  for (const side of [0, 1]) {
    surface(entry, (u, w) => {
      const p = roof(side, u);
      p.y = T.MathUtils.lerp(.45, p.y, w);
      return p;
    }, 14, 1, metroGlass);
    rail(entry, t => roof(side, t).add(v(0, .12, 0)), .10, m.coolLamp, false, 22);
    for (const t of [0, .24, .50, .76, 1]) {
      const p = roof(side, t);
      shells.push([p.x, p.y / 2, p.z, .26, p.y, .26]);
    }
  }
  batch(entry, railSteel, shells);
  placard(entry, 'M  地铁 · ' + letter + '口', x, 3.36, z + roofLength / 2, 8.1, 1.45);
  box(entry, m.warmLamp, x, 3.3, back + 1, 5.75, .08, .32);
  box(entry, m.warmLamp, x, -2.2, back - .70, 4.4, .08, .24);
}

function garageEntry(site) {
  const entry = new T.Group();
  entry.name = '地下停车库双向车道入口';
  site.add(entry);
  const { x, back, front, width, landingY } = garageRamp;
  function at(t, w) {
    return v(x + width * (w - .5), T.MathUtils.lerp(-.06, landingY, t), T.MathUtils.lerp(front, back, t));
  }
  surface(entry, at, 22, 3, m.asphalt);
  for (const w of [0, 1]) {
    surface(entry, (t, u) => {
      const p = at(t, w);
      p.y = T.MathUtils.lerp(p.y, .75, u);
      return p;
    }, 26, 2, underground);
    rail(entry, t => at(t, w).setY(.78), .16, railSteel, false, 18);
  }
  surface(entry, (t, w) => at(t, .5 + w * .018 - .009).add(v(0, .045, 0)), 20, 1, m.amberMark);
  box(entry, m.darkSteel, x, -2.13, back + 1.45, width, .48, 2.4);
  box(entry, m.warmLamp, x - 2.2, -2.39, back + 1.97, 2.9, .08, .26);
  box(entry, m.warmLamp, x + 2.2, -2.39, back + 1.97, 2.9, .08, .26);
  for (const side of [-1, 1]) box(entry, m.darkSteel, x + side * 4.42, 1.36, front - 1.1, .25, 2.77, .30);
  placard(entry, 'P  地下车库', x, 2.65, front - 1.08, 8.8, 1.37, '#304b65');
}

export function createAccess(site) {
  for (const station of stations) metroEntry(site, station);
  garageEntry(site);
  const [left, back, right, front] = commercialOpening;
  for (const x of [left, right]) {
    box(site, railSteel, x, 1.02, (back + front) / 2, .13, .12, front - back);
    for (let z = back; z < front - .45; z += 3) box(site, railSteel, x, .52, z, .11, 1.04, .11);
  }
  box(site, railSteel, (left + right) / 2, 1.02, back, right - left, .12, .13);
  const stop = new T.Group();
  stop.name = '商业落客区';
  site.add(stop);
  for (const x of [-23, 23]) box(stop, m.darkSteel, x, 1.35, 121.38, .23, 2.60, .25);
  placard(stop, '商业落客区', 23, 2.37, 121.38, 6.2, 1.04, '#394b56');
  box(stop, glow(0xffdcad, .88), -23, 2.69, 121.38, .6, .15, .34);
}
