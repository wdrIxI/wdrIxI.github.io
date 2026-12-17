// Notes qui tombent sur un clavier (façon Synthesia) et son de piano échantillonné.
// Échantillons : Salamander Grand Piano, Alexander Holm, CC BY 3.0.

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const isBlack = (p) => [1, 3, 6, 8, 10].includes(p % 12);
const SAMPLE = { C: 0, Ds: 3, Fs: 6, A: 9 };

export class Player {
  constructor(canvas, onTime) {
    this.cv = canvas;
    this.cx = canvas.getContext('2d');
    this.onTime = onTime;
    this.notes = []; // { start, end, pitch, velocity, hand }
    this.pedal = []; // [début, fin] en secondes
    this.t = 0;
    this.playing = false;
    this.speed = 1;
    this.show = { L: true, R: true };
    this.names = true;
    this.sound = true;
    this.ac = null;
    this.buf = {};
    this.next = 0;
    new ResizeObserver(() => this.layout()).observe(canvas);
  }

  setNotes(notes, pedal = []) {
    this.notes = [...notes].sort((a, b) => a.start - b.start);
    this.pedal = pedal;
    this.duration = Math.max(1, ...this.notes.map((n) => n.end)) + 0.5;
    const ps = this.notes.map((n) => n.pitch);
    this.lo = Math.min(36, ...ps) - 1;
    this.hi = Math.max(84, ...ps) + 1;
    if (isBlack(this.lo)) this.lo--;
    if (isBlack(this.hi)) this.hi++;
    this.layout();
    this.seek(Math.min(this.t, this.duration));
  }

  layout() {
    const dpr = devicePixelRatio || 1;
    this.W = this.cv.clientWidth;
    this.H = this.cv.clientHeight;
    this.cv.width = this.W * dpr;
    this.cv.height = this.H * dpr;
    this.cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const whites = [];
    for (let p = this.lo; p <= this.hi; p++) if (!isBlack(p)) whites.push(p);
    const ww = this.W / whites.length;
    this.keys = [];
    let i = 0;
    for (let p = this.lo; p <= this.hi; p++) {
      if (!isBlack(p)) { this.keys[p] = { x: i * ww, w: ww, b: false }; i++; }
      else this.keys[p] = { x: i * ww - ww * 0.32, w: ww * 0.64, b: true };
    }
    this.draw();
  }

  color(n) {
    const b = isBlack(n.pitch);
    return n.hand === 'R' ? (b ? '#b9767f' : '#f6a8b0') : b ? '#4fa64f' : '#9ee49a';
  }

