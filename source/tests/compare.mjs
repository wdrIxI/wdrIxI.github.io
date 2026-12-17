// Compare le portage JS de study à la référence Python (V3 de Ditto) : mêmes notes au tick près.
import { readFileSync } from 'node:fs';
import { readMidi } from '../src/midiread.js';
import { study } from '../src/etude.js';
import tonemidi from '@tonejs/midi';
const { Midi } = tonemidi;
const [src, ref] = process.argv.slice(2);
const input = readMidi(readFileSync(src));
const res = study(input.notes, input.pedal, { ppq: new Midi(readFileSync(src)).header.ppq });
const refMidi = new Midi(readFileSync(ref));
const refNotes = [];
refMidi.tracks.forEach((t) => t.notes.forEach((n) => refNotes.push([/gauche/i.test(t.name) ? 'L' : 'R', n.ticks, n.durationTicks, n.midi, Math.round(n.velocity * 127)].join())));
const mine = res.notes.map((n) => [n.hand, n.tick, n.dur, n.pitch, n.velocity].join());
const a = new Set(refNotes), b = new Set(mine);
console.log('ref', refNotes.length, 'js', mine.length, 'communes', mine.filter((x) => a.has(x)).length);
console.log('manquantes', refNotes.filter((x) => !b.has(x)).slice(0, 5), 'en trop', mine.filter((x) => !a.has(x)).slice(0, 5));
console.log(res.counts, res.warnings);
