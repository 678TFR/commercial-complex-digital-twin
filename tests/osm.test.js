import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import layout from '../src/city-layout.generated.json' with { type:'json' };

const load=name=>JSON.parse(readFileSync(new URL('../public/data/'+name,import.meta.url),'utf8'));
const geo=load('jinji-reference.geojson');
const planar=load('jinji-local.json');
test('the actual OSM export preserves IDs, categories, and metre axis orientation',()=>{
  assert.equal(geo.features.length,1218);
  assert.deepEqual(geo.metadata.counts,{building:569,road:446,walking:169,water:15,green:10,park:9});
  assert.equal(planar.features.length,geo.features.length);
  const [lon,lat]=geo.metadata.originLonLat;
  for(const [i,feature] of geo.features.entries()){
    const to=planar.features[i];
    assert.equal(to.id,feature.id);
    assert.equal(to.geometry.type,feature.geometry.type);
    const [a,b]=feature.geometry.coordinates.flat(Infinity),[x,z]=to.geometry.coordinates.flat(Infinity);
    assert(Math.abs(x-(a-lon)*111319.4908*Math.cos(lat*Math.PI/180))<.011);
    assert(Math.abs(z-(lat-b)*111319.4908)<.011);
  }
  assert(geo.features.some(f=>f.geometry.type==='Polygon'&&f.geometry.coordinates.length>1));
  assert(geo.features.some(f=>f.properties.category==='building'&&f.properties.levels>0));
});
test('the downloadable ODbL derived layout matches the runtime copy',()=>{
  assert.deepEqual(load('jinji-fictional-layout.json'),layout);
  assert.equal(layout.source.license,geo.metadata.license);
  assert(layout.buildings.every(b=>!b.osmId));
});
