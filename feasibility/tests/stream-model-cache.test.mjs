import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readModelAsset } from '../stream-model-cache.mjs';

test('stages, reuses, rejects truncated payloads and checks HTTP status', async () => {
  const files = new Map();
  let requests = 0;
  let response = () => new Response(new Uint8Array([1, 2, 3]));
  globalThis.self = { location: { origin: 'https://studio.example' } };
  globalThis.fetch = async () => { requests++; return response(); };
  globalThis.caches = { open: async () => ({
    match: async key => files.get(key)?.clone(),
    delete: async key => files.delete(key),
    put: async (key, value) => files.set(key, new Response(await value.arrayBuffer(), { headers: value.headers })),
  }) };
  const read = name => readModelAsset('cache', `/${name}`, name, () => {}, { 'good.bin': 3, 'short.bin': 4 });
  assert.deepEqual([...new Uint8Array(await read('good.bin'))], [1, 2, 3]);
  assert.equal((await read('good.bin')).byteLength, 3);
  assert.equal(requests, 1);
  await assert.rejects(read('short.bin'), /incomplete download/);
  assert.equal(files.has('https://studio.example/short.bin'), false);
  response = () => new Response('missing', { status: 404 });
  await assert.rejects(read('missing.bin'), /HTTP 404/);
});
