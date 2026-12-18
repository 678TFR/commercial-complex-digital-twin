import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../public/assets/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('data/night-assets.json', root), 'utf8'));

test('the City asset manifest points to complete, redistributable local payloads', async () => {
  assert.deepEqual(manifest.failures, []);
  await Promise.all(manifest.entries.map(async entry => {
    assert.equal(entry.license, 'CC0-1.0', entry.id);
    assert.ok(entry.author && entry.page.startsWith('https://'), entry.id);
    for (const file of entry.files) {
      const payload = await readFile(new URL(file.path, root));
      assert.equal(payload.length, file.bytes, file.path);
      assert.equal(createHash('sha256').update(payload).digest('hex'), file.sha256, file.path);
      if (!file.path.endsWith('.glb')) continue;
      assert.equal(payload.toString('ascii', 0, 4), 'glTF');
      assert.equal(payload.readUInt32LE(8), payload.length);
      const document = JSON.parse(payload.toString('utf8', 20, 20 + payload.readUInt32LE(12)));
      assert.ok([...document.buffers, ...(document.images ?? [])].every(resource => !resource.uri), file.path);
      if (entry.author === 'tevy' && document.images?.length) {
        assert.ok(document.extensionsUsed.includes('EXT_meshopt_compression'), file.path);
        assert.ok(document.extensionsUsed.includes('KHR_texture_basisu'), file.path);
      }
    }
  }));
});
