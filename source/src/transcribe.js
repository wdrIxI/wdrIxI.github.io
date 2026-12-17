// Transcription audio → notes, avec le modèle Basic Pitch de Spotify, dans le navigateur.
import { BasicPitch, noteFramesToTime, outputToNotesPoly } from '@spotify/basic-pitch';

const SR = 22050;
let model = null;

async function decodeToMono(file) {
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  await ctx.close();
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * SR), SR);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  return offline.startRendering();
}

export async function analyse(file, onProgress) {
  onProgress(0, 'Lecture du fichier audio…');
  const audio = await decodeToMono(file);
  model ||= new BasicPitch(`${import.meta.env.BASE_URL}model/model.json`);
  const frames = [];
  const onsets = [];
  await model.evaluateModel(
    audio,
    (f, o) => { frames.push(...f); onsets.push(...o); },
    (p) => onProgress(p, `Détection des notes… ${Math.round(p * 100)} %`),
  );
  return { frames, onsets, duration: audio.duration };
}

export function notesFrom(raw, { onset = 0.5, frame = 0.3, minLen = 11 } = {}) {
  return noteFramesToTime(outputToNotesPoly(raw.frames, raw.onsets, onset, frame, minLen))
    .filter((n) => n.pitchMidi >= 21 && n.pitchMidi <= 108)
    .map((n) => ({
      start: n.startTimeSeconds,
      end: n.startTimeSeconds + Math.max(0.05, n.durationSeconds),
      pitch: n.pitchMidi,
      velocity: Math.round(Math.min(1, Math.max(0.25, n.amplitude)) * 127),
    }))
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

// Répartition des mains pour l'audio : sous le point de séparation = main gauche.
export function splitHands(notes, split = 60) {
  return notes.map((n) => ({ ...n, hand: n.pitch < split ? 'L' : 'R' }));
}
