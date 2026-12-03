// Procedural sound with WebAudio (no samples): UI clicks, birds by day, crickets at night and a gentle generated
// music loop. Muted by default; the audio context starts on the first tap after unmuting (browser rule).
import { LIVE } from './config.js';

const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);
// a warm I - vi - IV - V - I - iii - IV - V progression in F (midi roots), with chord tones
const CHORDS = [[53, [0, 4, 7, 11]], [50, [0, 3, 7, 10]], [58, [0, 4, 7, 9]], [48, [0, 4, 7, 10]], [53, [0, 4, 7, 14]], [57, [0, 3, 7, 10]], [58, [0, 4, 7, 11]], [48, [0, 5, 7, 10]]];
const SCALE = [0, 2, 4, 7, 9]; // F major pentatonic offsets from F

export function createSound(cfg = LIVE.sound) {
  let ac = null, master, buses, timer = null, nextBeat = 0, beat = 0, birdAt = 0, cricketAt = 0, noise = null;
  const st = { muted: true, volume: cfg.master, music: true, ambient: true, night: 0, sunUp: 1, playing: false };
  const rnd = Math.random; // sound is not part of the deterministic game

  function init() {
    if (ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp).connect(ac.destination);
    buses = {};
    for (const k of ['ui', 'ambient', 'music']) { buses[k] = ac.createGain(); buses[k].gain.value = cfg[k]; buses[k].connect(master); }
    // a soft room for the music
    const delay = ac.createDelay(1); delay.delayTime.value = 60 / cfg.tempo * 0.75; const fb = ac.createGain(); fb.gain.value = 0.28; const wet = ac.createGain(); wet.gain.value = 0.22;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    buses.music.connect(delay); delay.connect(lp).connect(fb).connect(delay); lp.connect(wet).connect(master);
    const len = ac.sampleRate; noise = ac.createBuffer(1, len, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
    return true;
  }
  function apply() {
    if (!ac) return;
    const t = ac.currentTime;
    master.gain.setTargetAtTime(st.muted ? 0 : st.volume, t, 0.15);
    buses.music.gain.setTargetAtTime(st.music ? cfg.music : 0, t, 0.4);
    buses.ambient.gain.setTargetAtTime(st.ambient ? cfg.ambient : 0, t, 0.4);
    if (!st.muted && ac.state === 'suspended') ac.resume();
    if (!st.muted && !timer) { nextBeat = ac.currentTime + 0.1; timer = setInterval(tick, 90); }
    if (st.muted && timer) { clearInterval(timer); timer = null; }
  }

  function tone(bus, freq, at, dur, { type = 'sine', gain = 0.2, attack = 0.005, release = null, detune = 0, filter = null } = {}) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.setTargetAtTime(0, at + attack, release ?? dur / 3);
    let node = o.connect(g);
    if (filter) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; g.connect(f); node = f; } else node = g;
    node.connect(bus); o.start(at); o.stop(at + dur + 1.5);
    return o;
  }

  function musicBeat(at) {
    const spb = 60 / cfg.tempo, bar = Math.floor(beat / 4) % CHORDS.length, inBar = beat % 4;
    const [root, tones] = CHORDS[bar];
    if (inBar === 0) {
      for (const k of tones) for (const dt of [-6, 6]) tone(buses.music, NOTE(root + k), at, spb * 4, { type: 'triangle', gain: 0.035, attack: 0.6, release: spb * 1.6, detune: dt, filter: 1400 });
      tone(buses.music, NOTE(root - 12), at, spb * 2, { type: 'sine', gain: 0.12, attack: 0.02, release: spb * 0.9 });
    }
    if (inBar === 2) tone(buses.music, NOTE(root - 12 + 7), at, spb, { type: 'sine', gain: 0.08, release: spb * 0.6 });
    // a little plucked melody on the pentatonic scale, sparse and swinging
    for (const half of [0, 1]) {
      if (rnd() < (half ? 0.35 : 0.6)) {
        const oct = rnd() < 0.3 ? 84 : 72, n = 65 - 72 + oct + SCALE[Math.floor(rnd() * SCALE.length)];
        tone(buses.music, NOTE(n), at + half * spb * 0.56, 0.9, { type: 'sine', gain: 0.07, attack: 0.004, release: 0.28 });
        tone(buses.music, NOTE(n + 12), at + half * spb * 0.56, 0.4, { type: 'sine', gain: 0.012, attack: 0.004, release: 0.1 });
      }
    }
  }
  function bird(at) {
    const base = 2400 + rnd() * 1800, n = 2 + Math.floor(rnd() * 5), pan = ac.createStereoPanner(); pan.pan.value = rnd() * 1.6 - 0.8; pan.connect(buses.ambient);
    for (let i = 0; i < n; i++) {
      const t = at + i * (0.09 + rnd() * 0.05), o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.2 + rnd() * 0.5), t + 0.05); o.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.09);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(pan); o.start(t); o.stop(t + 0.12);
    }
  }
  function crickets(at) {
    const f = 4200 + rnd() * 600, pan = ac.createStereoPanner(); pan.pan.value = rnd() * 1.4 - 0.7; pan.connect(buses.ambient);
    for (let i = 0; i < 3; i++) {
      const t = at + i * 0.11, o = ac.createOscillator(), am = ac.createOscillator(), amg = ac.createGain(), g = ac.createGain();
      o.frequency.value = f; am.frequency.value = 45; amg.gain.value = 0.5; am.connect(amg).connect(g.gain);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.018, t + 0.01); g.gain.setTargetAtTime(0, t + 0.05, 0.02);
      o.connect(g).connect(pan); o.start(t); am.start(t); o.stop(t + 0.15); am.stop(t + 0.15);
    }
  }
  function tick() {
    if (!ac || st.muted) return;
    const now = ac.currentTime, spb = 60 / cfg.tempo;
    while (nextBeat < now + 0.3) { if (st.music && st.playing !== 'paused') musicBeat(nextBeat); nextBeat += spb; beat++; }
    if (st.ambient) {
      if (st.night < 0.5 && now > birdAt) { bird(now + 0.05); birdAt = now + 1.2 + rnd() * 4 * (1 + st.night * 4); }
      if (st.night > 0.5 && now > cricketAt) { crickets(now + 0.05); cricketAt = now + 0.5 + rnd() * 1.2; }
    }
  }

  return {
    get muted() { return st.muted; },
    /** Settings: { muted, volume, music, ambient }. */
    set(s) { Object.assign(st, { muted: s.muted ?? st.muted, volume: s.volume ?? st.volume, music: s.music ?? st.music, ambient: s.ambient ?? st.ambient }); if (!st.muted) init(); apply(); },
    /** Call from a user gesture to let the browser start audio. */
    unlock() { if (!st.muted && init()) { if (ac.state === 'suspended') ac.resume(); apply(); } },
    setDaylight(night, sunUp) { st.night = night; st.sunUp = sunUp; },
    click(kind = 'tap') {
      if (!ac || st.muted) return;
      const t = ac.currentTime;
      if (kind === 'tap') { tone(buses.ui, 880, t, 0.08, { type: 'sine', gain: 0.12, release: 0.03 }); tone(buses.ui, 1320, t + 0.02, 0.06, { type: 'sine', gain: 0.05, release: 0.02 }); }
      else if (kind === 'open') { tone(buses.ui, 523, t, 0.12, { gain: 0.1, release: 0.05 }); tone(buses.ui, 784, t + 0.05, 0.14, { gain: 0.1, release: 0.06 }); }
      else if (kind === 'pick') { tone(buses.ui, 660, t, 0.1, { type: 'triangle', gain: 0.1, release: 0.04 }); tone(buses.ui, 990, t + 0.06, 0.12, { type: 'triangle', gain: 0.08, release: 0.05 }); }
      else if (kind === 'money') { for (let i = 0; i < 3; i++) tone(buses.ui, [1046, 1318, 1568][i], t + i * 0.06, 0.2, { type: 'triangle', gain: 0.07, release: 0.08 }); }
      else if (kind === 'alert') { tone(buses.ui, 440, t, 0.18, { type: 'triangle', gain: 0.1, release: 0.07 }); tone(buses.ui, 349, t + 0.12, 0.22, { type: 'triangle', gain: 0.1, release: 0.08 }); }
    },
    suspend() { if (ac && ac.state === 'running') ac.suspend(); },
    resume() { if (ac && !st.muted) ac.resume(); },
    setPaused(p) { st.playing = p ? 'paused' : true; },
  };
}
