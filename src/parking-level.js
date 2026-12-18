import * as T from 'three';
import { random } from './building.js';
import { batch, box, glow, groundRect, materials as m, paint } from './urban-geometry.js';
import { vehicles } from './traffic.js';
import { placard, garageRamp } from './access.js';
import {
  coreOpenings, floorSlab, garageConnection, levels, parkingDescending, parkingOpening,
  rearCores, undergroundMaterials as u, vehicleRamp,
} from './underground-layout.js';

const parkingMark = paint(0xc4cbcb);
const black = paint(0x273441);
const pillar = paint(0x8594a1);
const aisles = [-27, 4, 35, 66];

function markings(floor, levelKey) {
  const stripes = [], center = [], stops = [], wheelBlocks = [], cars = [];
  const tile = levelKey === 'b2' ? paint(0x3f626e) : paint(0x505876);
  for (const [index, z] of aisles.entries()) {
    groundRect(floor, [-137, z - 4.1, 122, z + 4.1], .018, u.lane);
    for (const flank of [-1, 1]) {
      stripes.push([-7.5, .058, z + flank * 4.22, 258.7, .032, .125]);
      const offset = flank * 9.47;
      const rowZ = z + offset;
      for (let n = 0; n < 31; n++) {
        const x = -103.5 + n * 6.9;
        const zone = Math.floor(n / 5);
        if (n % 5 === 0) continue;
        if (Math.abs(x) > 101 && rowZ < -32) continue;
        if (n % 5 === 1) {
          const xMid = x + 1.5 * 6.9;
          for (const edge of [-1, 1]) {
            stops.push([xMid, .071, rowZ + edge * 3.83, 25.8, .04, .18]);
          }
          stripes.push([x - 2.98, .067, rowZ, .13, .027, 8.0]);
        }
        stripes.push([x + 2.98, .068, rowZ, .14, .029, 8.0]);
        if (n % 4 === 0 || n % 5 === 2) {
          groundRect(floor, [x - 2.86, rowZ - 3.87, x + 2.86, rowZ + 3.87], .027, tile);
        }
        wheelBlocks.push([x, .12, rowZ + flank * 3.1, 2.15, .21, .24]);
        const seed = n * 6.13 + index * 91 + flank * 19 + (levelKey === 'b2' ? 17 : 121);
        if (random(seed) < .47) {
          cars.push([x, .049, rowZ, flank > 0 ? Math.PI : 0, seed + zone]);
        }
      }
    }
    for (let x = -120; x <= 110; x += 9.1) center.push([x, .072, z, 3.85, .028, .14]);
  }
  for (const x of [-128.5, 117.4]) {
    groundRect(floor, [x - 4, -31, x + 4, 67.8], .033, u.lane);
    for (let z = -25; z < 67; z += 7.2) center.push([x, .088, z, .14, .03, 3.3]);
  }
  batch(floor, parkingMark, stripes);
  batch(floor, parkingMark, stops);
  batch(floor, m.amberMark, center);
  batch(floor, black, wheelBlocks);
  vehicles(floor, cars, true);
}

function structure(floor, key) {
  const columns = [], pads = [], caps = [], lights = [];
  const indicator = paint(key === 'b2' ? 0x4b8b9b : 0x656c9e);
  for (const z of [-36, -4.6, 27, 58, 79]) {
    for (let i = 0; i <= 6; i++) {
      const x = -103.5 + i * 34.5;
      if (Math.abs(x) > 101 && z < -32) continue;
      columns.push([x, 2.07, z, .91, 4.15, .91]);
      pads.push([x, .46, z, 1.28, .92, 1.28]);
      caps.push([x, 4.16, z, 1.47, .35, 1.49]);
    }
  }
  for (const z of aisles) {
    for (let x = -110; x < 113; x += 16.3) {
      lights.push([x, 4.08, z, 8.4, .12, .28]);
    }
  }
  batch(floor, pillar, columns);
  batch(floor, indicator, pads);
  batch(floor, u.wall, caps);
  batch(floor, u.lamp, lights);
  const tags = key === 'b2' ? ['B2 · A区', 'B2 · B区', 'B2 · C区'] : ['B3 · D区', 'B3 · E区', 'B3 · F区'];
  tags.forEach((label, i) => placard(floor, label, -69 + 69 * i, 3.20, 64, 10.45, 1.46,
    key === 'b2' ? '#245a69' : '#424a7d'));
  for (const x of [-116, 116]) {
    for (const offset of [-3.4, 3.4]) box(floor, pillar, x + offset, 1.55, 76.8, .18, 3.12, .18);
    placard(floor, '疏散楼梯 ↑', x, 3.11, 77.17, 7.1, 1.24, '#226047');
  }
}

function approaches(floor, key) {
  if (key === 'b2') {
    const entry = new T.Group();
    entry.name = '地面车库接入坡道';
    floor.add(entry);
    vehicleRamp(entry, garageConnection, garageRamp.landingY - levels.b2.y, '↑ 地面车库口');
    groundRect(floor, [-136.3, 2, -127.7, garageConnection.back], .062, u.lane);
    const { x, back, front, width } = parkingDescending;
    groundRect(floor, [x - width / 2, front, x + width / 2, 36], .062, u.lane);
    groundRect(floor, [120.9, 30.9, x + width / 2, 39.1], .072, u.lane);
    for (const side of [-1, 1]) {
      box(floor, u.wall, x + side * (width / 2 + .13), .34, (back + front) / 2, .26, .67, front - back);
      box(floor, glow(0x7bb6c6, .92), x + side * (width / 2 + .13), .71, (back + front) / 2,
        .15, .09, front - back);
    }
    placard(floor, 'B3 下行 ↓', x, 2.9, front + 4.4, 8.7, 1.39, '#344b65');
  } else {
    vehicleRamp(floor, parkingDescending, levels.b2.y - levels.b3.y, '↑ B2 停车层');
    groundRect(floor, [121.9, -44.7, 136.65, -36.1], .045, u.lane);
    groundRect(floor, [118, -44.65, 126.2, -22.8], .071, u.lane);
  }
}

export function createParking(floor, key) {
  const b2 = key === 'b2';
  floorSlab(floor, key, u.parkFloor, b2 ? [...coreOpenings, parkingOpening] : []);
  markings(floor, key);
  structure(floor, key);
  approaches(floor, key);
  rearCores(floor, b2 ? levels.b1.y - levels.b2.y : levels.b2.y - levels.b3.y);
}
