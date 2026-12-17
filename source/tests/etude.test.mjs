// node --test : règles de l'export Étude sur un petit exemple construit à la main.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { study } from '../src/etude.js';

const n = (q, qEnd, pitch, hand, velocity = 80) => ({ q, qEnd, pitch, hand, velocity });

test('aucune note perdue, blocs séparés, grille par main', () => {
  const notes = [
    n(0, 1, 72, 'R'), n(1.02, 2, 72, 'R'), n(2.1, 2.6, 74, 'R'),
    n(0, 4, 48, 'L'), n(0.97, 1.5, 55, 'L'), n(1.27, 1.6, 52, 'L', 20),
  ];
  const r = study(notes);
  assert.deepEqual(r.counts, { R: { entree: 3, sortie: 3 }, L: { entree: 3, sortie: 3 } });
  for (const hand of ['R', 'L']) {
    const rows = r.notes.filter((x) => x.hand === hand);
    const starts = [...new Set(rows.map((x) => x.tick))].sort((a, b) => a - b);
    for (const x of rows) {
      const next = starts.find((s) => s > x.tick);
      if (next !== undefined) assert.ok(x.tick + x.dur < next);
    }
  }
  assert.ok(r.notes.filter((x) => x.hand === 'L').every((x) => x.tick % 480 === 0));
  assert.ok(r.notes.every((x) => x.velocity >= 45 && x.velocity <= 100));
});

test('répétition rapide : deux frappes restent deux frappes', () => {
  const r = study([n(0, 0.1, 60, 'R'), n(0.06, 0.2, 60, 'R')]);
  assert.equal(r.notes.length, 2);
  assert.notEqual(r.notes[0].tick, r.notes[1].tick);
  assert.ok(r.warnings.some((w) => w.includes('répétée')));
});

test('mesures vides retirées au début', () => {
  const r = study([n(8.5, 9, 60, 'R'), n(8, 9, 48, 'L')]);
  assert.equal(Math.min(...r.notes.map((x) => x.tick)), 0);
});
