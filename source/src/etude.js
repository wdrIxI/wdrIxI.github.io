// Export Étude Synthesia : portage de synthesia.study (projet Atelier Piano, Python).
// Entrée : notes en noires (q), main 'R' ou 'L', pédale en noires.
// Sortie : notes en ticks à tempo fixe, deux pistes, blocs séparés.

import { meta, writeMidi } from './midiwrite.js';

export const PPQ = 960;
const TRIPLET = [1 / 3, 2 / 3, 1 / 6, 5 / 6];

const snap = (t, step) => Math.floor((t + Math.floor(step / 2)) / step) * step;

/**
 * notes : [{ q, qEnd, pitch, velocity, hand }]  (q en noires)
 * pedal : [{ q, value, hand }]
 * Renvoie { notes, pedal, warnings, counts, bars }.
 */
export function study(notes, pedal = [], { ppq = PPQ } = {}) {
  if (!notes.length) throw new Error('Aucune note à exporter.');
  const six = ppq / 4;
  const bar = 4 * ppq;
  const tick = (q) => Math.round(q * ppq);
  const shift = Math.floor(Math.min(...notes.map((n) => tick(n.q))) / bar) * bar;
  const warnings = [];
  const out = [];
  let unresolved = 0;
  let triplets = 0;
  for (const hand of ['R', 'L']) {
    const step = hand === 'L' ? 2 * six : six;
    const rows = notes
      .filter((n) => n.hand === hand)
      .map((n) => {
        const raw = tick(n.q) - shift;
        if (TRIPLET.some((x) => Math.abs((((n.q % 1) + 1) % 1) - x) < 0.02)) triplets++;
        return { n, raw, pos: snap(raw, step) };
      });
    // Une hauteur répétée revient sur la grille fine au lieu de disparaître.
    const count = (key) => rows.filter((r) => r.pos === key.pos && r.n.pitch === key.n.pitch).length;
    for (const r of rows) if (count(r) > 1) r.pos = snap(r.raw, six);
    // Toujours en collision : on garde la position exacte plutôt que de fusionner deux frappes.
    for (const r of rows) if (count(r) > 1) { r.pos = Math.max(0, r.raw); unresolved++; }
    const starts = [...new Set(rows.map((r) => r.pos))].sort((a, b) => a - b);
    for (const r of rows) {
      let j = 0;
      while (j < starts.length && starts[j] <= r.pos) j++;
      let d = Math.max(six, snap(tick(r.n.qEnd) - tick(r.n.q), Math.floor(six / 2)));
      if (j < starts.length) {
        const interval = starts[j] - r.pos;
        d = Math.min(d, interval - Math.min(six, Math.floor(interval / 2)));
      }
      out.push({
        tick: r.pos,
        dur: Math.max(1, d),
        pitch: r.n.pitch,
        velocity: Math.max(45, Math.min(100, Math.round(r.n.velocity))),
        hand,
      });
    }
  }
  const ped = pedal.map((p) => ({
    tick: snap(Math.max(0, tick(p.q) - shift), p.hand === 'L' ? 2 * six : six),
    value: p.value,
    hand: p.hand,
  }));
  if (triplets) warnings.push(`${triplets} attaque(s) en position de triolet recalée(s) sur la grille binaire.`);
  if (unresolved) warnings.push(`${unresolved} note(s) répétée(s) plus vite que la double croche, laissée(s) à leur place exacte.`);
  const counts = {
    R: { entree: notes.filter((n) => n.hand === 'R').length, sortie: out.filter((n) => n.hand === 'R').length },
    L: { entree: notes.filter((n) => n.hand === 'L').length, sortie: out.filter((n) => n.hand === 'L').length },
  };
  // Contrôle : aucun bloc ne touche le suivant dans la même main.
  for (const hand of ['R', 'L']) {
    const rows = out.filter((n) => n.hand === hand);
    const attacks = [...new Set(rows.map((n) => n.tick))].sort((a, b) => a - b);
    for (const n of rows) {
      const next = attacks.find((a) => a > n.tick);
      if (next !== undefined && n.tick + n.dur >= next) throw new Error('Deux blocs se touchent.');
    }
  }
  const end = Math.max(...out.map((n) => n.tick + n.dur), ...ped.map((p) => p.tick));
  return { notes: out, pedal: ped, warnings, counts, bars: Math.ceil(end / bar), ppq };
}

export function toMidiBytes(result, bpm = 130) {
  const { ppq } = result;
  const bar = 4 * ppq;
  const conductor = [meta.tempo(0, bpm), meta.timeSignature(0, 4, 4)];
  for (let b = 0; b < result.bars; b++) conductor.push(meta.marker(b * bar, `Mesure ${b + 1}`));
  const tracks = [conductor];
  [['R', 'Main droite', 0], ['L', 'Main gauche', 1]].forEach(([hand, name, channel]) => {
    const ev = [meta.name(0, name)];
    for (const n of result.notes.filter((x) => x.hand === hand)) {
      ev.push({ tick: n.tick, kind: 'on', channel, note: n.pitch, velocity: n.velocity });
      ev.push({ tick: n.tick + n.dur, kind: 'off', channel, note: n.pitch });
    }
    for (const p of result.pedal.filter((x) => x.hand === hand)) {
      ev.push({ tick: p.tick, kind: 'cc', channel, control: 64, value: p.value });
    }
    tracks.push(ev);
  });
  return writeMidi(ppq, tracks);
}
