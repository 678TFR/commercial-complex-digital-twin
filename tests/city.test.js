import assert from 'node:assert/strict';
import { test } from 'node:test';
import layout from '../src/city-layout.generated.json' with { type:'json' };
import { bankRows, bridges, columns, citySeed, cityExtent, farBank, farShore, generateCityLayout, nearBank, nearShore, roadWidth } from '../src/city-layout.js';
import { cityPrototypes, footprints, sectionPlacement } from '../src/city-prototypes.js';

test('bundles the seeded five-kilometre layout with three city detail bands and seven building types',()=>{
  assert.deepEqual(generateCityLayout(),layout);
  assert.notDeepEqual(generateCityLayout(citySeed+1).buildings,layout.buildings);
  assert.deepEqual(new Set(layout.buildings.map(b=>b.type)),new Set(['office','residential','retail','street','hotel','civic','business']));
  assert.deepEqual(new Set(layout.buildings.map(b=>b.tier)),new Set(['district','skyline','horizon']));
  assert(cityExtent[2]-cityExtent[0]===5000);
  assert(layout.lots.some(lot=>lot.tier==='district'&&lot.park));
  assert.equal(Object.keys(cityPrototypes).length,18);
  assert.equal(new Set(layout.buildings.map(building=>building.prototype)).size,18);
  for(const spec of layout.buildings)for(const part of cityPrototypes[spec.prototype].sections){
    const placed=sectionPlacement(spec,part);
    for(const [x,z] of footprints[part.shape]){
      assert(Math.abs(placed.x+x*placed.w-spec.x)<=spec.w/2+.001);
      assert(Math.abs(placed.z+z*placed.d-spec.z)<=spec.d/2+.001);
    }
  }
});

test('shares bridge abutments between the reshaped shores and the retained crossings',()=>{
  for(const x of bridges){assert.equal(nearShore(x),nearBank);assert.equal(farShore(x),farBank);}
  for(let x=cityExtent[0];x<=cityExtent[2];x+=10)assert(nearShore(x)-farShore(x)>240);
  assert(layout.lots.some(lot=>lot.civic&&lot.park));
});

test('clusters most high-rise volume in the CBD and preserves the foreground corridor',()=>{
  const towers=layout.buildings.filter(building=>building.h>=180);
  const share=towers.filter(building=>building.zone==='cbd').length/towers.length;
  assert.ok(share>=.75&&share<=.85);
  assert.ok(layout.buildings.filter(({x,z})=>z>154&&z<455&&Math.abs(x+.34*(z-75))<86).every(b=>b.h<30));
});

test('keeps building footprints clear of the site, water, and the mapped streets',()=>{
  for(const {x,z,w,d,id} of layout.buildings){
    const [l,b,r,f]=[x-w/2,z-d/2,x+w/2,z+d/2];
    assert(r<=-196||l>=196||f<=-94||b>=154,`site lot ${id}`);
    assert(f<=farBank||b>=nearBank,`water lot ${id}`);
    for(const center of columns)assert(r<center-roadWidth('x',center)/2||l>center+roadWidth('x',center)/2,`vertical street ${id}`);
    for(const center of bankRows.flat())assert(f<center-roadWidth('z',center)/2||b>center+roadWidth('z',center)/2,`horizontal street ${id}`);
  }
});
