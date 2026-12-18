import * as T from 'three';
import { accessOpenings, garageRamp, placard, stations } from './access.js';
import { createConcourse } from './concourse.js';
import { createParking } from './parking-level.js';
import { levelGroup, levels } from './underground-layout.js';
import { box, glow, groundRect } from './urban-geometry.js';

const floorOffsets = { b1: -13, b2: -43, b3: -73 };

function surfaceReference(root, complex) {
  const slab = new T.Group();
  slab.name = '透明地面与建筑轮廓';
  root.add(slab);
  const bounds = [-154, -58, 170, 132];
  const transparent = new T.MeshBasicMaterial({
    color: 0x78a8bb, side: T.DoubleSide, opacity: .14, transparent: true,
    depthWrite: false,
  });
  const overlay = groundRect(slab, bounds, .11, transparent, accessOpenings);
  overlay.renderOrder = 2;
  const trace = [], outline = new T.LineBasicMaterial({ color: 0x87abbc, transparent: true, opacity: .51 });
  const [left, back, right, front] = bounds;
  const corners = [[left, back], [right, back], [right, front], [left, front]];
  for (const [index, a] of corners.entries()) {
    const b = corners[(index + 1) % corners.length];
    trace.push(a[0], .21, a[1], b[0], .21, b[1]);
  }
  // Project the existing exterior storefront mesh onto the grade datum.
  for (const part of complex.children) {
    const facade = part.children.find(child => child.geometry?.attributes.color);
    const coordinates = facade?.geometry.attributes.position;
    if (!coordinates || part.name.includes('拱门')) continue;
    const start = new T.Vector3().fromBufferAttribute(coordinates, 0);
    for (let i = 0; i + 5 < coordinates.count; i += 6) {
      const a = new T.Vector3().fromBufferAttribute(coordinates, i);
      const b = new T.Vector3().fromBufferAttribute(coordinates, i + 1);
      if (i && Math.hypot(a.x - start.x, a.z - start.z) < .002) break;
      trace.push(a.x, .24, a.z, b.x, .24, b.z);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(trace, 3));
  slab.add(new T.LineSegments(geometry, outline));
  placard(slab, '地面 · 商业入口', 0, 1.40, front, 21, 2.08, '#40586a');
  for (const { x, z, letter } of stations) {
    placard(slab, 'M  地铁 ' + letter + '口', x, 2.65, z + 7, 12, 1.76, '#24586a');
  }
  placard(slab, 'P  车库入口', garageRamp.x, 2.55, garageRamp.front, 12, 1.7, '#41576f');
  return slab;
}

function sectionGuides(root) {
  const guides = new T.Group();
  guides.name = '楼层拉开参照线';
  root.add(guides);
  const material = new T.LineDashedMaterial({ color: 0x7399ab, dashSize: 2.1, gapSize: 2.1,
    transparent: true, opacity: .62 });
  for (const x of [-145, 145]) {
    const geometry = new T.BufferGeometry().setFromPoints([
      new T.Vector3(x, levels.b3.y + floorOffsets.b3 - .84, 87),
      new T.Vector3(x, .11, 87),
    ]);
    const leader = new T.Line(geometry, material);
    leader.computeLineDistances();
    guides.add(leader);
  }
  const marker = glow(0x85b0bf, .86);
  for (const [key, lift] of Object.entries(floorOffsets)) {
    for (const x of [-145, 145]) {
      box(guides, marker, x, levels[key].y + lift - .27, 87, 1.24, .31, 1.24);
    }
  }
  return guides;
}

export function createUnderground(scene, complex, site) {
  const root = new T.Group();
  root.name = '地下商业及停车空间';
  scene.add(root);
  const floors = {
    b1: levelGroup(root, 'b1'),
    b2: levelGroup(root, 'b2'),
    b3: levelGroup(root, 'b3'),
  };
  createConcourse(floors.b1);
  createParking(floors.b2, 'b2');
  createParking(floors.b3, 'b3');
  // Reuse the visible portions at grade without drawing entire underground levels.
  for (const [key, name] of [['b1', '中央扶梯'], ['b1', '地铁连接通道'], ['b2', '地面车库接入坡道']]) {
    const connection = floors[key].getObjectByName(name).clone();
    connection.position.y = levels[key].y;
    site.add(connection);
  }
  const reference = surfaceReference(root, complex);
  const guides = sectionGuides(root);
  const fill = new T.DirectionalLight(0xcbd9e9, .92);
  fill.position.set(25, 28, 130);
  root.add(fill);

  return {
    root,
    floors,
    setMode(mode) {
      const section = mode === 'section';
      root.visible = mode !== 'surface';
      reference.visible = section;
      guides.visible = section;
      fill.visible = root.visible;
      for (const [key, floor] of Object.entries(floors)) {
        floor.visible = section || mode === key;
        floor.position.y = levels[key].y + (section ? floorOffsets[key] : 0);
      }
    },
  };
}
