import * as T from 'three';
import { rail, surface, v } from './building.js';
import { batch, box, glow, groundRect, materials as m, paint } from './urban-geometry.js';
import { garageRamp, metroLandingY, placard } from './access.js';

export const levels = {
  b1: { y: metroLandingY, bounds: [-123, -52, 123, 88], color: 0xe3b777 },
  b2: { y: -13.4, bounds: [-146, -55, 146, 87], color: 0x64c3dc },
  b3: { y: -21.0, bounds: [-146, -55, 146, 87], color: 0x9eafff },
};
export const cores = [-108, 108];
export const coreOpenings = cores.map(x => [x - 3.3, -48.5, x + 3.3, -32.2]);
export const parkingDescending = { x: 132, back: -40, front: 10, width: 9.3 };
export const parkingOpening = [
  parkingDescending.x - parkingDescending.width / 2,
  parkingDescending.back,
  parkingDescending.x + parkingDescending.width / 2,
  parkingDescending.front,
];
export const garageConnection = { x: garageRamp.x, back: 26, front: garageRamp.back, width: garageRamp.width };

export const undergroundMaterials = {
  slab: paint(0x26374a),
  wall: paint(0x4c5f72),
  steel: paint(0x8a9eae, .46),
  shopFloor: paint(0x67717c),
  parkFloor: paint(0x475462),
  lane: paint(0x303d4d),
  stair: paint(0x435463),
  evacuation: glow(0x7eddaf, .86),
  lamp: glow(0xd4e9ff, 1.24),
};

const u = undergroundMaterials;

export function levelGroup(parent, key) {
  const floor = new T.Group();
  floor.name = key.toUpperCase();
  floor.position.y = levels[key].y;
  parent.add(floor);
  return floor;
}

export function floorSlab(floor, key, material, holes = []) {
  const { bounds, color } = levels[key];
  const [left, back, right, front] = bounds;
  groundRect(floor, bounds, 0, material, holes);
  groundRect(floor, bounds, -.81, u.slab, holes);
  const strip = glow(color, .92);
  for (const z of [back, front]) {
    box(floor, u.slab, 0, -.405, z, right - left, .81, .28);
    box(floor, strip, 0, -.25, z + (z === front ? .15 : -.15), right - left, .15, .08);
  }
  const walls = [];
  for (const x of [left, right]) {
    box(floor, u.slab, x, -.405, (back + front) / 2, .28, .81, front - back);
    box(floor, strip, x + Math.sign(x) * .15, -.25, (back + front) / 2, .06, .15, front - back);
    walls.push([x, 1.97, (back + front) / 2, .47, 3.94, front - back]);
  }
  walls.push([0, 1.97, back, right - left, 3.94, .47]);
  batch(floor, u.wall, walls);
  for (const x of [left + 13, 0, right - 13]) {
    placard(floor, key.toUpperCase(), x, .51, front + .09, 6.3, 1.52, key === 'b1' ? '#765938' : '#284665');
  }
}

export function stairs(floor, { x, start, end, low = 0, high, width, escalator = false }) {
  const risers = Math.ceil((high - low) / .19);
  const length = Math.abs(end - start);
  const steps = [], nosing = [];
  const stairColor = escalator ? m.darkSteel : u.stair;
  for (let i = 0; i < risers; i++) {
    const position = (i + .5) / risers;
    const y = T.MathUtils.lerp(low, high, (i + 1) / risers);
    const z = T.MathUtils.lerp(start, end, position);
    const tread = length / risers;
    steps.push([x, y - .115, z, width, .23, tread + .012]);
    nosing.push([x, y + .017, z - Math.sign(end - start) * tread * .45, width * .97, .034, .052]);
  }
  batch(floor, stairColor, steps);
  batch(floor, m.amberMark, nosing);
  for (const edge of [-1, 1]) {
    const at = t => v(x + edge * (width * .5 + .15), T.MathUtils.lerp(low, high, t) + .92,
      T.MathUtils.lerp(start, end, t));
    rail(floor, at, .092, escalator ? m.darkSteel : u.steel, false, 16);
    surface(floor, (t, h) => at(t).add(v(0, -.94 * h, 0)), 16, 1, u.steel);
  }
}

export function rearCores(floor, height = 0) {
  for (const x of cores) {
    box(floor, u.wall, x - 3.3, 2.05, -40, .38, 4.1, 16);
    box(floor, u.wall, x + 3.3, 2.05, -40, .38, 4.1, 16);
    box(floor, u.evacuation, x, 2.72, -31.92, 5.8, .19, .18);
    placard(floor, '安全出口 ↑', x, 3.46, -31.95, 5.6, 1.23, '#215945');
    if (height > 0) {
      stairs(floor, { x, start: -32.5, end: -48.4, high: height, width: 5.6 });
    } else {
      // In B1 the exposed aperture receives the stair rising from the parking level.
      box(floor, u.stair, x, -.18, -49.6, 6.4, .36, 2.25);
    }
  }
}

export function vehicleRamp(floor, route, rise, name) {
  const { x, back, front, width } = route;
  const at = (t, s) => v(x + (s - .5) * width, rise * t, T.MathUtils.lerp(back, front, t));
  surface(floor, at, 32, 4, u.lane);
  surface(floor, (t, s) => at(t, .49 + s * .02).add(v(0, .047, 0)), 32, 1, m.amberMark);
  for (const edge of [0, 1]) {
    surface(floor, (t, s) => at(t, edge).add(v(0, .94 * s, 0)), 32, 1, u.wall);
    rail(floor, t => at(t, edge).add(v(0, .96, 0)), .095, u.steel, false, 32);
  }
  const fixtures = [];
  for (let i = 1; i < 9; i++) {
    for (const edge of [.06, .94]) {
      const p = at(i / 9, edge);
      fixtures.push([p.x, p.y + .61, p.z, .16, .14, .47]);
    }
  }
  batch(floor, u.lamp, fixtures);
  placard(floor, name, x, 2.95, back - 4.5, 12, 1.3, '#344b65');
}
