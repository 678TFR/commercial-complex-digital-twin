import * as T from 'three';
import { regions, riskStates } from './twin-data.js';
import { sceneDevices as monitors, snapshot, subscribe } from './safety-data.js';
import { sceneRegistry } from './scene-objects.js';

const regionMap = new Map(regions.map(region => [region.id, region]));
const markerMaterial = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const zero = new T.Vector3();
const transform = new T.Object3D();

function bindingsOf(complex, site, floors) {
  const binding = (id, layer, name, parent = complex, shell = false) => {
    const object = typeof name === 'string' ? parent.getObjectByName(name) : name;
    if (!object) throw new Error('Missing scene region: ' + id + ' / ' + name);
    object.userData.regionId = id;
    return { id, layer, object, shell };
  };
  return [
    binding('tower-a', 'surface', '西侧塔楼', complex, true),
    binding('tower-b', 'surface', '东侧塔楼', complex, true),
    binding('shopping', 'surface', '多层商业裙楼', complex, true),
    binding('shopping', 'surface', '西翼流线商业与露台', complex, true),
    binding('exhibition', 'surface', '东翼波浪会展中心', complex, true),
    binding('atrium', 'surface', '中央玻璃中庭与主入口', complex, true),
    binding('plaza', 'surface', '城市客厅、镜面喷泉与铺装', site),
    binding('concourse', 'b1', floors.b1),
    binding('parking', 'b2', floors.b2),
    binding('parking', 'b3', floors.b3),
    binding('metro', 'b1', '地铁站台及列车', floors.b1),
    binding('metro', 'b1', '地铁连接通道', floors.b1),
    binding('metro', 'surface', '地铁 A 出入口', site),
    binding('metro', 'surface', '地铁 B 出入口', site),
  ];
}

function wallMeshes(object) {
  return object.children.filter(child => child.isMesh && child.geometry.attributes.color);
}

function buildOutline(binding) {
  const material = new T.LineBasicMaterial({
    color: 0xa4ddff, transparent: true, opacity: .30, depthWrite: false,
  });
  let geometry;
  binding.object.updateWorldMatrix(true, true);
  if (binding.shell) {
    const positions = [];
    for (const wall of wallMeshes(binding.object).slice(0, binding.id === 'shopping' ? 4 : 1)) {
      const edges = new T.EdgesGeometry(wall.geometry, 30);
      positions.push(...edges.attributes.position.array);
      edges.dispose();
    }
    geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  } else {
    const bounds = new T.Box3().setFromObject(binding.object);
    const size = bounds.getSize(new T.Vector3());
    const center = binding.object.worldToLocal(bounds.getCenter(new T.Vector3()));
    const box = new T.BoxGeometry(size.x + .09, size.y + .12, size.z + .09);
    geometry = new T.EdgesGeometry(box);
    geometry.translate(center.x, center.y, center.z);
    box.dispose();
  }
  const edges = new T.LineSegments(geometry, material);
  edges.visible = false;
  edges.renderOrder = 4;
  binding.object.add(edges);
  return edges;
}

function prepareLook(root, strength, glowBoost) {
  const variants = new Map();
  const affected = [];
  root.traverse(object => {
    const original = object.material;
    if (object.isLight) {
      affected.push({ object, intensity: object.intensity, strength });
      return;
    }
    if (!original || !original.color || Array.isArray(original) || original.userData.signalPhase) return;
    if (!variants.has(original)) {
      const updated = original.clone();
      updated.onBeforeCompile = original.onBeforeCompile;
      updated.customProgramCacheKey = original.customProgramCacheKey;
      const isCool = original.color.b > original.color.r * 1.17;
      const scale = original.isMeshBasicMaterial && isCool ? glowBoost : strength;
      updated.color.multiplyScalar(scale);
      if ('envMapIntensity' in updated) updated.envMapIntensity *= strength < 1 ? strength : 1.07;
      variants.set(original, updated);
    }
    affected.push({ object, original, updated: variants.get(original) });
  });
  return mode => {
    for (const item of affected) {
      if (item.original) item.object.material = mode ? item.updated : item.original;
      else item.object.intensity = item.intensity * (mode && item.strength < 1 ? item.strength : 1);
    }
  };
}

