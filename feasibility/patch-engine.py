"""Apply same-origin Range proxy and staged low-RAM execution patches to staged .engine files."""
from pathlib import Path

ENGINE = Path(__file__).resolve().parent / '.engine'

VITE_CONFIG = """import { Readable } from 'node:stream'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const ONNX_BASE = 'https://huggingface.co/shreyask/ACE-Step-v1.5-ONNX/resolve/bdabfb5684fd70fcc76f98cbb51bb9ebc47ee342/onnx'

function hfOnnxProxy() {
  const handler = async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0]
    if (!reqPath || reqPath === '/') return next()
    const filename = reqPath.replace(/^\\/+/, '')
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.statusCode = 400
      res.end('Invalid asset name')
      return
    }

    const controller = new AbortController()
    res.on('close', () => {
      if (!res.writableEnded) controller.abort()
    })

    try {
      const headers = {}
      if (req.headers.range) headers.Range = req.headers.range
      const upstream = await fetch(`${ONNX_BASE}/${filename}`, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        signal: controller.signal,
      })

      res.statusCode = upstream.status
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
        const val = upstream.headers.get(h)
        if (val) res.setHeader(h, val)
      }
      if (!upstream.headers.get('accept-ranges')) {
        res.setHeader('accept-ranges', 'bytes')
      }

      if (req.method === 'HEAD' || !upstream.body) {
        res.end()
        return
      }

      const stream = Readable.fromWeb(upstream.body)
      stream.on('error', () => {
        if (!res.writableEnded) res.destroy()
      })
      stream.pipe(res)
    } catch (err) {
      if (err?.name === 'AbortError') return
      if (!res.headersSent) {
        res.statusCode = 502
        res.end(err?.message || 'Upstream fetch failed')
      } else if (!res.writableEnded) {
        res.destroy()
      }
    }
  }

  return {
    name: 'hf-onnx-proxy',
    configureServer(server) {
      server.middlewares.use('/hf-onnx', handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/hf-onnx', handler)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), hfOnnxProxy()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  optimizeDeps: {
    exclude: ['onnxruntime-web'],
  },
  worker: {
    format: 'es',
  },
})
"""

FETCH_HELPER = """async function fetchBuffer(url, label) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(url);

  if (url.startsWith("/model-assets/") || url.startsWith("/hf-onnx/")) {
    const probe = await fetch(url, { headers: { Range: "bytes=0-1" } });
    if (!probe.ok) throw new Error(`HTTP ${probe.status} probing ${label}`);
    const contentRange = probe.headers.get("content-range") || "";
    const match = contentRange.match(/\\/(\\d+)$/);
    const total = match ? parseInt(match[1], 10) : parseInt(probe.headers.get("content-length") || "0", 10);
    const probeBytes = new Uint8Array(await probe.arrayBuffer());

    if (cached) {
      const cachedBuf = await cached.arrayBuffer();
      if (total > 0 && cachedBuf.byteLength === total) {
        post("progress", { label, loaded: 1, total: 1, percent: 100 });
        return cachedBuf;
      }
      await cache.delete(url);
    }

    if (!(total > 0)) throw new Error(`Missing content size for ${label}`);
    let buffer;
    let isWasmMem = false;
    try {
      buffer = new Uint8Array(total);
    } catch (e) {
      if (e instanceof RangeError) {
        const pages = Math.ceil(total / 65536);
        const mem = new WebAssembly.Memory({ initial: pages, maximum: pages });
        buffer = new Uint8Array(mem.buffer, 0, total);
        isWasmMem = true;
      } else {
        throw e;
      }
    }

    let offset = 0;
    if (probe.status === 200 || probeBytes.byteLength === total) {
      if (probeBytes.byteLength !== total) {
        throw new Error(`Truncated ${label}: got ${probeBytes.byteLength} of ${total} bytes`);
      }
      buffer.set(probeBytes, 0);
      offset = total;
      post("progress", { label, loaded: offset, total, percent: 100 });
    } else {
      buffer.set(probeBytes, 0);
      offset = probeBytes.byteLength;
      post("progress", { label, loaded: offset, total, percent: (offset / total) * 100 });

      const CHUNK_SIZE = 16 * 1024 * 1024;
      while (offset < total) {
        const end = Math.min(offset + CHUNK_SIZE - 1, total - 1);
        const expectedLen = end - offset + 1;
        let chunk = null;
        let lastErr = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const res = await fetch(url, { headers: { Range: `bytes=${offset}-${end}` } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const candidate = new Uint8Array(await res.arrayBuffer());
            if (candidate.byteLength !== expectedLen) {
              throw new Error(`got ${candidate.byteLength} of ${expectedLen} bytes`);
            }
            chunk = candidate;
            break;
          } catch (err) {
            lastErr = err;
            await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
          }
        }
        if (!chunk) {
          throw new Error(`Failed ${label} chunk at ${offset}: ${lastErr?.message || "network error"}`);
        }
        buffer.set(chunk, offset);
        offset += chunk.byteLength;
        post("progress", { label, loaded: offset, total, percent: (offset / total) * 100 });
      }
    }

    if (!isWasmMem && total <= 512 * 1024 * 1024) {
      try {
        await cache.put(url, new Response(buffer.buffer.slice(0), {
          headers: { "Content-Type": "application/octet-stream" },
        }));
      } catch (_) {}
    }

    return isWasmMem ? buffer : buffer.buffer;
  }

  if (cached) {
    post("progress", { label, loaded: 1, total: 1, percent: 100 });
    return await cached.arrayBuffer();
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} fetching ${label}`);
  const total = parseInt(response.headers.get("content-length") || "0");
  const reader = response.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (total > 0) post("progress", { label, loaded, total, percent: (loaded / total) * 100 });
  }

  if (total > 0 && loaded !== total) {
    throw new Error(`Truncated ${label}: got ${loaded} of ${total} bytes`);
  }

  const buffer = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }

  try {
    await cache.put(url, new Response(buffer.buffer.slice(0), {
      headers: { "Content-Type": "application/octet-stream" },
    }));
  } catch (_) {}

  return buffer.buffer;
}"""


