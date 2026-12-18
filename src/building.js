import * as T from 'three';

const tau = Math.PI * 2;
const mix = T.MathUtils.lerp;
const v = (x, y, z) => new T.Vector3(x, y, z);
const glassMaterial = (color, opacity, roughness = .23) => new T.MeshPhysicalMaterial({
  color, vertexColors: true, roughness, metalness: .16, clearcoat: .36,
  clearcoatRoughness: .24, envMapIntensity: .93, opacity, transparent: true,
  depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
});
const lamp = (color, power) => new T.MeshBasicMaterial({
  color: new T.Color(color).multiplyScalar(power),
});
const surfaces = {
  dark: new T.MeshStandardMaterial({ color: 0x182532, roughness: .82, side: T.DoubleSide }),
  roof: new T.MeshStandardMaterial({ color: 0x657580, metalness: .58, roughness: .62, side: T.DoubleSide,
    userData:{nightPbr:{key:'metal',metres:9,blend:.18,vertical:false}} }),
  deck: new T.MeshStandardMaterial({ color: 0x505962, roughness: .82, side: T.DoubleSide }),
  metal: new T.MeshStandardMaterial({ color: 0x697984, metalness: .64, roughness: .44, side: T.DoubleSide }),
  mullion: new T.MeshStandardMaterial({ color: 0x455663, metalness: .61, roughness: .48 }),
  towerGlass: glassMaterial(0x526b82, .79, .27),
  publicGlass: glassMaterial(0x91a6ae, .40, .31),
  roofGlass: glassMaterial(0x718898, .58, .33),
};
const seam = new T.LineBasicMaterial({ color: 0x536c85, transparent: true, opacity: .64 });
const accent = lamp(0xdfecf7, 1.76);
const ice = lamp(0xa1c4dd, 1.46);
const warm = lamp(0xffe1bf, 1.35);
const officeLight = lamp(0xffffff, 1.22);
const box = new T.BoxGeometry();
const axisY = v(0, 1, 0);
const glass = [0x627886, 0x6b8190, 0x778d9b, 0x8096a3, 0x8da3ae].map(color => new T.Color(color));
const gold = [0xd8b297, 0xe0c0a6, 0xe9d6bd, 0xc8ab93].map(color => new T.Color(color));
const daylight = [0xb7cfdd, 0xc0d2df, 0xa1b9cb, 0xd3d3cf].map(color => new T.Color(color));

function random(n) {
  const f = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return f - Math.floor(f);
}

function glazing(row, col, seed) {
  return glass[Math.floor(random(36 * row + 1.71 * col + seed) * glass.length)];
}

function group(parent, name) {
  const result = new T.Group();
  result.name = name;
  parent.add(result);
  return result;
}

function mesh(parent, geometry, material) {
  const result = new T.Mesh(geometry, material);
  parent.add(result);
  return result;
}

function surface(parent, point, cols, rows, material, panelColor) {
  const positions = [], normals = [], colors = [], indices = [];
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: cols + 1 }, (_, col) => point(col / cols, row / rows)));
  if (panelColor) {
    const closed=grid[0][0].distanceToSquared(grid[0][cols])<1e-8;
    const normalGrid=grid.map((line,row)=>line.map((p,col)=>{
      const prev=col===0?(closed?cols-1:0):col-1;
      const next=col===cols?(closed?1:cols):col+1;
      return line[next].clone().sub(line[prev]).cross(
        grid[Math.min(rows,row+1)][col].clone().sub(grid[Math.max(0,row-1)][col])).normalize();
    }));
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const color = panelColor(row, col);
        const a = grid[row][col], b = grid[row][col + 1];
        const c = grid[row + 1][col], d = grid[row + 1][col + 1];
        const n1=normalGrid[row][col],n2=normalGrid[row][col+1];
        const n3=normalGrid[row+1][col],n4=normalGrid[row+1][col+1];
        for (const [p,n] of [[a,n1],[b,n2],[c,n3],[b,n2],[d,n4],[c,n3]]) {
          positions.push(p.x, p.y, p.z);
          normals.push(n.x,n.y,n.z);
          colors.push(color.r, color.g, color.b);
        }
      }
    }
  } else {
    for (const row of grid) {
      for (const p of row) positions.push(p.x, p.y, p.z);
    }
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const a = row * (cols + 1) + col, c = a + cols + 1;
        indices.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  if (panelColor){
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  }else{
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }
  return mesh(parent, geometry, material);
}