  draw() {
    if (!this.keys || !this.keys[this.lo] || !this.keys[this.hi]) return;
    const { cx, W, H } = this;
    const kh = Math.max(60, Math.min(130, H * 0.17));
    const top = H - kh;
    const pps = (H - kh) / 3.2;
    cx.fillStyle = '#dcefc4';
    cx.fillRect(0, 0, W, H);
    cx.strokeStyle = 'rgba(36,48,31,.25)';
    cx.setLineDash([6, 6]);
    for (let p = this.lo; p <= this.hi; p++) {
      if (p % 12 === 0) {
        const x = Math.round(this.keys[p].x) + 0.5;
        cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, top); cx.stroke();
      }
    }
    cx.setLineDash([]);
    const active = {};
    for (const n of this.notes) {
      if (!this.show[n.hand]) continue;
      if (n.end < this.t - 0.05 || n.start > this.t + top / pps) continue;
      if (n.start <= this.t && n.end > this.t) active[n.pitch] = n;
      const k = this.keys[n.pitch];
      if (!k) continue;
      const pad = k.b ? 1 : 3;
      const yb = top - (n.start - this.t) * pps;
      const yt = top - (n.end - this.t) * pps;
      const y = Math.max(-10, yt);
      const h = Math.min(yb, top) - y;
      if (h <= 0) continue;
      cx.fillStyle = this.color(n);
      cx.strokeStyle = '#24301f';
      cx.lineWidth = 2;
      cx.beginPath();
      cx.roundRect(k.x + pad, y, k.w - 2 * pad, h, Math.min(6, h / 2, (k.w - 2 * pad) / 2));
      cx.fill();
      cx.stroke();
      if (this.names && yb <= top + 2 && h > 14) {
        cx.font = `800 ${Math.max(11, Math.min(15, k.w * 0.62))}px system-ui,sans-serif`;
        cx.fillStyle = '#24301f';
        cx.textAlign = 'center';
        cx.textBaseline = 'bottom';
        cx.fillText(NAMES[n.pitch % 12], k.x + k.w / 2, Math.min(yb, top) - 3);
      }
    }
    cx.fillStyle = '#24301f';
    cx.fillRect(0, top - 4, W, 4);
    for (const black of [false, true]) {
      for (let p = this.lo; p <= this.hi; p++) {
        const k = this.keys[p];
        if (k.b !== black) continue;
        const h = k.b ? kh * 0.62 : kh;
        const a = active[p];
        cx.fillStyle = a ? this.color(a) : k.b ? '#1c1c1c' : '#fff';
        cx.fillRect(k.x, top, k.w, h);
        cx.strokeStyle = '#24301f';
        cx.lineWidth = 1;
        cx.strokeRect(k.x + 0.5, top, k.w - 1, h);
        if (!k.b && p % 12 === 0) {
          cx.font = '600 10px system-ui,sans-serif';
          cx.fillStyle = '#777';
          cx.textAlign = 'center';
          cx.textBaseline = 'bottom';
          cx.fillText(`C${p / 12 - 1}`, k.x + k.w / 2, H - 3);
        }
      }
    }
    this.onTime?.(this.t, this.duration);
  }

  seek(t) {
    this.t = Math.max(-1, Math.min(t, this.duration || 0));
    this.next = this.notes.findIndex((n) => n.start >= this.t);
    if (this.next < 0) this.next = this.notes.length;
    this.draw();
  }

  async loadSamples(onProgress) {
    const jobs = [];
    let done = 0;
    for (let o = 0; o <= 8; o++) {
      for (const [name, off] of Object.entries(SAMPLE)) {
        const midi = 12 * (o + 1) + off;
        if (midi < 21 || midi > 108) continue;
        jobs.push(
          fetch(`${import.meta.env.BASE_URL}audio/${name}${o}.mp3`)
            .then((r) => r.arrayBuffer())
            .then((b) => this.ac.decodeAudioData(b))
            .then((d) => { this.buf[midi] = d; onProgress?.(++done / 30); })
            .catch(() => {}),
        );
      }
    }
    await Promise.all(jobs);
  }

  release(t) {
    for (const [a, b] of this.pedal) if (a <= t && t < b) return b;
    return t;
  }

  tone(n) {
    if (!this.sound || !this.ac) return;
    let k = null;
    for (const s in this.buf) if (k === null || Math.abs(n.pitch - s) < Math.abs(n.pitch - k)) k = +s;
    if (k === null) return;
    if (!this.out) {
      this.out = this.ac.createDynamicsCompressor();
      this.out.connect(this.ac.destination);
    }
    const t0 = this.ac.currentTime;
    const len = Math.max(0.05, (this.release(n.end) - n.start) / this.speed);
    const src = this.ac.createBufferSource();
    const g = this.ac.createGain();
    const v = 0.15 + (n.velocity / 127) * 0.6;
    src.buffer = this.buf[k];
    src.playbackRate.value = 2 ** ((n.pitch - k) / 12);
    g.gain.setValueAtTime(v, t0);
    g.gain.setValueAtTime(v, t0 + len);
    g.gain.setTargetAtTime(0, t0 + len, 0.18);
    src.connect(g);
    g.connect(this.out);
    src.start(t0);
    src.stop(t0 + len + 2);
  }

  async play(onLoading) {
    if (!this.ac) {
      this.ac = new (window.AudioContext || window.webkitAudioContext)();
      await this.ac.resume();
      await this.loadSamples(onLoading);
    }
    await this.ac.resume();
    if (this.t >= this.duration) this.seek(-1);
    this.playing = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.playing) return;
      this.t += Math.min(0.1, (now - this.last) / 1000) * this.speed;
      this.last = now;
      while (this.next < this.notes.length && this.notes[this.next].start <= this.t) {
        const n = this.notes[this.next++];
        if (this.show[n.hand]) this.tone(n);
      }
      this.draw();
      if (this.t >= this.duration) { this.playing = false; this.onTime?.(this.t, this.duration, true); return; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  pause() { this.playing = false; }
}
