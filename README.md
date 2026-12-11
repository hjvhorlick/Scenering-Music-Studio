# Scenering Music Studio

## Phase 1: run the exact reference engine

On the ASUS, with Python and Node.js installed, run from the project checkout:

```sh
python feasibility/setup-engine.py
cd feasibility/.engine
npm ci
npm run dev
```

Open the localhost URL printed by Vite in Chrome or Edge. Save other work first, then click **Generate instrumental**. The test runs the pinned upstream worker unchanged, with a 10-second instrumental request, real status events, cancel, WAV playback and download. Setup stages the worker code, lockfile, and a 3.84 MB silence latent; the model weights are requested separately by the browser. The reference loader says ~8 GB, despite its README saying ~2 GB. This is the same reference pipeline, not ACE-Step XL or a substitute.

Record the last stage/error if it fails. If it returns audio, listen for coherence, record the load and generation timings and memory footprint, then release the engine and run again to assess stability and cache behavior. Repeat without releasing to measure a warm session. Do not test vocals yet. See [engine findings](feasibility/ENGINE-FINDINGS.md) for the pinned revisions and size evidence.

Optional no-download diagnostic: `python -m http.server 8000 --directory feasibility`, then open `http://localhost:8000`.

### Hosted build (maintainer only)

The **Build ACE-Step feasibility prototype** GitHub Actions workflow stages the pinned sources on a GitHub runner and uploads the static `dist` artifact. This is an alternative to building in Arena, whose outbound network cannot reach Hugging Face. It does not download weights or run inference. Serve the artifact over HTTPS at the origin root (the unmodified worker requests `/silence_latent.bin`); end users should receive only that URL, not setup commands. An artifact is not a deployment or a passing engine test.

### Optional same-origin Embed Tokens test

The reported download failure is at **Embed Tokens**. For a private feasibility build, after confirming hosting permissions, a maintainer can dispatch the workflow with `stage_embed_tokens` enabled. It downloads only the failing graph and its external data from the pinned ONNX revision, streams them to disk, verifies their sizes and SHA-256 against Hugging Face metadata, and serves them separately from the JavaScript bundle under `/model-assets/<revision>/`. The browser still requests them only on generation; the worker's cache logic and model configuration are unchanged. Other model files still use their upstream locations. The default build does not package weights, and no weight files belong in Git. A same-origin build must be hosted at the site root over HTTPS.

### Low-memory experiment (maintainer only)

Run the manual build with `stream_cache` enabled and `dit: fp16` to compare against an otherwise identical reference build. This streams the files handled by the pinned workers' `fetchBuffer` into a separate Cache Storage cache before reading the contiguous ONNX input buffer. It removes the application-level chunk array, stitching pass and cache-copy buffer on that path; actual browser memory savings are not yet measured. A full input buffer is still needed, three ORT-managed external data files bypass this cache, and sessions still coexist. This is not disk-backed inference or a reduction in download size. Known file lengths are checked, not cryptographic hashes. Quota/stream failures stop explicitly rather than silently retrying with the old buffering path. Compare cold and warm in separate browser profiles to avoid duplicating caches on the ASUS.

Before scheduling stage releases, establish a real FP16 WAV and capture peak memory for each load and execution stage. Then test a separate build with the same graphs and numerics: run the LM, preserve its codes, release it after the final consumer; materialize and retain only conditioning outputs through diffusion; release DiT before loading the VAE. Verify worker and ONNX session lifetimes, transfer/dispose tensors safely, and compare audio before declaring compatibility. Neither the experimental build nor stage release is approved on the ASUS.
