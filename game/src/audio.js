// Sound, synthesized live with WebAudio: an engine hum that follows speed, a
// filtered-noise skid, and a low thud for smashing obstacles. No audio files,
// no network. Everything starts on the first user gesture.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  /** Build the graph on the first gesture (browsers block audio before one). */
  function ensure() {
    if (context !== null) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 420;
      engineOsc.connect(lowpass);
      lowpass.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();

      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      // Deterministic hiss: a tiny linear generator, so the game never needs
      // the unseeded random source.
      let hiss = 123456789;
      for (let i = 0; i < noiseLength; i += 1) {
        hiss = (Math.imul(hiss, 1103515245) + 12345) | 0;
        data[i] = ((hiss >>> 8) % 65536) / 32768 - 1;
      }
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const bandpass = context.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 900;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(bandpass);
      bandpass.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
    } catch {
      context = null;
    }
  }

  /** Engine pitch and skid volume follow the player's car each frame. */
  function update(speed, drifting, racing) {
    if (context === null || muted) return;
    const now = context.currentTime;
    const target = racing ? 0.03 + Math.min(0.05, speed / 9000) : 0;
    engineGain.gain.setTargetAtTime(target, now, 0.08);
    engineOsc.frequency.setTargetAtTime(55 + speed * 0.32, now, 0.08);
    skidGain.gain.setTargetAtTime(drifting && speed > 150 ? 0.05 : 0, now, 0.05);
  }

  function thud() {
    if (context === null || muted) return;
    try {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, context.currentTime);
      osc.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.18);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.22, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + 0.22);
    } catch {
      // A missed thud is never worth crashing the game over.
    }
  }

  function beep(high) {
    if (context === null || muted) return;
    try {
      const osc = context.createOscillator();
      osc.type = 'square';
      osc.frequency.value = high ? 880 : 440;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.08, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + 0.13);
    } catch {
      // As above.
    }
  }

  return {
    ensure,
    update,
    thud,
    beep,
    toggleMute() {
      muted = !muted;
      if (muted && context !== null) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