function grid(parent, point, cols, rows, material = seam, density = 4) {
  const positions = [];
  function trace(count, at) {
    let previous = at(0);
    for (let i = 1; i <= count; i++) {
      const next = at(i / count);
      positions.push(...previous.toArray(), ...next.toArray());
      previous = next;
    }
  }
  for (let row = 0; row <= rows; row++) trace(cols * density, t => point(t, row / rows));
  for (let col = 0; col <= cols; col++) trace(rows * density, t => point(col / cols, t));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  parent.add(new T.LineSegments(geometry, material));
}

function rail(parent, at, radius = .17, material = accent, closed = false, count = 96) {
  const points = Array.from({ length: count + Number(!closed) }, (_, i) => at(i / count));
  const path = new T.CatmullRomCurve3(points, closed);
  return mesh(parent, new T.TubeGeometry(path, count * 2, radius, 5, closed), material);
}

function bars(parent, segments, material) {
  const instances = new T.InstancedMesh(box, material, segments.length);
  const transform = new T.Object3D();
  const direction = v(0, 0, 0);
  segments.forEach(([a, b, width, depth], i) => {
    direction.subVectors(b, a);
    const length = direction.length();
    transform.position.copy(a).lerp(b, .5);
    transform.quaternion.setFromUnitVectors(axisY, direction.normalize());
    transform.scale.set(width, length, depth);
    transform.updateMatrix();
    instances.setMatrixAt(i, transform.matrix);
  });
  parent.add(instances);
  return instances;
}

function litWindows(parent, windows) {
  const instances = new T.InstancedMesh(box, officeLight, windows.length);
  const shape = new T.Object3D();
  windows.forEach(([a, b, height, color], i) => {
    shape.position.copy(a).lerp(b, .5);
    shape.rotation.y = Math.atan2(a.z - b.z, b.x - a.x);
    shape.scale.set(a.distanceTo(b), height, .11);
    shape.updateMatrix();
    instances.setMatrixAt(i, shape.matrix);
    instances.setColorAt(i, color);
  });
  parent.add(instances);
}

function glassWall(parent, at, cols, stories, seed, {
  material = surfaces.publicGlass, center, lightRatio = 0, mullion = .18, transom = .24,
} = {}) {
  surface(parent, at, cols, stories, material, (r, c) => glazing(r, c, seed));
  const upright = [], floor = [], lights = [];
  const open = at(0, .5).distanceToSquared(at(1, .5)) > 1e-8;
  for (let row = 0; row <= stories; row++) {
    const level = row / stories;
    for (let col = 0; col < cols; col++) {
      const u = col / cols, next = (col + 1) / cols;
      floor.push([at(u, level), at(next, level), transom, transom]);
      if (row === stories) continue;
      upright.push([at(u, level), at(u, (row + 1) / stories), mullion, mullion]);
      const tower=material===surfaces.towerGlass, suite=Math.floor(col/(tower?5:3));
      const key=seed+row*89+suite*13.73;
      const occupied=lightRatio*(tower?.5+1.4*random(seed+row*2.41):1);
      if (!center || random(key) >= occupied) continue;
      const h = (row + .54) / stories;
      const a = at((col + .055) / cols, h), b = at((col + .945) / cols, h);
      for (const p of [a, b]) {
        p.x = mix(p.x, center.x, .026);
        p.z = mix(p.z, center.z, .026);
      }
      const palette=tower?daylight:gold;
      const tint = palette[Math.floor(random(key + 8) * palette.length)];
      const height = at(u, (row + 1) / stories).distanceTo(at(u, level));
      lights.push([a, b, height * (tower?.48:.58), tint]);
    }
    if (open && row < stories) {
      upright.push([at(1, level), at(1, (row + 1) / stories), mullion, mullion]);
    }
  }
  bars(parent, upright, surfaces.mullion);
  bars(parent, floor, surfaces.metal);
  if (lights.length) litWindows(parent, lights);
}

function interiorLight(building, x, y, z, intensity, distance) {
  const light = new T.PointLight(0xffd7a5, intensity, distance, 2);
  light.position.set(x, y, z);
  building.add(light);
}

