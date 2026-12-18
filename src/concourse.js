import * as T from 'three';
import { random } from './building.js';
import { batch, box, glow, groundRect, materials as m, paint } from './urban-geometry.js';
import { metroLandingZ, placard, stations } from './access.js';
import { coreOpenings, floorSlab, rearCores, stairs, undergroundMaterials as u } from './underground-layout.js';

const tile = paint(0x829098);
const tiledWalk = paint(0xa2aaad);
const warmFloor = paint(0x9b8872);
const shopWall = paint(0x535b63);
const warmGlass = new T.MeshPhysicalMaterial({
  color: 0x96b8c5, roughness: .27, metalness: .16, opacity: .32, transparent: true,
  depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
});
const shopGold = glow(0xf1c38e, 1.08);
const metroTeal = paint(0x376b79);
const metroLine = glow(0x7dc7d7, .88);
const track = paint(0x222d38);
const railHead = paint(0x84969d, .33);
const sleeper = paint(0x434c55);

function floorInlays(floor) {
  groundRect(floor, [-122.9, 33, 122.9, 57], .046, tiledWalk);
  groundRect(floor, [-26, -30, 26, 86], .064, tile);
  groundRect(floor, [-25.8, 25, 25.8, 70], .082, warmFloor);
  const joints = [];
  for (let i = -27; i <= 27; i++) {
    const x = i * 4.35;
    joints.push([x, .093, 45, .07, .018, 23.8]);
  }
  for (const z of [33.5, 39, 45, 50.5, 56.4]) {
    joints.push([0, .094, z, 244, .018, .059]);
  }
  for (const x of [-23, -17, 17, 23]) {
    joints.push([x, .103, 18, .09, .018, 111]);
  }
  batch(floor, u.wall, joints);
  batch(floor, shopGold, [[-29, .11, 33.7, 1.5, .027, .20], [29, .11, 33.7, 1.5, .027, .20]]);
}

function stores(floor) {
  const trim = [], bulk = [], display = [], glass = [], lit = [];
  const units = [
    { z: 30, face: 1, centers: [-86, -70, -54, -38, 38, 54, 70, 86], width: 15.1 },
    { z: 61, face: -1, centers: [-86, -70, -54, -38, 38, 54, 70, 86], width: 15.1 },
    { z: -12, face: 1, centers: [-82, -62, -42, 42, 62, 82], width: 18.6 },
  ];
  for (const { z, face, centers, width } of units) {
    for (const [i, x] of centers.entries()) {
      const back = z - face * 12.3;
      const tint = new T.Color(i % 3 === 0 ? 0x866552 : i % 3 === 1 ? 0x596f78 : 0x837557);
      bulk.push([x, .091, (z + back) / 2, width, .14, 12.4, 0, tint]);
      bulk.push([x, 1.93, back, width, 3.85, .34, 0, tint]);
      for (const side of [-1, 1]) {
        bulk.push([x + side * (width / 2), 1.80, (z + back) / 2, .33, 3.6, 12.25, 0, tint]);
        glass.push([x + side * (width * .266), 1.56, z, width * .40, 2.75, .13]);
        trim.push([x + side * width * .24, 1.69, z + face * .09, .11, 3.35, .17]);
        display.push([x + side * (width * .27), .62, z - face * 2.4, 3.1, 1.08, .71]);
      }
      trim.push([x, 3.31, z, width, .21, .35]);
      trim.push([x, 3.69, z - face * .4, width, .52, 1.50]);
      lit.push([x, 3.38, z + face * .21, width * (.59 + random(i + z) * .23), .13, .10]);
      lit.push([x, 3.44, z - face * 2.0, width * .62, .08, .39]);
    }
  }
  batch(floor, paint(0xffffff), bulk);
  batch(floor, shopWall, trim);
  batch(floor, u.steel, display);
  batch(floor, warmGlass, glass);
  batch(floor, shopGold, lit);
}

function entranceHall(floor) {
  const columns = [], lights = [], plinths = [];
  for (const x of [-23, 23]) {
    for (const z of [20, 37, 56, 73]) {
      columns.push([x, 2.18, z, 1.18, 4.35, 1.18]);
      plinths.push([x, .29, z, 1.65, .57, 1.65]);
      lights.push([x, 4.49, z, 2.34, .12, 1.24]);
    }
  }
  batch(floor, u.steel, columns, new T.CylinderGeometry(.5, .5, 1, 14));
  batch(floor, metroTeal, plinths);
  batch(floor, u.lamp, lights);
  const escalators = new T.Group();
  escalators.name = '中央扶梯';
  floor.add(escalators);
  for (const x of [-2.25, 2.25]) {
    stairs(escalators, { x, start: 39.18, end: 58.36, low: .10, high: 6.45, width: 3.2, escalator: true });
  }
  groundRect(floor, [-8, 35.7, 8, 39.6], .106, u.steel);
  placard(floor, '中央大厅  ·  地面商业 ↑', 0, 3.50, 28.5, 21.7, 1.75, '#705636');
  placard(floor, '地铁站台 ↓', 0, 3.52, 72.5, 13.5, 1.52, '#205367');
  for (const x of [-40, 40]) {
    const point = new T.PointLight(0xffd1a0, 98, 18, 2);
    point.position.set(x, 3.1, 44);
    floor.add(point);
  }
}

