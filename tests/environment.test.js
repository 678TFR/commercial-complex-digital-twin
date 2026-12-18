import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWeather, weatherLabel } from '../src/weather-service.js';
import { adjustEnvironment, environmentState, incidentEnvironment, refreshWeather, weatherWind } from '../src/environment-state.js';
import { mapTraffic, roadRoutes, simulatedTraffic } from '../src/traffic-service.js';

const payload={current:{time:1765006500,temperature_2m:21,relative_humidity_2m:70,weather_code:61,wind_speed_10m:18,
  wind_direction_10m:180,precipitation:1,cloud_cover:75,interval:900},hourly:{time:[1765004400,1765008000],visibility:[14000,4500]}};
test('uses current-model time and nearest hourly visibility instead of browser time',()=>{
  const data=parseWeather(payload,1765009999999);
  assert.equal(data.observedAt,payload.current.time*1000);
  assert.equal(data.receivedAt,1765009999999);
  assert.equal(data.visibility,4500);
  assert.equal(weatherLabel(data.code),'降雨');
  assert.equal(parseWeather({...payload,hourly:{}}).visibility,null);
  assert.throws(()=>parseWeather({current:{time:0}}));
});
test('distinguishes offline simulation, successful refresh, and cached failure',async()=>{
  const fail=async()=>{throw new Error('offline');};
  await refreshWeather(fail);
  assert.equal(environmentState().weather.source,'simulated');
  await refreshWeather(async()=>parseWeather({...payload,current:{...payload.current,time:Date.now()/1000}}));
  assert.equal(environmentState().weather.source,'online');
  const current=environmentState().weather.data;
  await refreshWeather(fail);
  assert.equal(environmentState().weather.source,'cached');
  assert.equal(environmentState().weather.data,current);
  assert(environmentState().weather.error);
});
test('only an exact verified segment becomes online and indoor inputs remain independent',()=>{
  const base=simulatedTraffic('normal');
  const response={provider:'amap',observedAt:Date.now(),segments:[{id:'verified-1',name:'测试真值',direction:'东向',status:2,speed:23}]};
  assert.deepEqual(mapTraffic(response,base),base);
  const approved=[{...roadRoutes[0],real:{segmentId:'verified-1',name:'测试真值',direction:'东向'}},...roadRoutes.slice(1)];
  const result=mapTraffic(response,base,'online',approved);
  assert.equal(result[0].source,'online');
  assert(result.slice(1).every(r=>r.source==='simulated'));
  assert.equal(mapTraffic({...response,segments:[{...response.segments[0],direction:'西向'}]},base,'online',approved)[0].source,'simulated');
  adjustEnvironment({scenario:'normal'});const normal=incidentEnvironment().arrivalSeconds;
  adjustEnvironment({scenario:'rush'});assert(incidentEnvironment().arrivalSeconds>normal);
  assert.equal(weatherWind({wind:18,direction:0}).z,5);
});
