import { readFileSync } from 'node:fs';
import * as tm from '@tonejs/midi';
import { assignHands } from '/home/claude/web/src/hands.js';
const Midi = tm.Midi ?? tm.default.Midi;
for (const f of ['alternance', 'arpèges', 'contrechant', 'expressif', 'ternaire']) {
  const m = new Midi(readFileSync(`/home/claude/spec/AtelierPiano/validation/${f}.mid`));
  const tr = m.tracks.filter((t) => t.notes.length);
  const ns = [];
  tr.forEach((t, i) => t.notes.forEach((n) => ns.push({ start: n.time, end: n.time + n.duration, pitch: n.midi, truth: /gauche|left/i.test(t.name) || (!/droite|right/i.test(t.name) && i === 1) ? 'L' : 'R' })));
  const r = assignHands(ns);
  console.log(f, tr.map((t) => t.name), 'fixe Do4:', ns.filter((n) => (n.pitch < 60 ? 'L' : 'R') !== n.truth).length, 'suivi:', r.filter((n) => n.hand !== n.truth).length, '/', ns.length);
}