function luminaire(parent, at, closed, count, radius = .16, light = ice) {
  rail(parent, at, radius + .075, surfaces.metal, closed, count);
  rail(parent, t => at(t).add(v(0, radius+.085, 0)), radius*.64, light, closed, count);
}

function oval(cx, cz, rx, rz, power, t) {
  const x = Math.cos(t * tau), z = Math.sin(t * tau);
  return v(cx + rx * Math.sign(x) * Math.abs(x) ** power, 0,
    cz + rz * Math.sign(z) * Math.abs(z) ** power);
}

function tower(parent, side) {
  const left = side < 0;
  const building = group(parent, left ? '西侧塔楼' : '东侧塔楼');
  const base = 29;
  const height = left ? 126 : 109;
  const centerX = side * 52;
  const center = v(centerX, 0, -10);
  function wall(t, level, crownOffset = 0) {
    const taper = 1 - .065 * level + .035 * Math.sin(level * Math.PI);
    const p = oval(centerX + side * 1.3 * level, -10 - (left ? 3 : 0) * level,
      19.5 * taper, 20 * taper, .69, t);
    const exterior = side * (p.x - centerX) / 19.5;
    const crown = 10 * exterior + 3.2 * Math.cos(t * tau - .48);
    p.y = base + level * height + level ** 6 * crown + crownOffset;
    return p;
  }
  building.userData.cameraVolumes = [0, .25, .50, .75].map(level => ({
    points: Array.from({ length: 48 }, (_, i) => {
      const p = wall(i / 48, level); return [p.x, p.z];
    }), min: base + level * height - 1, max: base + (level + .25) * height + (level === .75 ? 16 : 0),
  }));
  const belowCrown = (t, radius) => mix(base + height + 3.5, wall(t, 1, 2.5).y, radius) - 1.5;
  glassWall(building, wall, 64, 32, left ? 23 : 181, {
    material: surfaces.towerGlass, center, lightRatio: .34, mullion: .12, transom: .19,
  });
  surface(building, (t, floor) => {
    const p = wall(t, floor);
    p.x = mix(centerX, p.x, .56);
    p.z = mix(center.z, p.z, .55);
    p.y = Math.min(p.y, belowCrown(t, .56));
    return p;
  }, 64, 32, surfaces.dark);
  for (let floor = 1; floor < 32; floor++) {
    const level = floor / 32;
    surface(building, (t, r) => {
      const p = wall(t, level);
      const radius = mix(.55, .97, r);
      p.x = mix(centerX, p.x, radius);
      p.z = mix(center.z, p.z, radius);
      p.y = Math.min(p.y - .15, belowCrown(t, radius));
      return p;
    }, 64, 1, surfaces.deck);
  }
  surface(building, (t, u) => wall(t, 1, u * 2.5), 96, 1, surfaces.roof);
  surface(building, (t, u) => {
    const p = wall(t, 1, 2.5);
    p.x = mix(centerX + side * 1.3, p.x, u);
    p.z = mix(left ? -13 : -10, p.z, u);
    p.y = mix(base + height + 3.5, p.y, u);
    return p;
  }, 96, 8, surfaces.roof);
  for (const offset of [0, 2.5]) luminaire(building, t => wall(t, 1, offset), true, 96, .20, accent);
  for (const t of [0, .25, .5, .75]) {
    rail(building, u => wall(t, u), .26, surfaces.metal, false, 44);
  }
  for (const t of [left ? .5 : 0, .25]) {
    rail(building, u => {
      const p = wall(t, .03 + u * .967);
      return p.add(p.clone().sub(center).setY(0).normalize().multiplyScalar(.23));
    }, .185, ice, false, 54);
  }
}

