const button = document.querySelector('#check');
const output = document.querySelector('#out');
button.onclick = async () => {
  button.disabled = true;
  output.textContent = 'Checking…';
  const log = [new Date().toISOString(), navigator.userAgent, `Secure context: ${isSecureContext}`];
  try {
    if (!navigator.gpu) log.push('WebGPU API unavailable.');
    else {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) log.push('WebGPU API exposed, but no adapter returned.');
      else {
        const info = adapter.info;
        const details = [info?.vendor, info?.architecture, info?.device, info?.description].filter(Boolean);
        log.push(`Adapter: ${details.join(' / ') || 'not disclosed'}`, `Fallback: ${info?.isFallbackAdapter ?? 'unknown'}`, `shader-f16: ${adapter.features.has('shader-f16')}`);
        const device = await adapter.requestDevice();
        device.destroy();
        log.push('WebGPU device created and released. No inference tested.');
      }
    }
  } catch (error) { log.push(`WebGPU: ${error.name}: ${error.message}`); }
  try {
    const { quota, usage } = await navigator.storage.estimate();
    const headroom = Number.isFinite(quota) && Number.isFinite(usage) ? `${(Math.max(0, quota - usage) / 1e9).toFixed(2)} GB` : 'unknown';
    log.push(`Estimated storage headroom: ${headroom} (this origin only; not free disk space).`);
  } catch (error) { log.push(`Storage estimate unavailable: ${error.message}`); }
  output.textContent = log.join('\n');
  button.disabled = false;
};
