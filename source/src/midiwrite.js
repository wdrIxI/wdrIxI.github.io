// Écriture d'un fichier MIDI de type 1. Les événements sont donnés en ticks absolus.

function vlq(n) {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}

const text = (s) => [...new TextEncoder().encode(s)];

// Ordre au même tick : fins de notes, contrôleurs et méta, puis débuts de notes.
const ORDER = { off: 0, meta: 1, cc: 1, on: 2 };

function encodeTrack(events) {
  const sorted = events
    .map((e, i) => ({ ...e, i }))
    .sort((a, b) => a.tick - b.tick || ORDER[a.kind] - ORDER[b.kind] || a.i - b.i);
  const bytes = [];
  let last = 0;
  for (const e of sorted) {
    bytes.push(...vlq(e.tick - last));
    last = e.tick;
    if (e.kind === 'on') bytes.push(0x90 | e.channel, e.note, e.velocity);
    else if (e.kind === 'off') bytes.push(0x80 | e.channel, e.note, 0);
    else if (e.kind === 'cc') bytes.push(0xb0 | e.channel, e.control, e.value);
    else if (e.kind === 'meta') bytes.push(0xff, e.type, ...vlq(e.data.length), ...e.data);
  }
  bytes.push(0, 0xff, 0x2f, 0);
  return [...text('MTrk'), ...u32(bytes.length), ...bytes];
}

const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >>> 8) & 255, n & 255];

export const meta = {
  name: (tick, s) => ({ tick, kind: 'meta', type: 0x03, data: text(s) }),
  marker: (tick, s) => ({ tick, kind: 'meta', type: 0x06, data: text(s) }),
  tempo: (tick, bpm) => {
    const us = Math.round(60000000 / bpm);
    return { tick, kind: 'meta', type: 0x51, data: [(us >> 16) & 255, (us >> 8) & 255, us & 255] };
  },
  timeSignature: (tick, num, den) => ({
    tick, kind: 'meta', type: 0x58, data: [num, Math.log2(den), 24, 8],
  }),
};

export function writeMidi(ppq, tracks) {
  const out = [...text('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(ppq)];
  for (const t of tracks) out.push(...encodeTrack(t));
  return new Uint8Array(out);
}
