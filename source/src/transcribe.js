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
  // Le premier passage (chargement et préparation du réseau) peut durer sans faire bouger
  // le pourcentage, surtout sur iPad : on affiche le temps écoulé pour montrer que ça avance.
  const t0 = Date.now();
  let pct = 0;
  const label = () => {
    const s = Math.round((Date.now() - t0) / 1000);
    return pct === 0
      ? `Préparation du réseau et première analyse… ${s} s (un morceau de 3 min peut prendre plusieurs minutes)`
      : `Détection des notes… ${Math.round(pct * 100)} % · ${s} s`;
  };
  const timer = setInterval(() => onProgress(pct, label()), 1000);
  try {
    await model.evaluateModel(
      audio,
      (f, o) => { frames.push(...f); onsets.push(...o); },
      (p) => { pct = p; onProgress(p, label()); },
    );
  } finally {
    clearInterval(timer);
  }
  return { frames, onsets, duration: audio.duration };
}

export function notesFrom(raw, { onset = 0.6, frame = 0.3, minLen = 11, harmonics = false } = {}) {
  const notes = detect(raw, onset, frame, minLen);
  return harmonics ? removeGhosts(notes) : notes;
}

function detect(raw, onset, frame, minLen) {
  return noteFramesToTime(outputToNotesPoly(raw.frames, raw.onsets, onset, frame, minLen))
    .filter((n) => n.pitchMidi >= 21 && n.pitchMidi <= 108)
    .map((n) => ({
      start: n.startTimeSeconds,
      end: n.startTimeSeconds + Math.max(0.05, n.durationSeconds),
      pitch: n.pitchMidi,
      velocity: Math.round(Math.min(1, Math.max(0.25, n.amplitude)) * 127),
      amp: n.amplitude,
    }))
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

// Le réseau ajoute souvent une octave (ou une douzième) fantôme au-dessus ou au-dessous
// d'une note réelle. On retire une note attaquée en même temps qu'une note plus forte,
// à 12, 19 ou 24 demi-tons, si elle est nettement plus faible (réglé sur les exemples de validation).
export function removeGhosts(notes, ratio = 0.85) {
  return notes.filter(
    (n) => !notes.some(
      (m) => m !== n && Math.abs(m.start - n.start) < 0.06
        && [12, 19, 24].includes(Math.abs(n.pitch - m.pitch)) && n.amp < ratio * m.amp,
    ),
  );
}

// Répartition des mains pour l'audio : sous le point de séparation = main gauche.
export function splitHands(notes, split = 60) {
  return notes.map((n) => ({ ...n, hand: n.pitch < split ? 'L' : 'R' }));
}
