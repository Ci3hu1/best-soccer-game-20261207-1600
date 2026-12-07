// DERBY SENJA — sound, generated in code with the Web Audio API: no
// files, no network. A kick thump, a referee's whistle, and a crowd
// swell made of filtered noise. Created lazily on the first user
// gesture (browsers block audio before that) and silent when muted.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  function kick() {
    tone(140, 0.09, 'sine', 0.5, 55);
  }
  function whistle(long) {
    tone(2350, long ? 0.55 : 0.16, 'square', 0.12);
    if (long) {
      setTimeout(() => tone(2350, 0.4, 'square', 0.12), 620);
    }
  }
  function cheer() {
    const ac = ensure();
    if (!ac || muted) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start();
    src.stop(t + 2.3);
  }

  return {
    kick,
    whistle,
    cheer,
    unlock() { ensure(); },
    setMuted(value) { muted = value; },
    get muted() { return muted; },
  };
}
