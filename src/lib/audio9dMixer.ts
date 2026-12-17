import type { ImmersiveAudioSettings } from "../types";

export const DEFAULT_IMMERSIVE_SETTINGS: ImmersiveAudioSettings = {
  binauralEnabled: false,
  binauralBeatHz: 6.0, // Theta 9D Breathwork & Deep Subconscious
  binauralCarrierHz: 200,
  binauralVolume: 0.14,

  frequencyEnabled: false,
  solfeggioHz: 528, // Love, Harmony & DNA Repair Resonance
  breathPulseMode: "slow-wave",
  frequencyVolume: 0.12,

  spatial9dEnabled: false,
  spatialSpeedSec: 10,
  spatialDepth: 0.75,

  spokenEnabled: false,
  spokenMode: "subliminal",
  spokenVoice: "en-US-AvaNeural - en-US (Female)",
  spokenRate: -12,
  spokenText:
    "I am calm, grounded, and breathing deeply. Every exhale releases tension and brings clarity, peace, and confidence.",
  spokenVolume: 0.18,
};

export function hasAnyImmersiveLayer(settings: ImmersiveAudioSettings): boolean {
  return (
    settings.binauralEnabled ||
    settings.frequencyEnabled ||
    settings.spatial9dEnabled ||
    (settings.spokenEnabled && Boolean(settings.spokenText.trim()))
  );
}

function createStereoRoomImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.6,
  decay = 2.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

