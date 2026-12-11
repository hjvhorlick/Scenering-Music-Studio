"""Stage pinned upstream workers; no model weights are fetched by this script."""
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen
import shutil

ROOT = Path(__file__).resolve().parent
TARGET = ROOT / '.engine'
REV = '24b978898176d931a885fcebf6db11ad8aeffacf'
BASE = f'https://huggingface.co/spaces/shreyask/ace-step-webgpu/resolve/{REV}/_source/'
for name in ('package.json', 'package-lock.json', 'vite.config.js', 'src/worker.js',
             'src/lm-worker.js', 'public/silence_latent.bin'):
    path = TARGET / name
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        with urlopen(BASE + name, timeout=45) as response:
            data = response.read()
    except (URLError, TimeoutError) as error:
        raise SystemExit(f"Could not stage upstream asset {name} at {REV}: {error}") from error
    if not data or (name.endswith('.bin') and len(data) != 3840000):
        raise ValueError(f'Unexpected upstream asset: {name}')
    path.write_bytes(data)
import subprocess
import sys

for name in ('index.html', 'session.mjs'):
    shutil.copyfile(ROOT / 'prototype' / name, TARGET / name)
subprocess.check_call([sys.executable, str(ROOT / 'patch-engine.py')])
print('Ready: cd feasibility/.engine, then npm ci and npm run dev')