function markerMesh(geometry, count) {
  const instances = new T.InstancedMesh(geometry, markerMaterial, count);
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
  instances.frustumCulled = false;
  return instances;
}

function makeWires(root) {
  const pairings = [['AT-101', 'EX-301'], ['SC-201', 'TA-101'], ['B1-101', 'MT-101'], ['B2-201', 'B3-201']];
  const material = new T.LineDashedMaterial({
    color: 0x82bffa, dashSize: 2.3, gapSize: 2.9, opacity: .46, transparent: true, depthWrite: false,
  });
  const packetMaterial = new T.MeshBasicMaterial({ color: 0xb8edff, toneMapped: false });
  const packetShape = new T.SphereGeometry(.58, 8, 5);
  return pairings.map(ids => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(25 * 3), 3));
    const wire = new T.Line(geometry, material);
    wire.frustumCulled = false;
    const packet = new T.Mesh(packetShape, packetMaterial);
    root.add(wire, packet);
    return { ids, wire, packet, curve: new T.QuadraticBezierCurve3() };
  });
}

export function createTwinScene(scene, { complex, city, site, floors }) {
  const bindings = bindingsOf(complex, site, floors);
  const registry=sceneRegistry([city,site]);
  const ownership = new Map();
  for (const binding of bindings) {
    if(binding.layer==='surface'&&['plaza','metro'].includes(binding.id))continue;
    binding.object.traverse(object => {
      if (object.isMesh && object.visible) ownership.set(object, binding);
    });
  }
  const skyBridge = complex.getObjectByName('双塔拱门与顶部连体');
  skyBridge.traverse(object => {
    if (object.isMesh) ownership.set(object, { id: 'complex', layer: 'surface' });
  });
  const looks = [prepareLook(city, .94, .96), prepareLook(site, .95, .97), prepareLook(complex, 1.02, 1.09)];
  for (const binding of bindings) binding.edges = buildOutline(binding);
  const bridge = buildOutline({ object: skyBridge, shell: true });
  const twinRoot = new T.Group();
  twinRoot.name = '数字孪生监测标记';
  scene.add(twinRoot);
  const dots = markerMesh(new T.SphereGeometry(1, 10, 7), monitors.length);
  const ring = new T.TorusGeometry(1, .069, 6, 23).rotateX(Math.PI / 2);
  const rings = markerMesh(ring, monitors.length);
  const strands = makeWires(twinRoot);
  twinRoot.add(dots, rings);
  const sensorPosition = new Map();
  const sensorById = new Map(monitors.map(device => [device.id, device]));
  const ray = new T.Raycaster();
  const clickTargets = [...ownership.keys()];
  const surfaceTargets=[...clickTargets.filter(object=>ownership.get(object).layer==='surface'),...registry.targets];
  const screen = new T.Vector2();
  const coreBounds=new Map();
  const hoverLine=new T.Box3Helper(new T.Box3(),0x71bcd3);
  const cityLine=new T.Box3Helper(new T.Box3(),0x8ddbec);
  for(const [line,opacity] of [[hoverLine,.33],[cityLine,.69]]){
    line.material.transparent=true;line.material.opacity=opacity;line.material.depthWrite=false;
    line.material.toneMapped=false;line.visible=false;scene.add(line);
  }
  const pickedBand = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({
    color: 0xa4e2ff, transparent: true, opacity: .35, depthWrite: false, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5,
  }));
  pickedBand.visible = false;
  pickedBand.renderOrder = 5;
  scene.add(pickedBand);

  let digital = false;
  let spatial = 'surface';
  let selection = null;
  let focusedSensor = null;

  const isVisible = layer => spatial === layer || (spatial === 'section' && layer !== 'surface');
  function colorMarkers(data) {
  for (const [index, monitor] of monitors.entries()) {
    const color = new T.Color(riskStates[data.deviceIndex[monitor.id].status].color);
    rings.setColorAt(index, color);
    dots.setColorAt(index, color.clone().multiplyScalar(1.17));
  }

    rings.instanceColor.needsUpdate = true;
    dots.instanceColor.needsUpdate = true;
  }
  colorMarkers(snapshot());
  subscribe(colorMarkers);

  function refreshOutlines() {
    for (const binding of bindings) {
      const selected = selection === binding.id;
      binding.edges.visible = isVisible(binding.layer) && (selected || (digital && binding.shell));
      binding.edges.material.opacity = selected ? .91 : .26;
      binding.edges.material.color.setHex(selected ? 0xaaf1ff : 0x8bcaff);
    }
    bridge.visible = (digital || selection==='complex') && spatial === 'surface';
    bridge.material.opacity = selection==='complex'?.92:.34;
  }

  function toWorld(layer, xyz, out = new T.Vector3()) {
    out.fromArray(xyz);
    if (layer !== 'surface') out.y += floors[layer].position.y;
    return out;
  }

  function refreshMarkers() {
    sensorPosition.clear();
    for (const sensor of monitors) {
      if (sensor.region!=='plaza'&&isVisible(sensor.view)) sensorPosition.set(sensor.id, toWorld(sensor.view, sensor.anchor));
    }
    for (const strand of strands) {
      const [start, end] = strand.ids.map(id => sensorPosition.get(id));
      strand.wire.visible = strand.packet.visible = Boolean(start && end);
      if (!start || !end) continue;
      const bend = start.clone().lerp(end, .56);
      bend.y += spatial === 'surface' ? 18 : 7;
      strand.curve.v0.copy(start);
      strand.curve.v1.copy(bend);
      strand.curve.v2.copy(end);
      const vertices = strand.wire.geometry.attributes.position;
      strand.curve.getPoints(24).forEach((point, i) => vertices.setXYZ(i, point.x, point.y, point.z));
      vertices.needsUpdate = true;
      strand.wire.computeLineDistances();
    }
    animate(0);
  }

  function animate(ms) {
    if (!digital) return;
    const time = ms * .001;
    monitors.forEach((sensor, index) => {
      const position = sensorPosition.get(sensor.id);
      const size = sensor.id === focusedSensor ? 2.05 : sensor.primary ? 1.27 : .72;
      transform.position.copy(position ?? zero);
      transform.scale.setScalar(position ? size : 0);
      transform.updateMatrix();
      dots.setMatrixAt(index, transform.matrix);
      transform.scale.setScalar(position ? size * (1.85 + .23 * Math.sin(time * 2.6 + index)) : 0);
      transform.updateMatrix();
      rings.setMatrixAt(index, transform.matrix);
    });
    dots.instanceMatrix.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true;
    strands.forEach((strand, index) => {
      if (strand.packet.visible) strand.curve.getPoint((time * .29 + index * .24) % 1, strand.packet.position);
    });
  }

  function floorBand(id, story) {
    pickedBand.visible = false;
    if (!id || !story) return null;
    const region = regionMap.get(id);
    const primary = bindings.find(binding => binding.id === id && binding.shell);
    if (!primary || story < 1 || story > region.floors) return null;
    const walls = wallMeshes(primary.object);
    const wall = id === 'shopping' ? walls[story - 1] : walls[0];
    const positions = wall.geometry.attributes.position.array;
    const size = id === 'shopping' ? positions.length : positions.length / region.floors;
    const offset = id === 'shopping' ? 0 : (story - 1) * size;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions.slice(offset, offset + size), 3));
    primary.object.updateWorldMatrix(true, false);
    geometry.applyMatrix4(wall.matrixWorld);
    geometry.computeBoundingBox();
    pickedBand.geometry.dispose();
    pickedBand.geometry = geometry;
    pickedBand.visible = true;
    return geometry.boundingBox.clone();
  }

  function setLook(enabled) {
    digital = enabled;
    for (const look of looks) look(enabled);
    scene.backgroundIntensity = enabled ? .86 : 1;
    scene.fog.color.setHex(enabled ? 0x101d2e : 0x192b42);
    twinRoot.visible = enabled;
    refreshOutlines();
    refreshMarkers();
  }

  function setSpatial(mode) {
    spatial = mode;
    hoverLine.visible=false;
    if(mode!=='surface')cityLine.visible=false;
    pickedBand.visible = false;
    refreshOutlines();
    refreshMarkers();
  }

  function setSelection(id, sensor) {
    selection = id;
    focusedSensor = sensor;
    pickedBand.visible = false;
    refreshOutlines();
  }

  function pick(camera, x, y) {
    screen.set(x, y);
    ray.setFromCamera(screen, camera);
    const targets = spatial==='surface'?surfaceTargets:clickTargets.filter(object=>isVisible(ownership.get(object).layer));
    for(const result of ray.intersectObjects(targets,false)){
      const owner=ownership.get(result.object);
      const record=owner?registry.records.get(owner.id):registry.resolve(result);
      if(record)return {...record,hitPoint:result.point};
    }
    return null;
  }
  function hover(record){
    hoverLine.visible=Boolean(record);
    if(!record)return;
    if(record.bounds){hoverLine.box.copy(record.bounds).expandByScalar(.16);return;}
    const bindingsFor=bindings.filter(b=>b.id===record.id&&isVisible(b.layer));
    if(!coreBounds.has(spatial+'/'+record.id)){
      const b=new T.Box3();
      for(const entry of bindingsFor)b.union(new T.Box3().setFromObject(entry.object));
      if(record.id==='complex')b.setFromObject(skyBridge);
      coreBounds.set(spatial+'/'+record.id,b);
    }
    hoverLine.box.copy(coreBounds.get(spatial+'/'+record.id)).expandByScalar(.19);
  }
  function highlightCity(record){
    cityLine.visible=Boolean(record?.bounds);
    if(record?.bounds)cityLine.box.copy(record.bounds).expandByScalar(.21);
  }

  function boundsFor(id){
    if(id==='complex'){
      if(!coreBounds.has(id))coreBounds.set(id,new T.Box3().setFromObject(complex));
      return coreBounds.get(id);
    }
    const key=spatial+'/'+id;
    if(!coreBounds.has(key)){
      const bounds=new T.Box3();
      for(const {id:owner,layer,object} of bindings)if(owner===id&&isVisible(layer))bounds.expandByObject(object);
      coreBounds.set(key,bounds);
    }
    return coreBounds.get(key);
  }

  function regionAnchor(id) {
    const region = regionMap.get(id);
    if (id === 'metro' && spatial === 'surface') return new T.Vector3(109, 7, 125);
    const layer = id === 'parking' && spatial === 'b3' ? 'b3' : region.view;
    return isVisible(layer) ? toWorld(layer, region.label) : null;
  }

  setLook(false);
  return {
    animate, setLook, setSpatial, setSelection, floorBand, pick, regionAnchor,hover,highlightCity,boundsFor,
    annotations(visible){twinRoot.visible=visible&&digital;},
    sceneObject: id=>registry.records.get(id),
    canSeeRegion(id, mode = spatial) {
      if(id==='complex')return mode==='surface';
      return bindings.some(binding => binding.id === id &&
        (binding.layer === mode || (mode === 'section' && binding.layer !== 'surface')));
    },
    monitorPosition(id) {
      const sensor = sensorById.get(id);
      return sensor ? toWorld(sensor.view, sensor.anchor) : null;
    },
    isVisible,
  };
}