function skyArch(parent) {
  const building = group(parent, '双塔拱门与顶部连体');
  // Interpolate inner and outer profiles at every longitudinal section.
  function section(t, across, depth) {
    const angle = Math.PI * (1 - t);
    const c = Math.cos(angle), s = Math.sin(angle);
    const xInside = 37.6 * Math.sign(c) * Math.abs(c) ** .66;
    const xOutside = 59 * Math.sign(c) * Math.abs(c) ** .86;
    const yInside = 27 + 77 * s ** .53;
    const yOutside = 27 + 87 * s ** .49 + 49 * s ** .5 * Math.abs(c) ** 2.2;
    const halfDepth = mix(10, 15, Math.abs(c));
    const z = -10 + depth * halfDepth + 2.4 * s * (1 - depth ** 2);
    return v(mix(xInside, xOutside, across), mix(yInside, yOutside, across), z);
  }
  building.userData.cameraVolumes = Array.from({ length: 56 }, (_, i) => {
    const vertices = [i / 56, (i + .5) / 56, (i + 1) / 56].flatMap(t => [0, 1].flatMap(a => [-1, 1].map(d => section(t, a, d))));
    const bounds = new T.Box3().setFromPoints(vertices);
    return { box: [bounds.min.x, bounds.min.z, bounds.max.x, bounds.max.z], min: bounds.min.y, max: bounds.max.y };
  });
  // Sample by arch length so the window bays remain regular on the legs and crown.
  const distribution = new T.CatmullRomCurve3(Array.from({ length: 161 },
    (_, i) => section(i / 160, .12, 0)));
  distribution.arcLengthDivisions = 1200;
  const parameter = u => distribution.getUtoTmapping(u);
  for (const side of [-1, 1]) {
    glassWall(building, (u, w) => section(parameter(u), w, side), 58, 5, side * 31, {
      material: surfaces.towerGlass, mullion: .22, transom: .18,
    });
    surface(building, (u, w) => section(parameter(u), w, side * .89), 88, 12, surfaces.dark);
    luminaire(building, u => section(parameter(u), 0, side), false, 96, .24, accent);
    luminaire(building, u => section(parameter(u), 1, side), false, 96, .24);
  }
  for (const edge of [0, 1]) {
    const at = (u, w) => section(parameter(u), edge, w * 2 - 1);
    surface(building, at, 100, 14, edge ? surfaces.roof : surfaces.metal);
    grid(building, at, 42, 7, seam);
  }
  for (const end of [0, 1]) {
    surface(building, (u, w) => section(end, u, w * 2 - 1), 12, 12, surfaces.dark);
  }
}

function outline(points) {
  return new T.CatmullRomCurve3(points.map(([x, z]) => v(x, 0, z)), true, 'centripetal');
}

