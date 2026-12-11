"""Select only the experimental DiT graph in generated, untracked worker code."""
from pathlib import Path

ENGINE = Path(__file__).resolve().parent / '.engine'
worker = ENGINE / 'src' / 'worker.js'
index = ENGINE / 'index.html'
reference = '"dit_decoder_fp16_v2.onnx"'
candidate = '"dit_decoder_q4v2.onnx"'
source = worker.read_text(encoding='utf-8')
html = index.read_text(encoding='utf-8')
label = 'ACE-Step 1.5 reference pipeline'
if source.count(reference) != 1 or candidate in source or html.count(label) != 1:
    raise SystemExit('Unexpected staged files: start from the pinned reference build')
worker.write_text(source.replace(reference, candidate), encoding='utf-8')
index.write_text(html.replace(label, 'ACE-Step 1.5 · experimental DiT Q4v2 (not approved)')
                 .replace('First run may download around 8 GB. Two required files alone total 5.58 GB.',
                          'Expected cold model payload: about 8.13 GB, plus browser runtime.'), encoding='utf-8')
