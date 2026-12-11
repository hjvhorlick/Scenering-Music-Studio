"""Stage the exact failing asset pair for a same-origin feasibility test."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

REPO = 'shreyask/ACE-Step-v1.5-ONNX'
REV = 'bdabfb5684fd70fcc76f98cbb51bb9ebc47ee342'
ENGINE = Path(__file__).resolve().parent / '.engine'
NAMES = ('text_embed_tokens_fp16.onnx', 'text_embed_tokens_fp16.onnx.data')

with urlopen(f'https://huggingface.co/api/models/{REPO}/tree/{REV}/onnx', timeout=60) as response:
    manifest = {item['path']: item for item in json.load(response)}

worker = ENGINE / 'src/worker.js'
source = worker.read_text(encoding='utf-8')
original = '`${ONNX_BASE}/${filename}`'
original_data = '`${ONNX_BASE}/${filename}.data`'
# The graph and non-URL external-data fetches use fetchBuffer. Leave the
# separate ONNX Runtime URL path and every other model stage unchanged.
for old, suffix in ((original, ''), (original_data, '.data')):
    needle = f'fetchBuffer({old},'
    if source.count(needle) != 1:
        raise SystemExit(f'Pinned worker layout changed: {needle}')
    local = f'`/model-assets/{REV}/${{filename}}{suffix}`'
    source = source.replace(needle, f'fetchBuffer(filename === "{NAMES[0]}" ? {local} : {old},')

for name in NAMES:
    path = f'onnx/{name}'
    item = manifest[path]
    expected = item['lfs']['oid']
    output = ENGINE / 'public' / 'model-assets' / REV / name
    output.parent.mkdir(parents=True, exist_ok=True)
    partial = output.with_suffix(output.suffix + '.part')
    digest = hashlib.sha256()
    size = 0
    try:
        with urlopen(f'https://huggingface.co/{REPO}/resolve/{REV}/{path}', timeout=120) as response, partial.open('wb') as file:
            for chunk in iter(lambda: response.read(1024 * 1024), b''):
                size += len(chunk)
                if size > item['size']:
                    raise ValueError('Download exceeded manifest size')
                digest.update(chunk)
                file.write(chunk)
        if size != item['size'] or digest.hexdigest() != expected:
            raise ValueError('Asset size or SHA-256 does not match pinned manifest')
        partial.replace(output)
        print(f'Verified {name}: {size} bytes', flush=True)
    finally:
        partial.unlink(missing_ok=True)

worker.write_text(source, encoding='utf-8')
