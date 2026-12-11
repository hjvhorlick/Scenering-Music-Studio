const $ = id => document.getElementById(id);
let worker, wav, ready = false, checking = false;
const status = text => { $('status').textContent = text; };
function release() {
  worker?.terminate();
  worker = undefined;
  ready = false;
  $('start').disabled = checking;
  $('stop').disabled = true;
}
function clearAudio() {
  $('audio').removeAttribute('src');
  $('audio').load();
  $('download').removeAttribute('href');
  if (wav) URL.revokeObjectURL(wav);
  wav = undefined;
  $('result').hidden = true;
}
$('stop').onclick = () => { release(); status('Engine released. Completed downloads may remain cached.'); };
addEventListener('pagehide', () => { release(); clearAudio(); });
$('start').onclick = async () => {
  const caption = $('caption').value.trim();
  if (!caption) { status('Enter a music description.'); return; }
  $('start').disabled = true;
  clearAudio();
  const started = performance.now();
  let generating, loadSeconds = 0;
  const seconds = since => ((performance.now() - since) / 1000).toFixed(1);
  const fail = message => { release(); status(`${generating ? 'Generation' : 'Load/preflight'} failed: ${message}`); };
  const generate = () => {
    generating = performance.now();
    status('Starting instrumental generation…');
    worker.postMessage({ type: 'generate', caption, lyrics: '[instrumental]', duration: 10, shift: 3, numSteps: 8 });
  };
  try {
    if (ready) { attach(); generate(); return; }
    checking = true;
    status('Checking WebGPU…');
    if (!(await navigator.gpu?.requestAdapter())) throw new Error('No WebGPU adapter available.');
    checking = false;
    worker = new Worker(new URL('./src/worker.js', import.meta.url), { type: 'module' });
    $('stop').disabled = false;
    // These handlers belong to this attempt; replace them on a repeat run.
    attach();
    status('Starting model load…');
    worker.postMessage({ type: 'load' });
  } catch (error) { checking = false; fail(error.message); }

  function attach() {
    worker.onerror = event => fail(event.message || 'Worker crashed or could not start.');
    worker.onmessageerror = () => fail('Could not read a worker message.');
    worker.onmessage = ({ data }) => {
      switch (data.type) {
        case 'status': status(data.message); break;
        case 'progress': status(data.total === 1 ? `${data.label}: cached` : `${data.label}: ${Math.round(data.percent)}%`); break;
        case 'loaded': ready = true; loadSeconds = seconds(started); generate(); break;
        case 'error': fail(data.message); break;
        case 'audio': {
          if (!(data.wavBuffer instanceof ArrayBuffer) || data.wavBuffer.byteLength <= 44) { fail('Worker did not return a WAV payload.'); break; }
          wav = URL.createObjectURL(new Blob([data.wavBuffer], { type: 'audio/wav' }));
          $('audio').src = wav;
          $('download').href = wav;
          $('result').hidden = false;
          status(`Audio received. Model load: ${loadSeconds ? `${loadSeconds}s` : 'already loaded'}. Generation: ${seconds(generating)}s. Play it to verify quality.`);
          $('start').disabled = false;
          break;
        }
      }
    };
  }
};
$('audio').onerror = () => status('The browser could not play the returned WAV.');
