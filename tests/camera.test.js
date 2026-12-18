import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Scene, Vector3 } from 'three';
import { createComplex } from '../src/building.js';
import { createCity } from '../src/city.js';
import { createCameraSpace, groundSpawn } from '../src/camera-space.js';
import { cruisePath,cruiseRoutes } from '../src/camera-navigation.js';
import { accessOpenings } from '../src/access.js';
import { civicSites, nearShore, wheelSite } from '../src/city-layout.js';
import { lakeLayer } from '../src/city-lake.js';
import { sceneRegistry } from '../src/scene-objects.js';
import { interchange, roadHeight, transportEdges, tunnelHeight, tunnelX } from '../src/transport-plan.js';
import { roadCurve } from '../src/urban-geometry.js';

const scene=new Scene();
const complex=createComplex(scene),city=createCity(scene,accessOpenings);
const space=createCameraSpace(complex,city,accessOpenings);
const v=(x,y,z)=>new Vector3(x,y,z);

test('supports the plaza approach and stops movement through the entrance facade and basin',()=>{
  const spawn=v(...groundSpawn);
  assert(!space.blocked(spawn));
  const entrance=space.travel(spawn,v(0,2,59.4),'walk');
  assert(entrance.z<60&&!space.blocked(entrance,.36));
  assert(space.travel(entrance,v(0,2,44),'walk').equals(entrance));
  assert(space.travel(spawn,v(0,2,95),'walk').equals(spawn));
  assert(space.route(entrance,v(0,36,67.6))?.length);
});

test('occupies the glass arch and towers while leaving the opening flyable',()=>{
  assert(space.blocked(v(-53,88,-9)));
  assert(space.blocked(v(0,111,-10)));
  assert(space.segment(v(0,80,84),v(0,80,-58)));
  assert(!space.segment(v(-80,88,-9),v(-26,88,-9)));
  assert(space.segment(v(-80,185,-9),v(-26,185,-9)));
});

test('connects the promenade to the city and keeps pedestrians on the modeled bank or pier',()=>{
  const x=-266,z=nearShore(x);
  assert(space.route(v(-108,184,487),v(x,1.56,z+7.9))?.length);
  const approach=space.travel(v(x,1.56,z+9),v(x,1.56,z-50),'walk');
  assert(approach.z>=z+.73);
  const pier=space.travel(v(0,1.56,-265),v(0,1.56,-305),'walk');
  assert(pier.z<-280&&pier.z>=nearShore(0)-21);
});

test('samples the entire drone route against architecture and city volumes',()=>{
  for(const route of Object.keys(cruiseRoutes))for(const position of [v(-108,184,487),v(-385,446,981)]){
    const path=cruisePath({position,target:v(0,48,18)},route);
    let previous=path.at(0).position;
    for(let i=1;i<=1800;i++){
      const current=path.at(i/1800).position;
      assert(space.segment(previous,current),`${route} collision near tour step ${i}: ${current.toArray()}`);
      previous=current;
    }
    assert(previous.distanceTo(position)<.001);
  }
});

test('walks through the tunnel, while the roof and the roadside wall remain solid',()=>{
  let point=v(tunnelX+7.15,1.535,47);
  for(let z=48;z<=370;z++)point=space.travel(point,v(point.x,point.y,z),'walk');
  assert.ok(point.z>=369,`walk stopped at ${point.toArray()}`);
  point=v(tunnelX+7.15,tunnelHeight(190)+1.68,190);
  assert.ok(space.travel(point,v(tunnelX+11,point.y,190),'walk').equals(point));
  assert.ok(space.blocked(v(tunnelX,-1,190)));
  assert.ok(space.route(point,v(0,135,150))?.length);
});

test('transport objects are registered and moving routes follow the continuous deck',()=>{
  const registry=sceneRegistry([city]);
  for(const edge of transportEdges)assert.equal(registry.records.get(edge.id)?.objectType,'CONTEXT_OBJECT');
  for(const route of city.userData.routeSpecs.filter(route=>route.network)){
    for(const side of route.oneway?[1]:[-1,1]){
      for(let distance=1;distance<route.to;distance+=.5){
        const a=route.pointAt(distance,route.lane,side),b=route.pointAt(distance-.5,route.lane,side);
        assert.ok(a.p.distanceTo(b.p)<.9,route.id+' '+distance);
        assert.ok(Math.abs(a.pitch)<.24);
      }
    }
  }
});

test('expressway crossing has two independent decks and connector decks stay in separate quadrants',()=>{
  const {x,z}=interchange;
  assert.ok(space.blocked(v(x,interchange.low-.5,z)));
  assert.ok(space.blocked(v(x,interchange.high-.5,z)));
  assert.ok(!space.blocked(v(x,interchange.low+4.5,z)));
  const ramps=transportEdges.filter(edge=>edge.interchange&&edge.junctions);
  assert.equal(ramps.filter(edge=>edge.type==='环形转向匝道').length,3);
  const pieces=ramps.map(edge=>{
    const line=roadCurve(edge.centerline);
    return Array.from({length:120},(_,i)=>line.getPointAt(i/119).setY(roadHeight(edge,i/119)));
  });
  for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++)for(const a of pieces[i])for(const b of pieces[j]){
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>(ramps[i].width+ramps[j].width)/2||Math.abs(a.y-b.y)>6);
  }
});

test('the theatre, garden, plaza, bridges and rotating wheel are local scene targets',()=>{
  const registry=sceneRegistry([city]);
  for(const id of [...civicSites.map(site=>site.id),'waterfront-wheel','city-bridge-0','city-bridge-1']){
    const record=registry.records.get(id);
    assert.equal(record?.objectType,'CONTEXT_OBJECT');
    assert(!record.bounds.isEmpty());
  }
  const theatre=civicSites.find(site=>site.type==='theatre');
  const ray=new Raycaster(v(theatre.x,40,theatre.z),v(0,-1,0));
  const hits=ray.intersectObjects(registry.targets,false).map(hit=>registry.resolve(hit)?.id);
  assert.equal(hits[0],theatre.id);
  const wheel=city.children.find(mesh=>mesh.userData.sceneObject?.id==='waterfront-wheel');
  const rotor=wheel.children.find(group=>group.isGroup&&Math.abs(group.position.x-wheelSite.x)<1);
  assert(rotor.children[0].layers.isEnabled(lakeLayer));
  const initial=rotor.rotation.z;
  city.userData.animateWater(19);
  assert.notEqual(rotor.rotation.z,initial);
  assert(city.userData.lake.isReflector);
});
