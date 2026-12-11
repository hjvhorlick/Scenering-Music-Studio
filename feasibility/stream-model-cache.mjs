// Experimental loader: write the response stream to disk-backed Cache Storage
// before materializing the contiguous buffer required by the reference worker.
export async function readModelAsset(cacheName, url, label, post, expectedSizes = {}) {
  const absolute = new URL(url, self.location.origin).href;
  const expected = expectedSizes[new URL(absolute).pathname.split('/').pop()];
  const cache = await caches.open(cacheName);
  const read = async response => {
    const buffer = await response.arrayBuffer();
    if (!buffer.byteLength || (expected !== undefined && buffer.byteLength !== expected)) {
      throw new Error(`${label}: expected ${expected ?? 'nonempty'} bytes, read ${buffer.byteLength}`);
    }
    return buffer;
  };
  const hit = await cache.match(absolute);
  if (hit && expected !== undefined && Number(hit.headers.get('content-length')) !== expected) {
    await cache.delete(absolute);
  } else if (hit) {
    const buffer = await read(hit);
    post('progress', { label, loaded: 1, total: 1, percent: 100 });
    return buffer;
  }
  let response;
  try {
    response = await fetch(absolute);
  } catch (error) {
    throw new Error(`${label}: network request failed (${absolute}): ${error.message}`);
  }
  if (response.status !== 200 || !response.body) throw new Error(`${label}: HTTP ${response.status} (${absolute})`);
  let loaded = 0;
  let lastUpdate = 0;
  const body = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      if (expected !== undefined && loaded > expected) throw new Error(`${label}: response exceeds ${expected} bytes`);
      const now = performance.now();
      if (now - lastUpdate >= 250) {
        lastUpdate = now;
        post('status', { message: `${label}: staging ${(loaded / 1e6).toFixed(1)} MB${expected === undefined ? '' : ` of ${(expected / 1e6).toFixed(1)} MB`}` });
      }
      controller.enqueue(chunk);
    },
    flush() {
      if (!loaded || (expected !== undefined && loaded !== expected)) throw new Error(`${label}: incomplete download (${loaded} bytes)`);
    },
  }));
  const headers = { 'Content-Type': 'application/octet-stream' };
  if (expected !== undefined) headers['Content-Length'] = String(expected);
  try {
    await cache.put(absolute, new Response(body, { headers }));
  } catch (error) {
    throw new Error(`${label}: could not stage ${absolute}: ${error.message}`);
  }
  const staged = await cache.match(absolute);
  if (!staged) throw new Error(`${label}: staged file unavailable`);
  return read(staged);
}
