// Évalue la transcription Basic Pitch sur des WAV dont on connaît le MIDI de référence.
// node tests/eval.mjs  (écrit /tmp/eval/<nom>.bp.json : sorties brutes du réseau)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import * as tf from '@tensorflow/tfjs';
import bp from '@spotify/basic-pitch';
const { BasicPitch } = bp;

function readWav(path) {
  const b = readFileSync(path);
  let p = 12, fmt, data;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') data = b.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size % 2);
  }
  const n = data.length / 2 / fmt.ch;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < fmt.ch; c++) s += data.readInt16LE((i * fmt.ch + c) * 2); x[i] = s / fmt.ch / 32768; }
  return { x, sr: fmt.sr };
}
function resample(x, sr, to = 22050) {
  if (sr === to) return x;
  const n = Math.floor(x.length * to / sr), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i * sr / to, k = Math.floor(t), f = t - k; y[i] = (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f; }
  return y;
}
const dir = 'public/model/';
const json = JSON.parse(readFileSync(dir + 'model.json'));
const weights = readFileSync(dir + json.weightsManifest[0].paths[0]);
const model = tf.loadGraphModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.length), format: json.format, generatedBy: json.generatedBy, convertedBy: json.convertedBy }));
const basic = new BasicPitch(model);
for (const f of process.argv.slice(2)) {
  const out = `/tmp/eval/${f.split('/').pop().replace('.wav', '')}.bp.json`;
  if (existsSync(out)) continue;
  const { x, sr } = readWav(f);
  const frames = [], onsets = [], contours = [];
  const t0 = Date.now();
  await basic.evaluateModel(resample(x, sr), (a, b, c) => { frames.push(...a); onsets.push(...b); }, () => {});
  writeFileSync(out, JSON.stringify({ frames, onsets }));
  console.log(f, 'ok', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