function flatDeck(parent, perimeter, opening, height, material) {
  const asPlan = point => new T.Vector2(point.x, point.z);
  const outer = perimeter.map(asPlan);
  const inner = opening.map(asPlan);
  const triangles = T.ShapeUtils.triangulateShape(outer, [inner]);
  const points = [...outer, ...inner].flatMap(p => [p.x, height, p.y]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(triangles.flatMap(([a, b, c]) => [a, c, b]));
  geometry.computeVertexNormals();
  mesh(parent, geometry, material);
}

function podium(parent) {
  const building = group(parent, '多层商业裙楼');
  const shape = outline([
    [0, 40], [25, 42], [51, 56], [84, 67], [115, 62], [132, 48], [135, 14],
    [127, -31], [111, -44], [67, -49], [0, -52], [-72, -49],
    [-113, -44], [-139, -30], [-145, -2], [-142, 35], [-126, 56], [-94, 65],
    [-62, 63], [-39, 53], [-20, 43],
  ]);
  shape.arcLengthDivisions = 1000;
  building.userData.cameraVolumes = [{ points: shape.getSpacedPoints(120).slice(0,-1).map(p=>[p.x,p.z]), min: 0, max: 32 }];
  const edge = (t, y, inset = 0) => {
    const p = shape.getPointAt(t);
    return v(p.x * (1 - inset), y, p.z * (1 - inset));
  };
  const layers = [1.9, 8.7, 15.8, 22.2, 28.7];
  const center = v(0, 0, 0);
  for (let i = 0; i < layers.length - 1; i++) {
    const lower = layers[i], upper = layers[i + 1];
    const inset = i === 0 ? .017 : .006;
    const wall = (t, y) => edge(t, mix(lower + .4, upper - .65, y), inset);
    glassWall(building, wall, 145, 1, 43 + i * 33, {
      center, lightRatio: i === 0 ? .75 : .42, mullion: .21, transom: .24,
    });
    surface(building, (t, y) => edge(t, upper - .65 + y * 1.05), 180, 1, surfaces.metal);
    surface(building, (t, r) => edge(t, upper - .40, mix(.007, .20, r)), 192, 3, surfaces.deck);
    surface(building, (t, y) => edge(t, mix(lower, upper, y), .21), 135, 1, surfaces.dark);
    luminaire(building, t => edge(t, upper + .26), true, 192, i === 3 ? .27 : .13, i === 3 ? accent : ice);
  }
  flatDeck(building, Array.from({ length: 240 }, (_, i) => edge(i / 240, 28.8)),
    Array.from({ length: 60 }, (_, i) => oval(0, 26, 28.5, 12.5, .92, i / 60)),
    28.8, surfaces.deck);
  surface(building, (t, y) => edge(t, .05 + y * 2.25), 180, 1, surfaces.dark);
  rooftopPlanting(building, 28.8, [[-49, 19, 11, 4.6], [51, 19, 13, 4.9], [1, -37, 38, 4.9]]);
}

function wing(parent, left) {
  const building = group(parent, left ? '西翼流线商业与露台' : '东翼波浪会展中心');
  const shape = left ? outline([
    [-43, 48], [-65, 64], [-91, 69], [-119, 66], [-142, 57], [-153, 42],
    [-154, 12], [-147, -16], [-131, -30], [-105, -34], [-77, -26], [-59, -11], [-50, 15],
  ]) : outline([
    [67, 50], [92, 62], [125, 62], [157, 52], [168, 37], [166, -15],
    [151, -34], [124, -41], [96, -38], [72, -29], [59, -11], [57, 23],
  ]);
  shape.arcLengthDivisions = 800;
  const center = left ? v(-102, 0, 17) : v(112, 0, 7);
  const edge = t => shape.getPointAt(t);
  function heightAt(x, z) {
    const lift = left
      ? 5.1 * Math.sin((x + 153) * .060) + 3.8 * Math.cos((z - 5) * .052)
      : 6.4 * Math.sin((x - 110) * .057) + 8.7 * Math.cos((z + 12) * .061)
        + 2 * Math.sin((x + z) * .08);
    const height = (left ? 26.2 : 34.5) + lift;
    // Keep the outer roof skin above the shared podium deck through the troughs.
    const deckClearance = height - 29.6;
    return 29.6 + .5 * (deckClearance + Math.hypot(deckClearance, 2.6));
  }
  function roof(t, radial) {
    const p = edge(t).lerp(center, 1 - radial);
    return p.setY(heightAt(p.x, p.z));
  }
  building.userData.cameraVolumes = [{ points:shape.getSpacedPoints(100).slice(0,-1).map(p=>[p.x,p.z]), min:0, max:left?36:53 }];
  const bottom = left ? 2.1 : 1.8;
  function facade(t, level) {
    const p = roof(t, 1);
    if (!left) {
      const setback = (1 - level) * .12;
      p.x = mix(p.x, center.x, setback);
      p.z = mix(p.z, center.z, setback);
    }
    p.y = mix(bottom, p.y - .65, level);
    return p;
  }
  glassWall(building, facade, left ? 95 : 74, left ? 4 : 2, left ? 21 : 77, {
    center, lightRatio: left ? .49 : .09, mullion: left ? .23 : .30, transom: .19,
  });
  if (left) {
    for (const level of [.24, .47, .72]) {
      surface(building, (t, r) => {
        const p = facade(t, level);
        p.x = mix(p.x, center.x, r * .13);
        p.z = mix(p.z, center.z, r * .13);
        return p;
      }, 112, 2, surfaces.deck);
      luminaire(building, t => facade(t, level), true, 150, .14);
    }
    interiorLight(building, -126, 7, 51, 290, 23);
    interiorLight(building, -83, 7, 51, 260, 23);
  } else {
    // Match the horizontal band to the tapered wall at a common elevation.
    const hallBand = t => facade(t, (10 - bottom) / (roof(t, 1).y - .65 - bottom));
    luminaire(building, hallBand, true, 150, .17, accent);
    exhibition(building, facade);
  }
  surface(building, roof, 156, 32, surfaces.roof);
  if (left) grid(building, roof, 36, 5, seam, 3);
  else {
    const perimeter = Array.from({ length: 361 }, (_, i) => edge(i / 360));
    const leftmost = Math.min(...perimeter.map(p => p.x));
    const rightmost = Math.max(...perimeter.map(p => p.x));
    function rib(u, w) {
      const x = mix(leftmost + 1.2, rightmost - 1.2, u);
      const crossings = [];
      for (let i = 1; i < perimeter.length; i++) {
        const a = perimeter[i - 1], b = perimeter[i];
        if ((a.x < x) !== (b.x < x)) crossings.push(mix(a.z, b.z, (x - a.x) / (b.x - a.x)));
      }
      const z = mix(Math.min(...crossings) + .3, Math.max(...crossings) - .3, w);
      return v(x, heightAt(x, z) + .12, z);
    }
    grid(building, rib, 28, 9, seam, 4);
  }
  surface(building, (t, w) => {
    const p = roof(t, 1);
    p.y -= .8 * w;
    return p;
  }, 156, 2, surfaces.metal);
  luminaire(building, t => roof(t, 1), true, 156, .22, accent);
  if (left) {
    const terrace = (t, radial) => {
      const p = oval(-98, 25, 38 * radial, 22 * radial, .84, t);
      p.y = 35.1;
      return p;
    };
    surface(building, terrace, 94, 5, surfaces.deck);
    surface(building, (t, w) => {
      const p = terrace(t, 1);
      p.y -= w * 5.1;
      return p;
    }, 94, 1, surfaces.metal);
    luminaire(building, t => terrace(t, 1), true, 96, .16, accent);
    terraceGarden(building, terrace);
  }
}

function rooftopPlanting(building, level, beds) {
  const planting = new T.MeshStandardMaterial({ color: 0x354f31, roughness: .96, side: T.DoubleSide });
  const leaves = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .93 });
  const points = [];
  for (const [x, z, rx, rz] of beds) {
    surface(building, (t, r) => oval(x, z, (rx + .55) * r, (rz + .55) * r, .82, t)
      .setY(level + .28), 60, 2, surfaces.metal);
    surface(building, (t, r) => oval(x, z, rx * r, rz * r, .82, t)
      .setY(level + .36), 60, 2, planting);
    const count = Math.ceil(rx / 1.7);
    for (let i = 0; i < count; i++) {
      points.push(oval(x, z, rx * .73, rz * .55, .85, i / count));
    }
  }
  const shrubs = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), leaves, points.length);
  const shape = new T.Object3D();
  const color = new T.Color();
  points.forEach((p, i) => {
    const size = mix(.77, 1.58, random(i + 37));
    shape.position.copy(p).setY(level + .44 + size * .43);
    shape.scale.set(size, size * .70, size);
    shape.updateMatrix();
    shrubs.setMatrixAt(i, shape.matrix);
    shrubs.setColorAt(i, color.setHSL(.24 + .12 * random(i), .36, .19 + .12 * random(i - 5)));
  });
  building.add(shrubs);
}

