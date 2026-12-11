const $ = id => document.getElementById(id);
const LOG_KEY = 'scenering_phase1_log';
let worker, wav, ready = false, checking = false;
let history = [];
let activeProgress = '';

function saveLog(inProgress) {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify({
      inProgress,
      history: history.slice(-20),
      activeProgress,
      updatedAt: new Date().toISOString(),
    }));
  } catch (_) {}
}

function renderStatus() {
  const lines = [...history];
  if (activeProgress) lines.push(activeProgress);
  $('status').textContent = lines.length ? lines.join('\n') : 'No model loaded.';
}

const status = (text, { persist = true, inProgress = true } = {}) => {
  activeProgress = '';
  if (!history.length || history[history.length - 1] !== text) {
    history.push(text);
    if (history.length > 25) history = history.slice(-25);
  }
  renderStatus();
  if (persist) saveLog(inProgress);
};

const progress = (text) => {
  activeProgress = text;
  renderStatus();
  saveLog(true);
};

try {
  const saved = JSON.parse(localStorage.getItem(LOG_KEY) || 'null');
  if (saved?.inProgress && (saved.history?.length || saved.activeProgress)) {
    const lines = [
      'Previous run stopped before finishing (tab reloaded or out of memory). Last recorded progress:',
      ...(saved.history || []),
      ...(saved.activeProgress ? [saved.activeProgress] : []),
    ];
    $('status').textContent = lines.join('\n');
  }
} catch (_) {}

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
$('stop').onclick = () => { release(); status('Engine released. Completed downloads may remain cached.', { inProgress: false }); };
addEventListener('pagehide', () => { release(); clearAudio(); });
$('start').onclick = async () => {
  const caption = $('caption').value.trim();
  if (!caption) { status('Enter a music description.', { inProgress: false }); return; }
  $('start').disabled = true;
  clearAudio();
  history = [];
  activeProgress = '';
  const started = performance.now();
  let generating, loadSeconds = 0;
  const seconds = since => ((performance.now() - since) / 1000).toFixed(1);
  const fail = message => { release(); status(`${generating ? 'Generation' : 'Load/preflight'} failed: ${message}`, { inProgress: false }); };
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
        case 'progress': {
          if (data.total === 1) {
            status(`${data.label}: cached`);
          } else {
            const mbLoaded = (data.loaded / 1e6).toFixed(0);
            const mbTotal = (data.total / 1e6).toFixed(0);
            progress(`${data.label}: ${Math.round(data.percent)}% (${mbLoaded}/${mbTotal} MB)`);
          }
          break;
        }
        case 'loaded': ready = true; loadSeconds = seconds(started); generate(); break;
        case 'error': fail(data.message); break;
        case 'audio': {
          if (!(data.wavBuffer instanceof ArrayBuffer) || data.wavBuffer.byteLength <= 44) { fail('Worker did not return a WAV payload.'); break; }
          wav = URL.createObjectURL(new Blob([data.wavBuffer], { type: 'audio/wav' }));
          $('audio').src = wav;
          $('download').href = wav;
          $('result').hidden = false;
          status(`Audio received. Setup: ${loadSeconds ? `${loadSeconds}s` : 'ready'}. Generation: ${seconds(generating)}s. Play it to verify quality.`, { inProgress: false });
          $('start').disabled = false;
          break;
        }
      }
    };
  }
};
$('audio').onerror = () => status('The browser could not play the returned WAV.', { inProgress: false });
