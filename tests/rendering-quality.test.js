import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cityPixelRatio } from '../src/rendering.js';

test('default city quality stays at native resolution under load and high presets supersample on 1x displays',()=>{
  assert.equal(cityPixelRatio('medium',1,.72),1);
  assert.equal(cityPixelRatio('medium',2,.72),1);
  assert.ok(cityPixelRatio('medium',1)>1);
  assert.ok(cityPixelRatio('high',1)>cityPixelRatio('medium',1));
  assert.ok(cityPixelRatio('ultra',1)>cityPixelRatio('high',1));
  assert.ok(cityPixelRatio('low',1)<1);
});
