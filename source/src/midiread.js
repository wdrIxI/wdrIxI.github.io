// Lecture d'un MIDI fourni : notes en noires et en secondes, mains, pédale.
import * as tonemidi from '@tonejs/midi';
const Midi = tonemidi.Midi ?? tonemidi.default.Midi;

const handFromName = (name = '') => {
  const s = name.toLowerCase();
  if (/gauche|left/.test(s)) return 'L';
  if (/droite|right/.test(s)) return 'R';
  return null;
};

export function readMidi(bytes, split = 60) {
  const midi = new Midi(bytes);
  const ppq = midi.header.ppq;
  const sigs = midi.header.timeSignatures.map((t) => t.timeSignature.join('/'));
  const tracks = midi.tracks.filter((t) => t.notes.length);
  const warnings = [];
  let assign;
  if (tracks.length === 2) {
    // Même règle que le moteur Python : piste nommée « gauche », sinon la deuxième piste.
    const names = tracks.map((t) => handFromName(t.name));
    const firstLeft = names[0] === 'L' || names[1] === 'R';
    assign = (ti) => (ti === 0 ? (firstLeft ? 'L' : 'R') : firstLeft ? 'R' : 'L');
  } else {
    assign = null;
    warnings.push(
      `${tracks.length} piste(s) de notes : mains réparties par hauteur (sous ${noteName(split)} = main gauche).`,
    );
  }
  const notes = [];
  tracks.forEach((t, ti) => {
    const byName = handFromName(t.name);
    for (const n of t.notes) {
      notes.push({
        q: n.ticks / ppq,
        qEnd: (n.ticks + n.durationTicks) / ppq,
        start: n.time,
        end: n.time + n.duration,
        pitch: n.midi,
        velocity: Math.round(n.velocity * 127),
        hand: assign ? assign(ti) : byName || (n.midi < split ? 'L' : 'R'),
      });
    }
  });
  const pedal = [];
  tracks.forEach((t, ti) => {
    for (const c of t.controlChanges[64] || []) {
      pedal.push({
        q: c.ticks / ppq,
        time: c.time,
        value: Math.round(c.value * 127),
        hand: assign ? assign(ti) : 'R',
      });
    }
  });
  return {
    notes,
    pedal,
    warnings,
    meterOk: sigs.every((s) => s === '4/4'),
    meters: [...new Set(sigs)],
    bpm: midi.header.tempos[0]?.bpm || 120,
  };
}

const NAMES = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
export const noteName = (p) => `${NAMES[p % 12]}${Math.floor(p / 12) - 1}`;
