import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseObject, cityOverview, inspectCore, interiorZones } from '../src/drilldown-state.js';
import { cityObject, coreObjects, tiers, objectTypes } from '../src/scene-objects.js';
import { sceneDevices } from '../src/safety-data.js';

test('a contextual selection clears core permissions and interior identifiers',()=>{
  const core=chooseObject(cityOverview,coreObjects[0]);
  const interior=inspectCore(core,{level:'L4',regionId:'shopping',floor:'1F',zone:'dining-west',device:'IC-D1'});
  assert.equal(interior.activeScene,'interior');
  assert.equal(interior.selectedDeviceId,'IC-D1');
  const building=cityObject('office','示例写字楼','办公',[10,0,10]);
  const exterior=chooseObject(interior,building);
  assert.equal(building.objectType,objectTypes.city);
  assert.deepEqual(exterior,{...cityOverview,activeScene:'context',selectedObjectId:'office'});
  assert.equal(inspectCore(exterior,{level:'L3',regionId:'shopping'}),exterior);
  const background=cityObject('far','天际线','办公',[900,0,900],{},tiers.background);
  assert.equal(chooseObject(exterior,background),exterior);
});

test('local scenes use existing equipment identifiers at their assigned region',()=>{
  const devices=new Map(sceneDevices.map(device=>[device.id,device]));
  assert.equal(new Set(interiorZones.map(zone=>zone.id)).size,interiorZones.length);
  for(const zone of interiorZones){
    for(const id of zone.devices)assert.equal(devices.get(id)?.region,zone.region,zone.id+' / '+id);
  }
});
