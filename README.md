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