def replace_once(text: str, old: str, new: str, label: str) -> str:
    if old not in text:
        raise SystemExit(f'Expected block missing in {label}')
    return text.replace(old, new, 1)


def patch_engine() -> None:
    (ENGINE / 'vite.config.js').write_text(VITE_CONFIG, encoding='utf-8')

    # Patch lm-worker.js
    lm_path = ENGINE / 'src' / 'lm-worker.js'
    lm = lm_path.read_text(encoding='utf-8')
    lm = replace_once(
        lm,
        'const ONNX_BASE = `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/onnx`;',
        'const ONNX_BASE = "/hf-onnx";',
        'lm-worker.js ONNX_BASE',
    )
    old_lm_fetch_start = lm.index('async function fetchBuffer(url, label) {')
    old_lm_fetch_end = lm.index('\nfunction tensor(', old_lm_fetch_start)
    lm = lm[:old_lm_fetch_start] + FETCH_HELPER + '\n' + lm[old_lm_fetch_end:]
    lm = replace_once(
        lm,
        '''async function loadModel() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;

  post("status", { message: "Loading LM tokenizer..." });
  tokenizer = await AutoTokenizer.from_pretrained(LM_TOKENIZER_REPO);

  post("status", { message: "Loading LM graph..." });
  const graphBuf = await fetchBuffer(`${ONNX_BASE}/lm_kv_q4.onnx`, "LM graph");

  post("status", { message: "Loading LM weights (1.24 GB q4)..." });
  const weightsBuf = await fetchBuffer(`${ONNX_BASE}/lm_kv_q4.onnx.data`, "LM weights");

  post("status", { message: "Creating LM session..." });
  // Try WebGPU first (faster), fall back to WASM if unsupported ops
  try {
    session = await ort.InferenceSession.create(graphBuf, {
      executionProviders: ["webgpu"],
      externalData: [{ path: "lm_kv_q4.onnx.data", data: weightsBuf }],
    });
    post("status", { message: "LM on WebGPU" });
  } catch (err) {
    console.warn("LM WebGPU failed, falling back to WASM:", err.message);
    session = await ort.InferenceSession.create(graphBuf, {
      executionProviders: ["wasm"],
      externalData: [{ path: "lm_kv_q4.onnx.data", data: weightsBuf }],
    });
    post("status", { message: "LM on WASM (WebGPU unsupported)" });
  }

  post("status", { message: "LM ready" });
  post("loaded");
}''',
        '''async function loadModel(forceWasm = false) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;

  if (!tokenizer) {
    post("status", { message: "Loading LM tokenizer..." });
    tokenizer = await AutoTokenizer.from_pretrained(LM_TOKENIZER_REPO);
  }

  post("status", { message: "Loading LM graph..." });
  const graphBuf = await fetchBuffer(`${ONNX_BASE}/lm_kv_q4.onnx`, "LM graph");

  post("status", { message: "Loading LM weights (1.24 GB q4)..." });
  const weightsBuf = await fetchBuffer(`${ONNX_BASE}/lm_kv_q4.onnx.data`, "LM weights");

  post("status", { message: "Creating LM session..." });
  if (!forceWasm) {
    // Try WebGPU first (faster), fall back to WASM if unsupported ops
    try {
      session = await ort.InferenceSession.create(graphBuf, {
        executionProviders: ["webgpu"],
        externalData: [{ path: "lm_kv_q4.onnx.data", data: weightsBuf }],
      });
      post("status", { message: "LM on WebGPU" });
      post("status", { message: "LM ready" });
      post("loaded");
      return;
    } catch (err) {
      console.warn("LM WebGPU failed, falling back to WASM:", err.message);
    }
  }

  session = await ort.InferenceSession.create(graphBuf, {
    executionProviders: ["wasm"],
    externalData: [{ path: "lm_kv_q4.onnx.data", data: weightsBuf }],
  });
  post("status", { message: forceWasm ? "LM on WASM (WebGPU device lost fallback)" : "LM on WASM (WebGPU unsupported)" });
  post("status", { message: "LM ready" });
  post("loaded");
}''',
        'lm-worker.js loadModel',
    )
    lm = replace_once(
        lm,
        '''  // Prefill
  post("status", { message: `LM prefill (${promptIds.length} tokens)...` });
  const prefillIds = new BigInt64Array(promptIds.map(BigInt));
  const prefillMask = new BigInt64Array(promptIds.length).fill(1n);
  const prefillPos = new BigInt64Array(promptIds.map((_, i) => BigInt(i)));

  let outputs = await session.run({
    input_ids: tensor(prefillIds, [1, promptIds.length], "int64"),
    attention_mask: tensor(prefillMask, [1, promptIds.length], "int64"),
    position_ids: tensor(prefillPos, [1, promptIds.length], "int64"),
    ...createEmptyKV(),
  });
  let kv = extractKV(outputs);

  let lastLogits = outputs.logits.data.slice((promptIds.length - 1) * VOCAB_SIZE, promptIds.length * VOCAB_SIZE);
  let nextToken = sampleToken(lastLogits, allIds);
  allIds.push(nextToken);

  // Decode loop — exit early once we have enough audio codes
  let codesSoFar = 0;
  for (let step = 0; step < maxNewTokens - 1; step++) {
    if (nextToken === EOS_ID) break;
    if (codesSoFar >= numCodes5Hz) break;  // have enough codes, stop early
    if (step % 20 === 0) {
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);
      const tps = (step / Math.max(parseFloat(elapsed), 0.1)).toFixed(1);
      post("status", { message: `LM: ${step} tokens, ${codesSoFar}/${numCodes5Hz} codes (${tps} tok/s)` });
    }

    const seqLen = allIds.length;
    outputs = await session.run({
      input_ids: tensor(new BigInt64Array([BigInt(nextToken)]), [1, 1], "int64"),
      attention_mask: tensor(new BigInt64Array(seqLen).fill(1n), [1, seqLen], "int64"),
      position_ids: tensor(new BigInt64Array([BigInt(seqLen - 1)]), [1, 1], "int64"),
      ...kv,
    });
    kv = extractKV(outputs);
    lastLogits = outputs.logits.data.slice(0, VOCAB_SIZE);
    nextToken = sampleToken(lastLogits, allIds);
    allIds.push(nextToken);

    // Streaming decode — check if this token is an audio code
    const tokText = tokenizer.decode([nextToken], { skip_special_tokens: false });
    if (audioCodeTokenRegex.test(tokText)) codesSoFar++;
    audioCodeTokenRegex.lastIndex = 0;
  }''',
        '''  // Prefill
  post("status", { message: `LM prefill (${promptIds.length} tokens)...` });
  const runPrefill = async () => {
    const prefillIds = new BigInt64Array(promptIds.map(BigInt));
    const prefillMask = new BigInt64Array(promptIds.length).fill(1n);
    const prefillPos = new BigInt64Array(promptIds.map((_, i) => BigInt(i)));
    const emptyKv = createEmptyKV();
    try {
      return await session.run({
        input_ids: tensor(prefillIds, [1, promptIds.length], "int64"),
        attention_mask: tensor(prefillMask, [1, promptIds.length], "int64"),
        position_ids: tensor(prefillPos, [1, promptIds.length], "int64"),
        ...emptyKv,
      });
    } finally {
      for (const t of Object.values(emptyKv)) t.dispose?.();
    }
  };

  let outputs;
  try {
    outputs = await runPrefill();
  } catch (err) {
    const msg = err?.message || String(err);
    if (!/Device was lost|mapAsync|GPUBuffer|WebGPU/i.test(msg)) throw err;
    post("status", { message: "LM WebGPU device lost during prefill — switching LM to CPU (WASM)..." });
    try { await session?.release?.(); } catch (_) {}
    session = null;
    await loadModel(true);
    post("status", { message: `Retrying LM prefill on WASM (${promptIds.length} tokens)...` });
    outputs = await runPrefill();
  }
  let kv = extractKV(outputs);

  const logitsData = await outputs.logits.getData();
  let lastLogits = logitsData.slice((promptIds.length - 1) * VOCAB_SIZE, promptIds.length * VOCAB_SIZE);
  outputs.logits?.dispose?.();
  let nextToken = sampleToken(lastLogits, allIds);
  allIds.push(nextToken);

  // Decode loop — exit early once we have enough audio codes
  let codesSoFar = 0;
  for (let step = 0; step < maxNewTokens - 1; step++) {
    if (nextToken === EOS_ID) break;
    if (codesSoFar >= numCodes5Hz) break;  // have enough codes, stop early
    if (step % 20 === 0) {
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);
      const tps = (step / Math.max(parseFloat(elapsed), 0.1)).toFixed(1);
      post("status", { message: `LM: ${step} tokens, ${codesSoFar}/${numCodes5Hz} codes (${tps} tok/s)` });
    }

    const seqLen = allIds.length;
    const prevKv = kv;
    outputs = await session.run({
      input_ids: tensor(new BigInt64Array([BigInt(nextToken)]), [1, 1], "int64"),
      attention_mask: tensor(new BigInt64Array(seqLen).fill(1n), [1, seqLen], "int64"),
      position_ids: tensor(new BigInt64Array([BigInt(seqLen - 1)]), [1, 1], "int64"),
      ...prevKv,
    });
    kv = extractKV(outputs);
    for (const t of Object.values(prevKv)) t.dispose?.();
    const stepLogits = await outputs.logits.getData();
    lastLogits = stepLogits.slice(0, VOCAB_SIZE);
    outputs.logits?.dispose?.();
    nextToken = sampleToken(lastLogits, allIds);
    allIds.push(nextToken);

    // Streaming decode — check if this token is an audio code
    const tokText = tokenizer.decode([nextToken], { skip_special_tokens: false });
    if (audioCodeTokenRegex.test(tokText)) codesSoFar++;
    audioCodeTokenRegex.lastIndex = 0;
  }
  for (const t of Object.values(kv)) t.dispose?.();''',
        'lm-worker.js generate',
    )
    lm_path.write_text(lm, encoding='utf-8')

    # Patch worker.js while keeping stage-embed-tokens.py and select-dit.py needles intact
    w_path = ENGINE / 'src' / 'worker.js'
    w = w_path.read_text(encoding='utf-8')
    w = replace_once(
        w,
        'const ONNX_BASE = `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/onnx`;',
        'const ONNX_BASE = "/hf-onnx";',
        'worker.js ONNX_BASE',
    )

    old_w_fetch_start = w.index('async function fetchBuffer(url, label) {')
    old_w_fetch_end = w.index('\nasync function loadSession(', old_w_fetch_start)
    w = w[:old_w_fetch_start] + FETCH_HELPER + '\n' + w[old_w_fetch_end:]

    w = replace_once(
        w,
        '''async function loadSession(name, filename, useUrlData = false, providers = ["webgpu"]) {
  post("status", { message: `Loading ${name}...` });
  try {
    const modelBuffer = await fetchBuffer(`${ONNX_BASE}/${filename}`, `${name} graph`);
    if (useUrlData) {
      return await ort.InferenceSession.create(modelBuffer, {
        executionProviders: providers,
        externalData: [{ path: `${filename}.data`, data: `${ONNX_BASE}/${filename}.data` }],
      });
    }
    const weightsBuffer = await fetchBuffer(`${ONNX_BASE}/${filename}.data`, `${name} weights`);
    return await ort.InferenceSession.create(modelBuffer, {
      executionProviders: providers,
      externalData: [{ path: `${filename}.data`, data: weightsBuffer }],
    });
  } catch (err) {
    throw new Error(`Failed loading ${name}: ${err.message}`);
  }
}''',
        '''async function loadSession(name, filename, _useUrlData = false, providers = ["webgpu"]) {
  post("status", { message: `Loading ${name}...` });
  try {
    const modelBuffer = await fetchBuffer(`${ONNX_BASE}/${filename}`, `${name} graph`);
    const weightsBuffer = await fetchBuffer(`${ONNX_BASE}/${filename}.data`, `${name} weights`);
    post("status", { message: `Initializing ${name} session...` });
    return await ort.InferenceSession.create(modelBuffer, {
      executionProviders: providers,
      externalData: [{ path: `${filename}.data`, data: weightsBuffer }],
    });
  } catch (err) {
    throw new Error(`Failed loading ${name}: ${err.message}`);
  }
}''',
        'worker.js loadSession',
    )

    w = replace_once(
        w,
        '''function loadLMWorker() {
  return new Promise((resolve, reject) => {
    if (!lmWorker) lmWorker = spawnLMWorker();
    const onMsg = (e) => {
      if (e.data.type === "loaded") {
        lmWorker.removeEventListener("message", onMsg);
        lmLoaded = true;
        resolve();
      } else if (e.data.type === "error") {
        lmWorker.removeEventListener("message", onMsg);
        reject(new Error(e.data.message));
      }
    };
    lmWorker.addEventListener("message", onMsg);
    lmWorker.postMessage({ type: "load" });
  });
}

function generateAudioCodesViaLM({ caption, lyrics, duration, numLatentFrames }) {
  return new Promise((resolve, reject) => {
    const onMsg = (e) => {
      if (e.data.type === "audio_codes") {
        lmWorker.removeEventListener("message", onMsg);
        resolve(e.data);
      } else if (e.data.type === "error") {
        lmWorker.removeEventListener("message", onMsg);
        reject(new Error(e.data.message));
      }
    };
    lmWorker.addEventListener("message", onMsg);
    lmWorker.postMessage({ type: "generate", caption, lyrics, duration, numLatentFrames });
  });
}

async function loadModels() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
  ort.env.wasm.proxy = false;

  console.log(`[models] ONNX revision ${MODEL_REVISION}`);
  post("status", { message: `Using ONNX revision ${MODEL_REVISION.slice(0, 7)}` });

  post("status", { message: "Spawning LM worker..." });
  // Kick off LM loading in parallel with main-worker model loads
  const lmLoadPromise = loadLMWorker();

  post("status", { message: "Loading text tokenizer..." });
  textTokenizer = await AutoTokenizer.from_pretrained(TEXT_TOKENIZER_REPO);

  sessions.embedTokens = await loadSession("Embed Tokens", "text_embed_tokens_fp16.onnx");
  sessions.detokenizer = await loadSession("Detokenizer", "detokenizer.onnx");
  // VAE on WASM — WebGPU produces constant output past ~1.5s for conv1d upsample chain
  sessions.vaeDecoder = await loadSession("VAE Decoder (CPU)", "vae_decoder_fp16.onnx", false, ["wasm"]);
  sessions.textEncoder = await loadSession("Text Encoder", "text_encoder_fp16.onnx", true);
  // FP32 condition_encoder — q4v2 had max_diff=13.92 vs PyTorch with real inputs,
  // degrading conditioning so badly that DiT output was garbled. FP32 is 2.4GB via URL.
  sessions.conditionEncoder = await loadSession("Condition Encoder (fp32)", "condition_encoder.onnx", true);
  // DEBUG: dit_decoder_fp16_v2 is the quality baseline (max_diff=0.021 per step).
  // dit_cached trades quality for speed (max_diff=0.074). Reverting while we diagnose
  // the ONNX-vs-MLX spectral gap — compounded drift over 8 steps matters here.
  sessions.ditDecoder = await loadSession("DiT Decoder (uncached)", "dit_decoder_fp16_v2.onnx", true);

  post("status", { message: "Loading auxiliary data..." });
  const [cbBuf, scBuf, powBuf, pobBuf, silBuf] = await Promise.all([
    fetchBuffer(`${ONNX_BASE}/fsq_codebooks.bin`, "codebooks"),
    fetchBuffer(`${ONNX_BASE}/fsq_scales.bin`, "scales"),
    fetchBuffer(`${ONNX_BASE}/fsq_project_out_weight.bin`, "proj_out_w"),
    fetchBuffer(`${ONNX_BASE}/fsq_project_out_bias.bin`, "proj_out_b"),
    fetchBuffer("/silence_latent.bin", "silence latent"),
  ]);
  fsqCodebooks = new Float32Array(cbBuf);
  fsqScales = new Float32Array(scBuf);
  fsqProjectOutW = new Float32Array(powBuf);
  fsqProjectOutB = new Float32Array(pobBuf);
  silenceLatent = new Float32Array(silBuf);

  post("status", { message: "Waiting for LM worker..." });
  await lmLoadPromise;

  post("status", { message: "All models loaded!" });
  post("loaded");
}''',
        '''function loadLMWorker() {
  return new Promise((resolve, reject) => {
    if (!lmWorker) lmWorker = spawnLMWorker();
    const cleanup = () => {
      lmWorker?.removeEventListener("message", onMsg);
      lmWorker?.removeEventListener("error", onErr);
      lmWorker?.removeEventListener("messageerror", onMsgErr);
    };
    const onMsg = (e) => {
      if (e.data.type === "loaded") {
        cleanup();
        lmLoaded = true;
        resolve();
      } else if (e.data.type === "error") {
        cleanup();
        reject(new Error(e.data.message));
      }
    };
    const onErr = (e) => {
      cleanup();
      reject(new Error(e.message || "LM worker crashed"));
    };
    const onMsgErr = () => {
      cleanup();
      reject(new Error("Could not read LM worker message"));
    };
    lmWorker.addEventListener("message", onMsg);
    lmWorker.addEventListener("error", onErr);
    lmWorker.addEventListener("messageerror", onMsgErr);
    lmWorker.postMessage({ type: "load" });
  });
}

function generateAudioCodesViaLM({ caption, lyrics, duration, numLatentFrames }) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      lmWorker?.removeEventListener("message", onMsg);
      lmWorker?.removeEventListener("error", onErr);
      lmWorker?.removeEventListener("messageerror", onMsgErr);
    };
    const onMsg = (e) => {
      if (e.data.type === "audio_codes") {
        cleanup();
        resolve(e.data);
      } else if (e.data.type === "error") {
        cleanup();
        reject(new Error(e.data.message));
      }
    };
    const onErr = (e) => {
      cleanup();
      reject(new Error(e.message || "LM worker crashed during generation"));
    };
    const onMsgErr = () => {
      cleanup();
      reject(new Error("Could not read LM worker message"));
    };
    lmWorker.addEventListener("message", onMsg);
    lmWorker.addEventListener("error", onErr);
    lmWorker.addEventListener("messageerror", onMsgErr);
    lmWorker.postMessage({ type: "generate", caption, lyrics, duration, numLatentFrames });
  });
}

function releaseLMWorker() {
  if (lmWorker) {
    lmWorker.terminate();
    lmWorker = null;
  }
  lmLoaded = false;
}

async function loadModels() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.simd = true;
  ort.env.wasm.proxy = false;

  console.log(`[models] ONNX revision ${MODEL_REVISION}`);
  post("status", { message: `Using ONNX revision ${MODEL_REVISION.slice(0, 7)} (staged low-RAM mode)` });

  post("status", { message: "Loading text tokenizer..." });
  textTokenizer = await AutoTokenizer.from_pretrained(TEXT_TOKENIZER_REPO);

  post("status", { message: "Loading auxiliary data (5.4 MB)..." });
  const [cbBuf, scBuf, powBuf, pobBuf, silBuf] = await Promise.all([
    fetchBuffer(`${ONNX_BASE}/fsq_codebooks.bin`, "codebooks"),
    fetchBuffer(`${ONNX_BASE}/fsq_scales.bin`, "scales"),
    fetchBuffer(`${ONNX_BASE}/fsq_project_out_weight.bin`, "proj_out_w"),
    fetchBuffer(`${ONNX_BASE}/fsq_project_out_bias.bin`, "proj_out_b"),
    fetchBuffer("/silence_latent.bin", "silence latent"),
  ]);
  fsqCodebooks = new Float32Array(cbBuf);
  fsqScales = new Float32Array(scBuf);
  fsqProjectOutW = new Float32Array(powBuf);
  fsqProjectOutB = new Float32Array(pobBuf);
  silenceLatent = new Float32Array(silBuf);

  post("status", { message: "Tokenizer & auxiliary data ready. Models will load stage-by-stage." });
  post("loaded");
}''',
        'worker.js loadModels',
    )

    old_gen_start = w.index('async function generateLMHints(')
    old_gen_end = w.index('\nfunction measureAudio(', old_gen_start)
    new_gen = '''async function copyTensor(t) {
  const data = (await t.getData()).slice();
  const dims = [...t.dims];
  const type = t.type;
  t.dispose?.();
  return { data, dims, type };
}

async function generateLMHints(caption, lyrics, numLatentFrames, duration) {
  post("status", { message: "[1/7] Loading 5Hz LM (1.24 GB q4)..." });
  await loadLMWorker();
  let codes, elapsed, tokenCount;
  try {
    ({ codes, elapsed, tokenCount } = await generateAudioCodesViaLM({ caption, lyrics, duration, numLatentFrames }));
    post("status", { message: `[1/7] LM generated ${codes.length} codes from ${tokenCount} tokens in ${elapsed}s` });
  } finally {
    releaseLMWorker();
  }

  if (codes.length === 0) {
    console.warn("[lm] No audio codes generated, returning silence");
    return new Float32Array(numLatentFrames * LATENT_CHANNELS);
  }

  const numCodes5Hz = codes.length;
  post("status", { message: "FSQ codebook lookup..." });
  const lmHints5Hz = fsqLookup(codes, 1, numCodes5Hz);
  tensorStats("lm_hints_5hz", lmHints5Hz);

  post("status", { message: "[2/7] Loading Detokenizer (420 MB)..." });
  const detokSession = await loadSession("Detokenizer", "detokenizer.onnx");
  let lmHints25HzRaw;
  try {
    post("status", { message: "[2/7] Detokenizing 5Hz → 25Hz..." });
    const detokResult = await detokSession.run({
      quantized: tensor(lmHints5Hz, [1, numCodes5Hz, HIDDEN_SIZE]),
    });
    lmHints25HzRaw = (await detokResult.lm_hints_25hz.getData()).slice();
    detokResult.lm_hints_25hz?.dispose?.();
  } finally {
    await detokSession.release?.();
  }
  const rawLen = lmHints25HzRaw.length / LATENT_CHANNELS;
  tensorStats("lm_hints_25hz_raw", lmHints25HzRaw);

  const lmHints25Hz = new Float32Array(numLatentFrames * LATENT_CHANNELS);
  if (rawLen >= numLatentFrames) {
    lmHints25Hz.set(lmHints25HzRaw.slice(0, numLatentFrames * LATENT_CHANNELS));
  } else {
    lmHints25Hz.set(lmHints25HzRaw);
    const lastFrameStart = (rawLen - 1) * LATENT_CHANNELS;
    const lastFrame = lmHints25HzRaw.slice(lastFrameStart, lastFrameStart + LATENT_CHANNELS);
    for (let t = rawLen; t < numLatentFrames; t++) {
      lmHints25Hz.set(lastFrame, t * LATENT_CHANNELS);
    }
    console.log(`[hints] padded ${rawLen} → ${numLatentFrames} frames with last-frame replication`);
  }
  tensorStats("lm_hints_25hz_final", lmHints25Hz);
  return lmHints25Hz;
}

async function generateAudio({ caption, lyrics, duration, shift, numSteps = 8 }) {
  const totalStartTime = performance.now();
  const filenameStamp = Date.now();
  const batchSize = 1;
  const numLatentFrames = Math.round(duration * LATENT_RATE);
  const tSchedule = buildSchedule(numSteps, shift);
  const metas = `duration: ${duration}s`;

  const lmHints25Hz = await generateLMHints(caption, lyrics, numLatentFrames, duration);

  post("status", { message: "[3/7] Loading Embed Tokens (310 MB)..." });
  const lyricFullText = `# Languages\\nen\\n\\n# Lyric\\n${lyrics}`;
  const lyricEnc = textTokenizer(lyricFullText, { padding: "max_length", max_length: 2048, truncation: true });
  const lyricIdsRaw = lyricEnc.input_ids.data;
  const lyricIds = lyricIdsRaw instanceof BigInt64Array ? lyricIdsRaw : new BigInt64Array(Array.from(lyricIdsRaw, BigInt));
  const lyricMaskRaw = lyricEnc.attention_mask.data;
  const lyricMask = new Float32Array(lyricMaskRaw.length);
  for (let i = 0; i < lyricMaskRaw.length; i++) lyricMask[i] = Number(lyricMaskRaw[i]);

  let lyricEmbCopy;
  const embedSession = await loadSession("Embed Tokens", "text_embed_tokens_fp16.onnx");
  try {
    post("status", { message: "[3/7] Embedding lyrics..." });
    const lyricEmbRes = await embedSession.run({ input_ids: tensor(lyricIds, [1, 2048], "int64") });
    lyricEmbCopy = await copyTensor(lyricEmbRes.hidden_states);
  } finally {
    await embedSession.release?.();
  }

  post("status", { message: "[4/7] Loading Text Encoder (2.38 GB)..." });
  const sftPrompt = buildSFTPrompt(caption, metas);
  const textEnc = textTokenizer(sftPrompt, { padding: "max_length", max_length: 256, truncation: true });
  const textIdsRaw = textEnc.input_ids.data;
  const textIds = textIdsRaw instanceof BigInt64Array ? textIdsRaw : new BigInt64Array(Array.from(textIdsRaw, BigInt));
  const textMaskRaw = textEnc.attention_mask.data;
  const textMask = new Float32Array(textMaskRaw.length);
  for (let i = 0; i < textMaskRaw.length; i++) textMask[i] = Number(textMaskRaw[i]);

  let textHiddenCopy;
  const textSession = await loadSession("Text Encoder", "text_encoder_fp16.onnx", true);
  try {
    post("status", { message: "[4/7] Encoding text..." });
    const textHiddenRes = await textSession.run({ input_ids: tensor(textIds, [1, 256], "int64") });
    textHiddenCopy = await copyTensor(textHiddenRes.hidden_states);
  } finally {
    await textSession.release?.();
  }

  const silenceRef = silenceLatent.slice(0, 750 * LATENT_CHANNELS);
  const srcLatents = new Float32Array(numLatentFrames * LATENT_CHANNELS);
  const chunkMasks = new Float32Array(numLatentFrames * LATENT_CHANNELS).fill(1.0);
  const isCovers = new Float32Array([1.0]);

  post("status", { message: "[5/7] Loading Condition Encoder (2.43 GB)..." });
  let encoderHiddenCopy, contextLatentsCopy;
  const condSession = await loadSession("Condition Encoder (fp32)", "condition_encoder.onnx", true);
  try {
    post("status", { message: "[5/7] Running condition encoder..." });
    const condResult = await condSession.run({
      text_hidden_states: tensor(textHiddenCopy.data, textHiddenCopy.dims, textHiddenCopy.type),
      text_attention_mask: tensor(textMask, [1, 256]),
      lyric_hidden_states: tensor(lyricEmbCopy.data, lyricEmbCopy.dims, lyricEmbCopy.type),
      lyric_attention_mask: tensor(lyricMask, [1, 2048]),
      refer_audio_acoustic_hidden_states_packed: tensor(silenceRef, [1, 750, LATENT_CHANNELS]),
      refer_audio_order_mask: tensor(new BigInt64Array([0n]), [1], "int64"),
      src_latents: tensor(srcLatents, [1, numLatentFrames, LATENT_CHANNELS]),
      chunk_masks: tensor(chunkMasks, [1, numLatentFrames, LATENT_CHANNELS]),
      is_covers: tensor(isCovers, [1]),
      precomputed_lm_hints_25hz: tensor(lmHints25Hz, [1, numLatentFrames, LATENT_CHANNELS]),
    });
    encoderHiddenCopy = await copyTensor(condResult.encoder_hidden_states);
    contextLatentsCopy = await copyTensor(condResult.context_latents);
  } finally {
    await condSession.release?.();
    textHiddenCopy = null;
    lyricEmbCopy = null;
  }
  tensorStats("encoder_hidden_states", encoderHiddenCopy.data);
  tensorStats("context_latents", contextLatentsCopy.data);

  post("status", { message: "[6/7] Loading DiT Decoder..." });
  let xt = randn([batchSize, numLatentFrames, LATENT_CHANNELS]);
  const startTime = performance.now();
  const ditSession = await loadSession("DiT Decoder (uncached)", "dit_decoder_fp16_v2.onnx", true);
  try {
    const encoderHiddenStates = tensor(encoderHiddenCopy.data, encoderHiddenCopy.dims, encoderHiddenCopy.type);
    const contextLatentsTensor = tensor(contextLatentsCopy.data, contextLatentsCopy.dims, contextLatentsCopy.type);
    for (let step = 0; step < tSchedule.length; step++) {
      const tCurr = tSchedule[step];
      post("status", { message: `[6/7] Denoising step ${step + 1}/${tSchedule.length}...` });

      const timestepData = new Float32Array(batchSize).fill(tCurr);
      const result = await ditSession.run({
        hidden_states: tensor(xt, [batchSize, numLatentFrames, LATENT_CHANNELS]),
        timestep: tensor(timestepData, [batchSize]),
        encoder_hidden_states: encoderHiddenStates,
        context_latents: contextLatentsTensor,
      });

      const vt = await result.velocity.getData();
      if (step === tSchedule.length - 1) {
        for (let i = 0; i < xt.length; i++) xt[i] = xt[i] - vt[i] * tCurr;
      } else {
        const dt = tCurr - tSchedule[step + 1];
        for (let i = 0; i < xt.length; i++) xt[i] = xt[i] - vt[i] * dt;
      }
      result.velocity?.dispose?.();
    }
  } finally {
    await ditSession.release?.();
    encoderHiddenCopy = null;
    contextLatentsCopy = null;
  }

  const diffusionTime = ((performance.now() - startTime) / 1000).toFixed(2);
  tensorStats("final_latent", xt);

  post("status", { message: "[7/7] Loading VAE Decoder (169 MB, CPU)..." });
  const latentsForVae = new Float32Array(batchSize * LATENT_CHANNELS * numLatentFrames);
  for (let t = 0; t < numLatentFrames; t++) {
    for (let c = 0; c < LATENT_CHANNELS; c++) {
      latentsForVae[c * numLatentFrames + t] = xt[t * LATENT_CHANNELS + c];
    }
  }

  let waveform;
  const vaeSession = await loadSession("VAE Decoder (CPU)", "vae_decoder_fp16.onnx", false, ["wasm"]);
  try {
    post("status", { message: "[7/7] Decoding audio..." });
    const vaeResult = await vaeSession.run({
      latents: tensor(latentsForVae, [batchSize, LATENT_CHANNELS, numLatentFrames]),
    });
    waveform = (await vaeResult.waveform.getData()).slice();
    vaeResult.waveform?.dispose?.();
  } finally {
    await vaeSession.release?.();
  }

  tensorStats("waveform", waveform);
  masterWaveform(waveform, SAMPLE_RATE, 2);

  const wavBuffer = float32ToWav(waveform, SAMPLE_RATE, 2);
  const totalTime = ((performance.now() - totalStartTime) / 1000).toFixed(2);
  post("audio", { wavBuffer, duration, diffusionTime, totalTime, filenameStamp }, [wavBuffer]);
}'''
    w = w[:old_gen_start] + new_gen + '\n' + w[old_gen_end:]
    w_path.write_text(w, encoding='utf-8')


if __name__ == '__main__':
    patch_engine()
