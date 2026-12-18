import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { batch, box } from '../src/urban-geometry.js';
import { cityObject, markSceneObject, sceneRegistry, tiers } from '../src/scene-objects.js';

test('one ray resolves the exact city instance, while far instances stay decorative',()=>{
  const city=new Group(),material=new MeshBasicMaterial();
  const picks=[0,10,22].map((x,i)=>{
    const row=[x,2,0,3,4,3];
    row.sceneObject=cityObject('test-'+i,'测试楼 '+i,'办公楼',[x,0,0],{},i===2?tiers.background:tiers.city);
    return row;
  });
  const instances=batch(city,material,picks);
  const entry=new Group();city.add(entry);
  markSceneObject(entry,cityObject('entry-a','地铁 A 口','轨道交通',[30,0,0]));
  box(entry,material,30,1,0,3,2,3);
  const registry=sceneRegistry([city]);
  const pick=x=>new Raycaster(new Vector3(x,2,15),new Vector3(0,0,-1)).intersectObjects(registry.targets)[0];
  assert.equal(pick(10).object,instances);
  assert.equal(pick(10).instanceId,1);
  assert.equal(registry.resolve(pick(10)).id,'test-1');
  assert.equal(registry.resolve(pick(22)),null);
  assert.equal(registry.resolve(pick(30)).id,'entry-a');
  assert.equal(registry.records.get('complex').isCoreBuilding,true);
  assert.equal(registry.records.get('test-0').isCoreBuilding,false);
});