function terraceGarden(building, terrace) {
  rooftopPlanting(building, 35.1, [[-111, 26, 17.5, 8], [-82, 25, 10.7, 6.5]]);
  const glazing = new T.MeshPhysicalMaterial({
    color: 0x9ab9ca, roughness: .24, opacity: .35, transparent: true,
    depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
  });
  const guard = (t, h) => terrace(t, .97).add(v(0, .15 + h * 1.24, 0));
  surface(building, guard, 102, 1, glazing);
  rail(building, t => guard(t, 1), .12, surfaces.metal, true);
  const posts = Array.from({ length: 44 }, (_, i) => [guard(i / 44, 0), guard(i / 44, 1), .12, .12]);
  bars(building, posts, surfaces.mullion);
}

function exhibition(building, facade) {
  const floor = (t, r) => {
    const p = facade(t, .03);
    return p.lerp(v(112, p.y, 7), 1 - r);
  };
  surface(building, floor, 112, 5, surfaces.deck);
  const partitions = new T.MeshStandardMaterial({ color: 0xa59881, roughness: .77 });
  const display = new T.MeshStandardMaterial({
    color: 0xbec3c5, roughness: .52, emissive: 0xf3ba80, emissiveIntensity: .19,
  });
  for (const [x, z] of [[143, -16], [149, 1], [150, 19], [143, 37], [120, 51]]) {
    mesh(building, new T.BoxGeometry(8, .68, 8), surfaces.metal).position.set(x, 3.12, z);
    mesh(building, new T.BoxGeometry(5.7, 1.15, 3.6), display).position.set(x, 4, z);
    mesh(building, new T.BoxGeometry(.5, 6.2, 5.6), partitions).position.set(x - 3.35, 6.7, z);
    mesh(building, new T.BoxGeometry(5.7, .23, .40), warm).position.set(x, 12.3, z);
  }
  const trusses = [];
  const lighting = [];
  for (const z of [-22, -8, 6, 20, 34, 48]) {
    const a = v(119, 18.5, z), b = v(z > 34 ? 148 : 157, 18.5, z);
    trusses.push([a, b, .28, .4]);
    lighting.push([a.clone().add(v(2, -.31, 0)), b.clone().add(v(-1.5, -.31, 0)), .14, .32]);
  }
  bars(building, trusses, surfaces.metal);
  bars(building, lighting, warm);
  interiorLight(building, 149, 11, 26, 430, 26);
  interiorLight(building, 147, 11, -12, 420, 26);
}

