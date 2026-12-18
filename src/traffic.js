import * as T from 'three';
import { random } from './building.js';
import { batch, box, glow, groundLight, groundRect, markings, materials as m, offsetPoint, paint, ribbon, roadCurve, streetLightWash } from './urban-geometry.js';
import { cityObject, markSceneObject } from './scene-objects.js';

const vehicleColors = [0xafa99d, 0x30465d, 0x753d37, 0x687b79, 0xb7bcc1, 0x373943]
  .map(color => new T.Color(color));
const body = paint(0xffffff, .35);
const windshield = paint(0x223542, .27);
const rubber = paint(0x151c24);
const tailLamp = glow(0xb95041, 1.45);
const parkedTail = paint(0x753634, .48);
const lampPool=groundLight(0xe3d0bb,.14);

export function vehicles(parent, placements, parked = false) {
  const bodies = [], glazing = [], wheels = [], fronts = [], backs = [];
  for (const [x, y, z, angle, seed] of placements) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const width = 1.88 + random(seed) * .28;
    const length = 4.10 + random(seed + 1) * .76;
    const tint = vehicleColors[Math.floor(random(seed + 8) * vehicleColors.length)];
    function part(rows, dx, h, dz, w, sy, d, color) {
      rows.push([x + dx * cos + dz * sin, y + h, z - dx * sin + dz * cos, w, sy, d, angle, color]);
    }
    part(bodies, 0, .64, 0, width, .64, length, tint);
    part(glazing, 0, 1.13, -.19, width * .86, .50, length * .49);
    part(bodies, 0, 1.41, -.24, width * .80, .09, length * .39, tint);
    for (const side of [-1, 1]) {
      for (const axle of [-1, 1]) part(wheels, side * width * .45, .36, axle * length * .315, .34, .63, .70);
      part(fronts, side * width * .32, .73, length / 2 + .02, .40, .13, .065);
      part(backs, side * width * .32, .71, -length / 2 - .02, .37, .13, .065);
    }
  }
  batch(parent, body, bodies);
  batch(parent, windshield, glazing);
  const wheel = new T.CylinderGeometry(.5, .5, 1, 10);
  wheel.rotateZ(Math.PI / 2);
  batch(parent, rubber, wheels, wheel);
  batch(parent, parked ? m.whiteMark : m.coolLamp, fronts);
  batch(parent, parked ? parkedTail : tailLamp, backs);
}

export function lamps(parent, rows) {
  const poles = [], brackets = [], heads = [], lights = [], pools = [];
  for (const [x, z, height, direction, y = .14] of rows) {
    const shift = 1.21 * direction;
    poles.push([x, y + height * .5, z, .22, height, .22]);
    brackets.push([x + shift * .5, y + height - .22, z, 1.45, .15, .22]);
    heads.push([x + shift, y + height - .25, z, 1.13, .22, .52]);
    lights.push([x + shift, y + height - .38, z, .88, .09, .39]);
    pools.push([x + shift * 2, .22, z, height * 2.25, 1, height * 1.24]);
  }
  batch(parent, m.darkSteel, poles, new T.CylinderGeometry(.42, .54, 1, 7));
  batch(parent, m.darkSteel, brackets);
  batch(parent, m.darkSteel, heads);
  batch(parent, m.warmLamp, lights);
  const plane = new T.PlaneGeometry();
  plane.rotateX(-Math.PI / 2);
  batch(parent, lampPool, pools, plane);
}

function crosswalk(parent, x, z, span, acrossX) {
  const stripes = [];
  const count = Math.floor(span / 1.25);
  for (let i = 0; i < count; i++) {
    const delta = (i - (count - 1) / 2) * 1.25;
    stripes.push([x + (acrossX ? delta : 0), .252, z + (acrossX ? 0 : delta),
      acrossX ? .68 : 4.7, .025, acrossX ? 4.7 : .68]);
  }
  batch(parent, m.whiteMark, stripes);
}