function metroCorridors(floor) {
  const links = new T.Group();
  links.name = '地铁连接通道';
  floor.add(links);
  const strips = [], barriers = [], fittings = [];
  const opening = [90.1, 100.75];
  for (const { x, letter } of stations) {
    const center = (metroLandingZ + 74) / 2;
    const length = metroLandingZ - 74 + .1;
    box(links, u.slab, x, -.37, center, 9.2, .74, length);
    groundRect(links, [x - 4.56, 73.95, x + 4.56, metroLandingZ], .017, tile);
    const inward = -Math.sign(x);
    const platformEdge = Math.sign(x) * 95.6;
    const corridorEdge = x + inward * 4.56;
    const [a, b] = [platformEdge, corridorEdge].sort((left, right) => left - right);
    box(links, u.slab, (a + b) / 2, -.37, (opening[0] + opening[1]) / 2,
      b - a + .12, .74, opening[1] - opening[0]);
    groundRect(links, [a - .055, opening[0], b + .055, opening[1]], .037, tile);
    for (const z of opening) barriers.push([(a + b) / 2, .59, z, b - a, 1.18, .26]);
    for (const d of [-1, 1]) {
      const spans = d === inward ? [[74, opening[0]], [opening[1], metroLandingZ]] : [[74, metroLandingZ]];
      for (const [start, end] of spans) {
        barriers.push([x + d * 4.58, .59, (start + end) / 2, .29, 1.18, end - start]);
        strips.push([x + d * 3.36, .053, (start + end) / 2, .21, .038, end - start]);
      }
    }
    for (const z of [79, 90, 100, 110]) fittings.push([x, 3.15, z, 5.7, .12, .23]);
    placard(links, 'M  地铁 ' + letter + '口', x, 3.31, 84, 10.8, 1.58, '#22576b');
  }
  batch(links, metroTeal, barriers);
  batch(links, metroLine, strips);
  batch(links, u.lamp, fittings);
}

function train(floor) {
  const silver = paint(0xb6c1c9, .34);
  const glass = paint(0x354d61, .2);
  const belt = paint(0x367891, .48);
  const interior = glow(0xa9cdd8, .83);
  const carriages = [], roofs = [], stripes = [], tinted = [], bright = [], bogies = [];
  const z = 107.1;
  for (const [index, x] of [-31, 0, 31].entries()) {
    carriages.push([x, .11, z, 29.7, 3.35, 3.95]);
    roofs.push([x, 1.88, z, 28.1, .42, 3.73]);
    for (const side of [-1, 1]) {
      stripes.push([x, -.33, z + side * 1.989, 29.4, .40, .075]);
      for (let pane = 0; pane < 9; pane++) {
        const px = x + (pane - 4) * 2.96;
        tinted.push([px, .89, z + side * 2.015, 2.41, .92, .11]);
        if (pane % 3 !== 1) bright.push([px, 1.02, z + side * 2.081, 2.14, .34, .035]);
      }
    }
    for (const side of [-1, 1]) bogies.push([x + side * 8.9, -1.65, z, 2.1, .56, 2.52]);
    if (index < 2) box(floor, track, x + 15.5, .02, z, 2.1, 2.71, 3.05);
  }
  batch(floor, silver, carriages);
  batch(floor, silver, roofs);
  batch(floor, belt, stripes);
  batch(floor, glass, tinted);
  batch(floor, interior, bright);
  batch(floor, track, bogies);
  for (const sign of [-1, 1]) {
    box(floor, glass, sign * 45.91, .93, z, .15, 1.16, 3.6);
    for (const width of [-1, 1]) box(floor, m.coolLamp, sign * 46.02, .12, z + width * 1.33, .13, .16, .37);
  }
}

function station(concourse) {
  const floor = new T.Group();
  floor.name = '地铁站台及列车';
  concourse.add(floor);
  box(floor, u.slab, 0, -.44, 94.65, 191.5, .88, 13.4);
  groundRect(floor, [-95.7, 87.9, 95.7, 101.4], .022, tile);
  groundRect(floor, [-95.7, 100.15, 95.7, 100.66], .067, m.amberMark);
  box(floor, track, 0, -2.15, 106.95, 191.5, .76, 11.0);
  box(floor, u.slab, 0, -1.43, 112.5, 191.5, 2.18, .72);
  const ties = [], fixtures = [];
  for (let x = -93; x <= 93; x += 2) ties.push([x, -1.71, 107.1, .38, .19, 3.18]);
  batch(floor, sleeper, ties);
  for (const z of [105.88, 108.32]) box(floor, railHead, 0, -1.47, z, 189, .23, .13);
  for (let x = -82; x <= 82; x += 16.4) {
    box(floor, metroTeal, x, 1.83, 91.4, .52, 3.66, .60);
    fixtures.push([x, 3.71, 94.5, 8.5, .124, .43]);
  }
  batch(floor, u.lamp, fixtures);
  for (const x of [-68, 0, 68]) placard(floor, '地铁站台  ·  商业连廊', x, 3.14, 95.3, 18.2, 1.43, '#20576b');
  train(floor);
}

export function createConcourse(floor) {
  floorSlab(floor, 'b1', u.shopFloor, coreOpenings);
  floorInlays(floor);
  stores(floor);
  rearCores(floor);
  entranceHall(floor);
  metroCorridors(floor);
  station(floor);
}
