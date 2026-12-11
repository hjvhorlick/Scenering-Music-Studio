# ACE-Step 1.5 WebGPU model size audit

## Scope and evidence

This is a source and repository-metadata audit, not a browser network capture or benchmark. Only this report is added for this audit; neither worker nor the model configuration is changed. References: [pinned Space source](https://huggingface.co/spaces/shreyask/ace-step-webgpu/tree/24b978898176d931a885fcebf6db11ad8aeffacf/_source/src), [pinned ONNX manifest](https://huggingface.co/api/models/shreyask/ACE-Step-v1.5-ONNX/tree/bdabfb5684fd70fcc76f98cbb51bb9ebc47ee342/onnx), [text tokenizer manifest](https://huggingface.co/api/models/Qwen/Qwen3-Embedding-0.6B/tree/main), and [LM tokenizer manifest](https://huggingface.co/api/models/ACE-Step/acestep-5Hz-lm-0.6B/tree/main). Tokenizer calls do not specify a revision; the sizes below are a snapshot. GB is decimal.

## Cold-session payload inventory

The model loader schedules these assets when the user starts the test. Each graph and external-data file is listed separately in the byte columns. A failed session may download only part of this list. These counts are payload sizes, not measured wire bytes.

| Asset | Graph/file bytes | `.data` bytes | Why it loads |
|---|---:|---:|---|
| `text_embed_tokens_fp16.onnx` | 2,208 | 310,618,112 | Embeds the lyric marker even for instrumentals |
| `detokenizer.onnx` | 311,271 | 420,085,760 | Converts LM code features to latent guidance |
| `vae_decoder_fp16.onnx` | 88,166 | 168,770,048 | Decodes the waveform; runs on WASM |
| `text_encoder_fp16.onnx` | 4,046,304 | 2,383,106,048 | Caption conditioning |
| `condition_encoder.onnx` | 807,778 | 2,433,449,984 | FP32 combined conditioning graph |
| `dit_decoder_fp16_v2.onnx` | 6,092,470 | 3,150,905,344 | Uncached turbo diffusion graph |
| `lm_kv_q4.onnx` | 1,504,214 | 1,242,023,552 | Separate 5 Hz LM worker; WebGPU, then WASM fallback |
| `fsq_codebooks.bin` | 1,536,000 | — | LM code lookup |
| `fsq_scales.bin` | 24 | — | LM lookup scaling |
| `fsq_project_out_weight.bin` | 49,152 | — | LM lookup projection |
| `fsq_project_out_bias.bin` | 8,192 | — | LM lookup projection |
| `/silence_latent.bin` | 3,840,000 | — | Reference conditioning; served by the app |
| Qwen `tokenizer.json` | 11,423,705 | — | Text tokenizer |
| Qwen `tokenizer_config.json` | 9,706 | — | Text tokenizer configuration |
| ACE-Step LM `tokenizer.json` | 24,321,939 | — | LM tokenizer |
| ACE-Step LM `tokenizer_config.json` | 14,072,925 | — | LM tokenizer configuration |
| **Model, auxiliary and tokenizer payload total** | **10,177,072,902 bytes combined (~10.18 GB)** | | |

The workers request tokenizers, not the separate repos’ `.safetensors` weights. Vite app JS/CSS, worker bundles and ONNX runtime binaries are additional, deployment-dependent downloads. The published reference [Space tree](https://huggingface.co/api/spaces/shreyask/ace-step-webgpu/tree/main?recursive=true) lists two asyncify WASM binaries (27,190,919 and 23,543,806 bytes), inventory only: the browser may not request both, and our custom build has different output hashes. A browser HAR is still needed to verify actual requests, redirects, repeats and payloads. This audited model total is neither the README’s ~2 GB nor the loader’s ~8 GB.

## Alternatives and duplication

| Not downloaded by baseline | Graph bytes + data bytes | Assessment |
|---|---:|---|
| `dit_decoder_q4.onnx` | 5,162,426 + 2,098,937,856 | Alternate DiT; larger than Q4v2 |
| `dit_decoder_q4v2.onnx` | 5,197,899 + 1,108,615,168 | Saves ~2.04 GB; first candidate to test |
| `condition_encoder_q4v2.onnx` | 833,204 + 346,941,440 | Saves ~2.09 GB, but worker documents max difference 13.92 vs PyTorch and garbled conditioning; reject as default |
| `text_encoder_q4.onnx` | 4,280,307 + 1,684,127,744 | Saves ~0.70 GB; compare conditioning and prompt adherence separately |
| `lm_0.6b_q4.onnx` | 4,689,484 + 1,123,864,576 | Smaller than the selected LM, but verify KV interface before considering; current worker expects past/present state for 28 layers |

A Q4 suffix is not a compatibility guarantee. Inspect graph interfaces, external-data paths, quantized operators, provider support and actual CPU/GPU placement before substitution. The FP32-named and FP16-named text encoder external data have identical manifest hashes; only the FP16-named URL is selected. Other FP32/FP16 checkpoints, cached DiT exports, standalone lyric/timbre/projector graphs, and other LM variants are not additional baseline loads. Conditioning is fused in the active path. `fsq_meta.json` and the round-tripped silence asset are not requested by the active worker. The app-origin Embed Tokens test, if enabled, changes the delivery URL only; the same bytes are needed and an existing cache for the upstream URL will not match the new URL.

## Can basic instrumentals omit the LM?

Not with the existing workers unchanged. `loadModels()` starts and awaits the LM unconditionally, and `generateAudio()` calls `generateLMHints()` even for `[instrumental]`. The condition encoder receives those hints and the worker forces `is_covers = 1`. A zero-code fallback uses zeros, but is not evidence that an LM-free path is valid or musical. An isolated experiment would require a supported no-guidance conditioning path, validating source latents/masks against the reference before listening tests. If that works, dropping LM graph/data, its tokenizer, the detokenizer and the four FSQ assets saves ~1.70 GB. Do not advertise lyric alignment, vocals, or equivalent prompt adherence in such a mode without independent tests. Short duration alone does not shrink any model files.

## Proposed test configurations

| Configuration | Cold model payload | Planning disk allowance* | Compatibility and quality |
|---|---:|---:|---|
| Reference | 10.18 GB | 13–15 GB | Current workers, unverified on ASUS |
| **First comparison: DiT Q4v2 only** | **8.13 GB** | **11–13 GB** | Same engine/features in intent. Requires graph selection change in an isolated build; output quality and provider compatibility unknown |
| Add text encoder Q4 | 7.44 GB | 10–12 GB | Smallest file-swap candidate worth an audio test; prompt adherence may decline |
| Above plus experimentally omit LM | 5.73 GB | 8–10 GB | Not compatible unchanged; instrumental-only acceptance target; musical structure and conditioning at risk |
| Add quantized condition encoder, LM retained / omitted | 5.35 / 3.64 GB | Not recommended | Arithmetic only; not a viable recommendation given documented garbling and unvalidated no-LM path |

*Planning free-space targets, not browser quotas or guarantees. They allow headroom for caches/runtime/temp data; browser quota or duplicate caches can require more. Keep comparison builds from retaining redundant caches when measuring a clean run, without deleting the owner's existing cache.

**RAM/GPU estimates:** no defensible peak estimate is available without profiling these graphs. The current loader retains download chunks, assembles a full contiguous buffer, and can make a full cache copy before session creation. For example, the 1.24 GB LM data alone can account for roughly 3.73 GB of transient JS buffers if all three copies coexist; this is a code-path example, not a measurement of physical RSS. The DiT Q4v2 weight file goes from 3.15 to 1.11 GB, but that is serialized weight size, not GPU allocation. ORT may stage, repack, dequantize or fall back; tensors, activations, GPU buffers and WASM heaps are additional. Integrated graphics share system RAM, so do not add a fictitious dedicated VRAM budget. Even the Q4 candidate still requests two separate ~2.4 GB files and multiple live sessions. Do not plan on reliable operation within this ASUS’s ~3.7 GB total RAM without measured evidence.

## Memory and cache work before adding features

- Download on Generate (already intended); load sessions just before their stages rather than holding all sessions. Test an LM-first sequence that retains compact codes/hints and releases its session/worker before heavyweight diffusion; load the CPU VAE last. This can reduce peak overlap, not cold payload. Recreating sessions costs time and may re-fetch if uncached.
- Avoid reading the entire response into chunk arrays and creating an extra cache copy if a bounded staging approach proves compatible with the pinned runtime. Profile staging separately from inference. Avoid WASM offload of the full pipeline on the ASUS: it competes for the same RAM and can be slower. The pinned VAE is already on WASM because its WebGPU path showed constant output past ~1.5 seconds.
- Dispose tensors and release ONNX sessions after their last consumer; terminate the LM and main workers after a low-memory run or cancellation. Confirm browser memory actually drops. A retained disk cache is independent of released RAM/GPU resources.
- Both workers cache `fetchBuffer` requests by URL in Cache Storage. The main worker passes three large `.data` paths as URLs to ORT (text, condition, DiT); those requests do **not** go through that explicit cache. Tokenizers use the runtime's own loading path. Cache writes can fail silently. Verify session-by-session reuse via a cold/warm HAR before promising it.

## Release gate

1. Resolve and identify the failing Embed Tokens download. The existing ASUS observation ends there, before inference. No model or config is approved, and no version has generated real audio in this audit.
2. Run the unchanged reference on a suitable browser first as a quality control. Then compare isolated DiT Q4v2 and DiT+text Q4 builds; check graph signatures, external data and provider placement on the way. Do not use the known-bad condition encoder as a shortcut.
3. On each candidate, generate several real 10-second WAVs with the same prompts (and seed if a test harness provides one). Validate duration, stereo playback, silence/clipping/artifacts, coherence, and prompt adherence by listening. Test cancellation in loading and inference, release/reload, and cold/warm cache reuse.
4. On the ASUS record actual request bytes, peak browser and GPU process memory, Windows available RAM and shared GPU memory, time by stage, exact failures and stability. Distinguish observed results from estimates. Do not approve a configuration until it produces playable audio repeatedly on the target.

## Comparison build and remaining evidence

The repository checkout contains a source-staging recipe, not the weights, installed dependencies, or staged workers. The lockfile and workers are retrieved from the pinned Space during the build. Consequently this checkout cannot prove the full resolved production dependency list, shipped runtime assets, or export signatures. Do not remove packages or alternate artifacts based on filename alone. In a successful staged build, record the lockfile dependency tree, the generated `dist` inventory, and the cold HAR; classify unmatched files as shipped-but-unrequested versus dev-only before considering removal. The current prototype exposes instrumentals only. A vocal path has not been tested and assets must not be marked vocal-only merely because their names refer to lyrics.

The workflow now has a manual `dit: q4v2` comparison option. It replaces only the DiT filename in the generated worker, preserving the pinned FP32 condition encoder, Q4 LM, stage order and cache behavior. Push builds and the default manual option remain FP16. Use separate HTTPS test origins or clean browser profiles for cold measurements and the same origin/profile for warm measurements. Keep delivery mode identical across both builds. The candidate remains an experiment even if bundling succeeds: external-data and ONNX input/output compatibility must be demonstrated by actual inference.

| Measurement | FP16 | DiT Q4v2 |
|---|---|---|
| Scheduled model payload (manifest sum, not a HAR) | 10,177,072,902 B | 8,133,888,155 B |
| Actual cold/warm bytes, including dependencies | Not measured | Not measured |
| Peak browser RAM and shared GPU memory | Not measured | Not measured |
| Timings, WAV playback and quality | No WAV; ASUS reported Embed Tokens network error | Not run |
| Cancellation and cache reuse | Not verified in real inference | Not verified |

For each real run record browser/version, hardware and free RAM, delivery mode, actual received bytes, stage at peak memory, load and generation seconds, and WAV duration, audible clipping, artifacts and coherence. Use several matched prompts; the upstream generation is stochastic, so a single clip is not a quality comparison. Cancel once during download and once during inference in separate runs; verify that the browser stops doing work and does not save a partial WAV. Relaunch on the same origin and verify network reuse after worker termination, not merely a repeat generation with models still resident. For stage-by-stage memory work, measure the unchanged build first, then test serialized execution separately so it is not confused with the DiT precision change.
