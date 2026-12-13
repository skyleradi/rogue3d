// Sound is synthesised, never loaded: a few oscillators and a noise buffer cover
// the whole game, so the build ships no audio file and plays offline.
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  tone({ freq = 440, dur = 0.18, type = 'sine', gain = 0.5, slide = 0, delay = 0 }) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.2, gain = 0.4, lowpass = 1600, delay = 0 }) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  play(name) {
    switch (name) {
      case 'card':
        this.tone({ freq: 520, dur: 0.09, type: 'triangle', gain: 0.32, slide: 180 });
        break;
      case 'hit':
        this.noise({ dur: 0.18, gain: 0.5, lowpass: 900 });
        this.tone({ freq: 160, dur: 0.16, type: 'sawtooth', gain: 0.28, slide: -60 });
        break;
      case 'block':
        this.tone({ freq: 320, dur: 0.14, type: 'square', gain: 0.22, slide: 90 });
        break;
      case 'draw':
        this.tone({ freq: 720, dur: 0.06, type: 'sine', gain: 0.18, slide: 120 });
        break;
      case 'turn':
        this.tone({ freq: 300, dur: 0.3, type: 'sine', gain: 0.3, slide: 120 });
        this.tone({ freq: 450, dur: 0.3, type: 'sine', gain: 0.16, delay: 0.08 });
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.42, type: 'triangle', gain: 0.26, delay: i * 0.1 }));
        break;
      case 'defeat':
        [330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.6, type: 'sawtooth', gain: 0.24, delay: i * 0.16 }));
        break;
      case 'click':
        this.tone({ freq: 880, dur: 0.05, type: 'square', gain: 0.14 });
        break;
      case 'map':
        this.tone({ freq: 392, dur: 0.22, type: 'sine', gain: 0.2, slide: 160 });
        break;
      default:
        break;
    }
  }
}
