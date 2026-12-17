// Mesure précision / rappel des notes détectées par rapport au MIDI de référence.
import { readFileSync, existsSync } from 'node:fs';
import * as tm from '@tonejs/midi';
import { notesFrom } from '../src/transcribe.js';
const Midi = tm.Midi ?? tm.default.Midi;

export function score(det, ref, tol = 0.05) {
  const used = new Set();
  let hit = 0;
  for (const d of det) {
    let best = -1, bd = tol;
    ref.forEach((r, i) => { if (!used.has(i) && r.pitch === d.pitch && Math.abs(r.start - d.start) <= bd) { bd = Math.abs(r.start - d.start); best = i; } });
    if (best >= 0) { used.add(best); hit++; }
  }
  const p = hit / det.length, r = hit / ref.length;
  return { p, r, f: (2 * hit) / (det.length + ref.length), extra: det.length - hit, miss: ref.length - hit };
}

const cases = [
  ['alternance_reel', '/tmp/eval/alternance.bp.json', 'alternance'],
  ...['alternance', 'arpèges', 'contrechant', 'expressif', 'ternaire'].map((f) => [f, `/tmp/eval/${f}.bp.json`, f]),
];
// la sortie du réel et du synthétique ont le même nom de fichier : on distingue par l'ordre de calcul
export function load() {
  const out = [];
  for (const f of ['alternance', 'arpèges', 'contrechant', 'expressif', 'ternaire']) {
    const path = `/tmp/eval/${f}.bp.json`;
    if (!existsSync(path)) continue;
    const ref = [];
    new Midi(readFileSync(`/home/claude/spec/AtelierPiano/validation/${f}.mid`)).tracks.forEach((t) => t.notes.forEach((n) => ref.push({ start: n.time, pitch: n.midi })));
    out.push({ name: f, raw: JSON.parse(readFileSync(path)), ref });
  }
  return out;
}

if ((process.argv[1] || '').endsWith('score.mjs')) {
  const data = load();
  const configs = JSON.parse(process.argv[2] || '[{"onset":0.5,"frame":0.3,"minLen":11}]');
  for (const c of configs) {
    let tot = { hit: 0, det: 0, ref: 0 };
    const rows = data.map(({ name, raw, ref }) => {
      const det = notesFrom(raw, c);
      const s = score(det, ref);
      tot.det += det.length; tot.ref += ref.length; tot.hit += det.length - s.extra;
      return `${name}:${(s.f * 100).toFixed(0)}%(+${s.extra}/-${s.miss})`;
    });
    console.log(JSON.stringify(c), 'F1', ((2 * tot.hit) / (tot.det + tot.ref) * 100).toFixed(1), 'P', (tot.hit / tot.det * 100).toFixed(1), 'R', (tot.hit / tot.ref * 100).toFixed(1), rows.join(' '));
  }
}
