// Estimation simple du tempo et du premier temps à partir des attaques (audio uniquement).
// C'est une hypothèse : l'utilisateur peut corriger le tempo et décaler le premier temps.

const FPS = 100;

export function estimateTempo(notes) {
  if (notes.length < 4) return { bpm: 120, phase: notes[0]?.start || 0 };
  const end = Math.max(...notes.map((n) => n.start)) + 1;
  const env = new Float32Array(Math.ceil(end * FPS) + 2);
  for (const n of notes) env[Math.round(n.start * FPS)] += 0.3 + n.velocity / 127;
  // Lissage léger pour tolérer le jeu humain.
  const sm = new Float32Array(env.length);
  for (let i = 0; i < env.length; i++) {
    sm[i] = 0.25 * (env[i - 1] || 0) + 0.5 * env[i] + 0.25 * (env[i + 1] || 0);
  }
  let best = { score: -1, bpm: 120 };
  for (let bpm = 60; bpm <= 200; bpm += 0.5) {
    const lag = (60 / bpm) * FPS;
    let s = 0;
    for (let i = 0; i + 2 * lag < sm.length; i++) {
      s += sm[i] * (interp(sm, i + lag) + 0.5 * interp(sm, i + 2 * lag));
    }
    // Préférence douce autour de 100-130 BPM, comme un musicien qui compte à la noire.
    s *= Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.6) ** 2);
    if (s > best.score) best = { score: s, bpm };
  }
  const lag = (60 / best.bpm) * FPS;
  let phase = { score: -1, p: 0 };
  for (let p = 0; p < lag; p++) {
    let s = 0;
    for (let k = p; k < sm.length; k += lag) s += interp(sm, k) + 0.4 * interp(sm, k + lag / 2);
    if (s > phase.score) phase = { score: s, p };
  }
  // Premier temps : le premier battement de la grille qui précède la première attaque.
  const first = Math.min(...notes.map((n) => n.start));
  let t = phase.p / FPS;
  const period = 60 / best.bpm;
  t -= Math.ceil((t - first) / period) * period;
  if (t < first - period / 2) t += period;
  return { bpm: best.bpm, phase: Math.max(0, +t.toFixed(3)) };
}

function interp(a, x) {
  const i = Math.floor(x);
  const f = x - i;
  return (a[i] || 0) * (1 - f) + (a[i + 1] || 0) * f;
}

export function toQuarters(notes, bpm, phase) {
  const k = bpm / 60;
  return notes.map((n) => ({ ...n, q: (n.start - phase) * k, qEnd: (n.end - phase) * k }));
}