function dividedRoad(parent, axis, coordinate, low, high) {
  const alongX = axis === 'x';
  const line = roadCurve(alongX ? [[low, coordinate], [high, coordinate]] : [[coordinate, low], [coordinate, high]]);
  const width = 22;
  ribbon(parent, line, width + 6.4, -.065, m.concrete, 0, 2);
  const name=alongX?(coordinate<0?'后场商务大道':'广场前大道'):(coordinate<0?'西翼环路':'会展东路');
  markSceneObject(ribbon(parent, line, width, .05, m.asphalt, 0, 2),cityObject('site-road-'+axis+'-'+coordinate,name,'城市主干道',
    alongX?[0,0,coordinate]:[coordinate,0,115],{'车道数量':'4 条（双向）','道路方向':alongX?'东西向':'南北向'}));
  for(const offset of [-5.3,5.3])ribbon(parent,line,11.7,.103,streetLightWash,offset,2);
  for (const offset of [-10.55, -10.08, -.46, .46, 10.08, 10.55]) {
    if (Math.abs(offset) > 10.4) {
      ribbon(parent, line, .24, .151, m.curb, offset, 2);
    } else {
      for (const [from, to] of (alongX ? [[low, -208], [-184, 184], [208, high]]
        : [[low, -107], [-80, 141], [167, high]])) {
        const segment = roadCurve(alongX ? [[from, coordinate], [to, coordinate]] : [[coordinate, from], [coordinate, to]]);
        ribbon(parent, segment, .18, .155, Math.abs(offset) < 1 ? m.amberMark : m.whiteMark, offset, 2);
      }
    }
  }
  for (const offset of [-5.35, 5.35]) {
    const divisions = alongX ? [[low, -208], [-184, 184], [208, high]] : [[low, -107], [-80, 141], [167, high]];
    for (const [from, to] of divisions) {
      const segment = roadCurve(alongX ? [[from, coordinate], [to, coordinate]] : [[coordinate, from], [coordinate, to]]);
      markings(parent, segment, offset, .18, 3.9, 4.0, m.whiteMark);
    }
  }
}

function parking(parent, cars, cx, cz, slots, split) {
  const depth = slots * 3.05 + 5.4;
  markSceneObject(groundRect(parent, [cx - 11.6, cz - depth * .5, cx + 11.6, cz + depth * .5], .075, m.asphalt),
    cityObject('site-parking-'+split,cx<0?'购物中心西侧停车场':'会展中心东侧停车场','地面停车设施',[cx,0,cz],{'车位数量':slots*2+' 个','服务区域':cx<0?'购物中心':'会展中心'}));
  const lines = [];
  for (const side of [-1, 1]) {
    const edgeX = cx + side * 10.5;
    lines.push([edgeX, .13, cz, .16, .02, slots * 3.05]);
    for (let i = 0; i <= slots; i++) {
      const z = cz + (i - slots / 2) * 3.05;
      lines.push([cx + side * 7.8, .13, z, 5.4, .02, .16]);
      if (i < slots && random(i * 7 + side * 13 + split) < .55) {
        cars.push([cx + side * 7.8, .085, z + 1.53, side * Math.PI / 2, i * 39 + side + split]);
      }
    }
  }
  batch(parent, m.whiteMark, lines);
}

function guardrail(parent, x, start, end, side) {
  const posts = [];
  for (let z = start + 1; z <= end; z += 3.5) posts.push([x, .52, z, .15, .94, .16]);
  batch(parent, m.darkSteel, posts);
  box(parent, m.curb, x + side * .10, .78, (start + end) / 2, .19, .20, end - start);
}