function atrium(parent) {
  const building = group(parent, '中央玻璃中庭与主入口');
  const centerZ = 34;
  const ring = (t, radius = 1) => oval(0, centerZ, 42.5 * radius, 25 * radius, .86, t);
  function wall(t, height) {
    const p = ring(t, 1 - height * .045);
    p.y = mix(1.9, 32.7 + 1.5 * Math.cos(t * tau), height);
    return p;
  }
  building.userData.cameraVolumes = [{points:Array.from({length:72},(_,i)=>{const p=ring(i/72);return [p.x,p.z];}),min:0,max:39},
    {box:[-26,51,26,66],min:4.6,max:15}, ...[-19,-13,13,19].map(x=>({box:[x-.32,51,x+.32,64.7],min:0,max:13}))];
  glassWall(building, wall, 65, 4, 926, {
    center: v(0, 0, centerZ), lightRatio: .24, mullion: .21, transom: .23,
  });
  const skylight = (t, w) => {
    const p = wall(t, 1);
    p.x *= w;
    p.z = mix(centerZ, p.z, w);
    p.y = mix(32.7, p.y, w) + 5.7 * Math.sqrt(1 - w * w);
    return p;
  };
  surface(building, skylight, 96, 24, surfaces.roofGlass, (r, c) => glazing(r, c, 80));
  grid(building, skylight, 34, 7, seam, 3);
  for (const h of [.10, .43, .69, 1]) {
    luminaire(building, t => wall(t, h), true, 120, h === 1 ? .22 : .13, h === 1 ? accent : ice);
    if (h === 1) continue;
    const mezzanine = (t, r) => {
      const p = wall(t, h);
      return p.lerp(v(0, p.y, centerZ), mix(.045, .40, r));
    };
    surface(building, mezzanine, 110, 3, surfaces.deck);
    rail(building, t => mezzanine(t, 1).add(v(0, .25, 0)), .14, warm, true, 100);
  }
  const canopy = (u, w) => {
    const x = mix(-26, 26, u);
    const shoulder = Math.sin(Math.PI * u) ** 1.25;
    return v(x, 5 + 8 * shoulder + 1.5 * Math.sin(w * Math.PI), 51 + (7 + w * 8) * shoulder);
  };
  surface(building, canopy, 52, 10, surfaces.roof);
  grid(building, canopy, 16, 4, seam);
  luminaire(building, t => canopy(t, 1), false, 78, .22, accent);
  rail(building, t => canopy(t, .58).add(v(0, -.24, 0)), .15, warm, false, 72);
  for (const x of [-19, -13, 13, 19]) {
    const p = canopy((x + 26) / 52, .73);
    mesh(building, new T.CylinderGeometry(.23, .30, p.y, 10), surfaces.metal)
      .position.set(x, p.y / 2, p.z);
  }
  interiorLight(building, -16, 12, 52, 440, 28);
  interiorLight(building, 16, 12, 52, 440, 28);
}

export function createComplex(scene) {
  const root = group(scene, '大型商业与展示中心综合体');
  podium(root);
  wing(root, true);
  wing(root, false);
  atrium(root);
  skyArch(root);
  tower(root, -1);
  tower(root, 1);
  return root;
}

export { oval, surface, rail, outline, v, random };
