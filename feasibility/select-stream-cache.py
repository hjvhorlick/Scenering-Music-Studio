"""Patch generated workers only; keep the reference build untouched."""
from pathlib import Path
import json
import shutil

root = Path(__file__).resolve().parent
engine = root / '.engine'
sizes = {
    'text_embed_tokens_fp16.onnx': 2208, 'text_embed_tokens_fp16.onnx.data': 310618112,
    'detokenizer.onnx': 311271, 'detokenizer.onnx.data': 420085760,
    'vae_decoder_fp16.onnx': 88166, 'vae_decoder_fp16.onnx.data': 168770048,
    'text_encoder_fp16.onnx': 4046304, 'condition_encoder.onnx': 807778,
    'dit_decoder_fp16_v2.onnx': 6092470, 'dit_decoder_q4v2.onnx': 5197899,
    'lm_kv_q4.onnx': 1504214, 'lm_kv_q4.onnx.data': 1242023552,
    'fsq_codebooks.bin': 1536000, 'fsq_scales.bin': 24,
    'fsq_project_out_weight.bin': 49152, 'fsq_project_out_bias.bin': 8192,
    'silence_latent.bin': 3840000,
}
patches = {}
for name in ('worker.js', 'lm-worker.js'):
    path = engine / 'src' / name
    src = path.read_text(encoding='utf-8')
    signature = 'async function fetchBuffer(url, label) {'
    cache = 'const CACHE_NAME = "ace-step-onnx-v12";'
    if src.count(signature) != 1 or src.count(cache) != 1:
        raise SystemExit(f'Unexpected pinned source layout: {name}')
    start = src.index(signature)
    end = src.index('\n}', start) + 2
    src = src[:start] + f'''async function fetchBuffer(url, label) {{
  return readModelAsset(CACHE_NAME, url, label, post, {json.dumps(sizes)});
}}''' + src[end:]
    src = src.replace(cache, 'const CACHE_NAME = "scenering-stream-cache-v1";')
    patches[path] = 'import { readModelAsset } from "./stream-model-cache.mjs";\n' + src
shutil.copyfile(root / 'stream-model-cache.mjs', engine / 'src' / 'stream-model-cache.mjs')
for path, src in patches.items():
    path.write_text(src, encoding='utf-8')
index = engine / 'index.html'
html = index.read_text(encoding='utf-8').replace('</h1>', '</h1><p>Experimental disk-staging build. Uses a separate browser cache.</p>', 1)
index.write_text(html, encoding='utf-8')