export function createTraffic(site) {
  const network = new T.Group();
  network.name = '双向城市主干道、停车与落客区';
  site.add(network);
  const cars = [];
  const signals=[[],[]],signalPosts=[];
  const signalMats=[glow(0x68bc9a,1.2),glow(0xbd6656,1.2)];
  signalMats.forEach(mat=>{mat.userData.signalPhase=true;});
  for (const z of [-94, 154]) dividedRoad(network, 'x', z, -720, 720);
  for (const x of [-196, 196]) dividedRoad(network, 'z', x, -247, 480);
  // Renew asphalt above the crossing sidewalks and stop lane markings before the junctions.
  for (const x of [-196, 196]) {
    for (const z of [-94, 154]) {
      box(network, m.asphalt, x, .087, z, 27.5, .037, 27.5);
      crosswalk(network, x, z + 16.1, 22, true);
      crosswalk(network, x, z - 16.1, 22, true);
      crosswalk(network, x - 16.1, z, 22, false);
      crosswalk(network, x + 16.1, z, 22, false);
      for(const side of [-1,1]){
        signalPosts.push([x+side*12,2.08,z+side*12,.18,4.16,.18]);
        signals[0].push([x+side*12,3.76,z+side*11.8,.35,.22,.34]);
        signals[1].push([x+side*11.8,4.05,z+side*12,.34,.22,.35]);
      }
    }
  }
  batch(network,m.darkSteel,signalPosts);
  signals.forEach((rows,index)=>batch(network,signalMats[index],rows));
  const colors=signalMats.map(mat=>mat.color.clone());
  let previousPhase;
  site.userData.animateSignals=ms=>{
    const phase=Math.floor(ms/9000)%2;
    if(phase===previousPhase)return;
    signalMats.forEach((mat,index)=>mat.color.copy(colors[(index+phase)%2]));
    previousPhase=phase;
  };

  const loop = roadCurve([[-196, 76], [-169, 76], [-126, 83], [-86, 104], [-66, 123],
    [-36, 127], [37, 127], [66, 122], [90, 99], [129, 78], [169, 77], [196, 77]]);
  ribbon(network, loop, 11.2, .063, m.curb);
  markSceneObject(ribbon(network, loop, 9.7, .164, m.asphalt),cityObject('site-dropoff-road','商业落客环路','场地支路',[0,0,123],
    {'车道数量':'2 条（双向）','道路连接':'西翼环路、会展东路和商业主入口','应急通行':'演示场景消防车辆接近通道'}));
  markings(network, loop, 0, .16, 3, 4, m.amberMark, .226);
  const layby = roadCurve([[-39, 126.8], [-26, 123.4], [25, 123.4], [38, 126.8]]);
  ribbon(network, layby, 3.35, .184, m.asphalt, 0, 40);
  markings(network, layby, -.25, .13, 4.6, 1.1, m.whiteMark, .239);
  crosswalk(network, -43, 126.5, 11, false);
  crosswalk(network, 0, 125.5, 12.3, false);
  crosswalk(network, 45, 125.7, 11, false);
  crosswalk(network, 0, 154, 22, false);
  crosswalk(network, -102, 154, 22, false);
  crosswalk(network, 107, 154, 22, false);

  const garageApproach = roadCurve([[-132, 104], [-136, 110], [-145, 119], [-157, 127], [-173, 131], [-196, 131]]);
  ribbon(network, garageApproach, 8.5, .085, m.asphalt);
  const westParkingLink = roadCurve([[-196, 68], [-181, 68], [-169, 69], [-169, 77]]);
  ribbon(network, westParkingLink, 7.1, .11, m.asphalt, 0, 24);
  const eastParkingLink = roadCurve([[196, 112], [187, 110], [175, 107]]);
  ribbon(network, eastParkingLink, 7.1, .11, m.asphalt, 0, 24);
  parking(network, cars, -170, 91, 8, 33);
  parking(network, cars, 174, 108, 8, 71);
  for (const [x, start, end, side] of [[-183.4, -68, 59, 1], [183.4, -65, 60, -1],
    [-183.4, 91, 120, 1], [183.4, 120, 137, -1]]) guardrail(network, x, start, end, side);
  const localLights = [];
  for (const x of [-181.5, 181.5]) {
    for (const z of [-77, -52, -26, 2, 29, 54, 93, 122, 176, 206]) localLights.push([x, z, 7.2, Math.sign(x)]);
  }
  for (const z of [-80, 140, 170]) {
    for (let x = -171; x <= 173; x += 26) localLights.push([x, z, 6.6, x % 2 ? -1 : 1]);
  }
  lamps(network, localLights);
  cars.push([-24, .191, 123.7, -Math.PI / 2, 721], [16, .191, 123.7, -Math.PI / 2, 723]);
  for (const t of [.085, .24, .37, .67, .81, .92]) {
    const p = offsetPoint(loop, t, t > .5 ? 2.45 : -2.45, .13);
    const d = loop.getTangentAt(t);
    cars.push([p.x, .169, p.z, Math.atan2(d.x, d.z) + (t > .5 ? 0 : Math.PI), t * 1441]);
  }
  vehicles(network, cars);
}