function encodeWavStereo(buffer: AudioBuffer): Blob {
  const numChannels = 2;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;

  const byteLength = 44 + length * numChannels * 2;
  const wavBuffer = new ArrayBuffer(byteLength);
  const view = new DataView(wavBuffer);

  function writeStr(offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + length * numChannels * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, length * numChannels * 2, true);

  let pos = 44;
  for (let i = 0; i < length; i++) {
    const l = Math.max(-0.98, Math.min(0.98, left[i]));
    const r = Math.max(-0.98, Math.min(0.98, right[i]));
    view.setInt16(pos, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(pos + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    pos += 4;
  }

  return new Blob([wavBuffer], { type: "audio/wav" });
}

export async function renderImmersive9dMix(
  musicBlob: Blob,
  settings: ImmersiveAudioSettings,
  onProgress?: (stage: string) => void
): Promise<Blob> {
  if (!hasAnyImmersiveLayer(settings)) {
    return musicBlob;
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tempCtx = new AudioCtx();

  try {
    onProgress?.("Decoding music track for 9D spatial & frequency mix...");
    const musicArrayBuf = await musicBlob.arrayBuffer();
    const musicBuffer = await tempCtx.decodeAudioData(musicArrayBuf);

    let spokenBuffer: AudioBuffer | null = null;
    if (settings.spokenEnabled && settings.spokenText.trim()) {
      onProgress?.("Synthesizing spoken wording & subliminal voice layer...");
      const ttsRes = await fetch("/api/tts/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: settings.spokenText.trim(),
          voice: settings.spokenVoice,
          rate: settings.spokenRate,
          pitch: settings.spokenMode === "subliminal" ? -3 : -1,
        }),
      });
      if (!ttsRes.ok) {
        const errData = await ttsRes.json().catch(() => ({}));
        throw new Error(errData?.error || "Failed to generate spoken voice layer.");
      }
      const ttsBuf = await ttsRes.arrayBuffer();
      spokenBuffer = await tempCtx.decodeAudioData(ttsBuf);
    }

    onProgress?.("Mixing binaural beats, frequencies & 9D spatial sound...");
    const sampleRate = musicBuffer.sampleRate || 44100;
    const totalSamples = musicBuffer.length;
    const durationSec = musicBuffer.duration;
    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

    // Master limiter/compressor so stacked layers stay clean and warm
    const masterGain = offline.createGain();
    masterGain.gain.value = 0.92;
    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -8;
    compressor.knee.value = 12;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.2;
    masterGain.connect(compressor);
    compressor.connect(offline.destination);

    // 1. Music Bed (+ optional 9D spatial orbit & gentle room depth)
    const musicSource = offline.createBufferSource();
    musicSource.buffer = musicBuffer;

    const musicGain = offline.createGain();
    // Leave subtle headroom when frequencies or guided voice are active
    musicGain.gain.value =
      settings.spokenEnabled && settings.spokenMode === "guided" ? 0.78 : 0.88;

    musicSource.connect(musicGain);

    if (settings.spatial9dEnabled) {
      const panner = offline.createStereoPanner();
      const lfo = offline.createOscillator();
      const lfoDepth = offline.createGain();
      lfo.type = "sine";
      lfo.frequency.value = 1 / Math.max(3, settings.spatialSpeedSec);
      lfoDepth.gain.value = Math.min(0.85, Math.max(0.15, settings.spatialDepth * 0.75));
      lfo.connect(lfoDepth);
      lfoDepth.connect(panner.pan);
      lfo.start(0);

      // Wet 9D ambient room reverb return
      const convolver = offline.createConvolver();
      convolver.buffer = createStereoRoomImpulse(offline, 1.5, 2.8);
      const wetGain = offline.createGain();
      wetGain.gain.value = 0.18 * settings.spatialDepth;

      musicGain.connect(panner);
      panner.connect(masterGain);
      panner.connect(convolver);
      convolver.connect(wetGain);
      wetGain.connect(masterGain);
    } else {
      musicGain.connect(masterGain);
    }
    musicSource.start(0);

    // 2. True Stereo Binaural Beats (Left ear = carrierHz, Right ear = carrierHz + beatHz)
    if (settings.binauralEnabled) {
      const merger = offline.createChannelMerger(2);
      const leftOsc = offline.createOscillator();
      const rightOsc = offline.createOscillator();
      leftOsc.type = "sine";
      rightOsc.type = "sine";
      leftOsc.frequency.value = settings.binauralCarrierHz;
      rightOsc.frequency.value = settings.binauralCarrierHz + settings.binauralBeatHz;

      const binGain = offline.createGain();
      const targetGain = Math.min(0.32, Math.max(0.02, settings.binauralVolume * 0.55));
      binGain.gain.setValueAtTime(0.0001, 0);
      binGain.gain.linearRampToValueAtTime(targetGain, Math.min(1.5, durationSec * 0.15));
      binGain.gain.setValueAtTime(targetGain, Math.max(0, durationSec - 1.5));
      binGain.gain.linearRampToValueAtTime(0.0001, durationSec);

      leftOsc.connect(merger, 0, 0);
      rightOsc.connect(merger, 0, 1);
      merger.connect(binGain);
      binGain.connect(masterGain);

      leftOsc.start(0);
      rightOsc.start(0);
      leftOsc.stop(durationSec);
      rightOsc.stop(durationSec);
    }

    // 3. Healing / Solfeggio Harmonic Tone (+ optional breath cadence pulse)
    if (settings.frequencyEnabled) {
      const freqOsc = offline.createOscillator();
      freqOsc.type = "sine";
      freqOsc.frequency.value = settings.solfeggioHz;

      // Soft sub-harmonic octave warmth (-12 dB) so pure sine feels warm rather than piercing
      const subOsc = offline.createOscillator();
      subOsc.type = "sine";
      subOsc.frequency.value = settings.solfeggioHz * 0.5;
      const subGain = offline.createGain();
      subGain.gain.value = 0.25;

      const freqGain = offline.createGain();
      const baseFreqVol = Math.min(0.32, Math.max(0.02, settings.frequencyVolume * 0.45));
      freqGain.gain.setValueAtTime(0.0001, 0);
      freqGain.gain.linearRampToValueAtTime(baseFreqVol, Math.min(1.5, durationSec * 0.15));
      freqGain.gain.setValueAtTime(baseFreqVol, Math.max(0, durationSec - 1.5));
      freqGain.gain.linearRampToValueAtTime(0.0001, durationSec);

      if (settings.breathPulseMode !== "steady") {
        const pulseOsc = offline.createOscillator();
        const pulseDepth = offline.createGain();
        pulseOsc.type = "sine";
        // Slow wave: 6s cycle (~0.167 Hz); Circular breath: ~3.5s active cycle (~0.285 Hz)
        pulseOsc.frequency.value = settings.breathPulseMode === "circular-breath" ? 0.285 : 0.167;
        pulseDepth.gain.value = baseFreqVol * 0.45;
        pulseOsc.connect(pulseDepth);
        pulseDepth.connect(freqGain.gain);
        pulseOsc.start(0);
        pulseOsc.stop(durationSec);
      }

      freqOsc.connect(freqGain);
      subOsc.connect(subGain);
      subGain.connect(freqGain);
      freqGain.connect(masterGain);

      freqOsc.start(0);
      subOsc.start(0);
      freqOsc.stop(durationSec);
      subOsc.stop(durationSec);
    }

    // 4. Spoken Affirmations / Subliminal Wording / 9D Breathwork Guidance
    if (spokenBuffer) {
      const voiceBus = offline.createGain();
      const isSubliminal = settings.spokenMode === "subliminal";

      if (isSubliminal) {
        // Warm low-pass rolloff so subliminals sit gently beneath music without harsh sibilance
        const lpf = offline.createBiquadFilter();
        lpf.type = "lowpass";
        lpf.frequency.value = 2600;
        const hpf = offline.createBiquadFilter();
        hpf.type = "highpass";
        hpf.frequency.value = 140;
        voiceBus.gain.value = Math.min(0.45, Math.max(0.05, settings.spokenVolume));
        voiceBus.connect(hpf);
        hpf.connect(lpf);

        if (settings.spatial9dEnabled) {
          const voicePan = offline.createStereoPanner();
          const voiceLfo = offline.createOscillator();
          const voiceLfoGain = offline.createGain();
          voiceLfo.type = "sine";
          // Counter-orbiting gentle stereo drift
          voiceLfo.frequency.value = 1 / Math.max(4, settings.spatialSpeedSec * 1.2);
          voiceLfoGain.gain.value = 0.65;
          voiceLfo.connect(voiceLfoGain);
          voiceLfoGain.connect(voicePan.pan);
          voiceLfo.start(0);

          lpf.connect(voicePan);
          voicePan.connect(masterGain);
        } else {
          lpf.connect(masterGain);
        }
      } else {
        // Guided audible voice with subtle spatial stereo placement & gentle room reverb
        voiceBus.gain.value = Math.min(1.15, Math.max(0.35, settings.spokenVolume + 0.45));
        const voiceConvolver = offline.createConvolver();
        voiceConvolver.buffer = createStereoRoomImpulse(offline, 1.1, 3.0);
        const voiceWet = offline.createGain();
        voiceWet.gain.value = 0.16;

        if (settings.spatial9dEnabled) {
          const voicePan = offline.createStereoPanner();
          const voiceLfo = offline.createOscillator();
          const voiceLfoGain = offline.createGain();
          voiceLfo.type = "sine";
          voiceLfo.frequency.value = 1 / Math.max(5, settings.spatialSpeedSec * 1.35);
          voiceLfoGain.gain.value = 0.5;
          voiceLfo.connect(voiceLfoGain);
          voiceLfoGain.connect(voicePan.pan);
          voiceLfo.start(0);

          voiceBus.connect(voicePan);
          voicePan.connect(masterGain);
          voicePan.connect(voiceConvolver);
          voiceConvolver.connect(voiceWet);
          voiceWet.connect(masterGain);
        } else {
          voiceBus.connect(masterGain);
          voiceBus.connect(voiceConvolver);
          voiceConvolver.connect(voiceWet);
          voiceWet.connect(masterGain);
        }
      }

      // Schedule spoken buffer cleanly across the track duration with natural breathing gaps
      const clipLen = spokenBuffer.duration;
      const gapSec = isSubliminal ? 2.2 : 3.5;
      let cursor = isSubliminal ? 1.0 : 2.0;
      while (cursor + 1.5 < durationSec) {
        const src = offline.createBufferSource();
        src.buffer = spokenBuffer;
        src.connect(voiceBus);
        const playLen = Math.min(clipLen, Math.max(0.2, durationSec - cursor - 0.25));
        src.start(cursor, 0, playLen);
        cursor += clipLen + gapSec;
      }
    }

    const rendered = await offline.startRendering();
    return encodeWavStereo(rendered);
  } finally {
    await tempCtx.close().catch(() => {});
  }
}
