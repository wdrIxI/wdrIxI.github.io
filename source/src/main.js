import { PPQ, study, toMidiBytes } from './etude.js';
import { meta, writeMidi } from './midiwrite.js';
import { noteName, readMidi } from './midiread.js';
import { Player } from './player.js';
import { estimateTempo, toQuarters } from './tempo.js';
import { assignHands } from './hands.js';
import { analyse, notesFrom, splitHands } from './transcribe.js';

const $ = (id) => document.getElementById(id);

const state = {
  name: 'morceau',
  kind: null, // 'audio' | 'midi'
  raw: null, // sorties du réseau (audio)
  midi: null, // lecture du MIDI fourni
  notes: [], // notes en secondes avec main
  result: null, // export Étude
  error: null,
};

const player = new Player($('cv'), (t, d, ended) => {
  $('seek').max = d;
  $('seek').value = Math.max(0, t);
  $('time').textContent = `${fmt(Math.max(0, t))} / ${fmt(d)}`;
  if (ended) $('play').textContent = '▶ Lecture';
});

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function progress(p, text) {
  $('progress').hidden = false;
  $('fill').style.width = `${Math.round(p * 100)}%`;
  $('status').textContent = text;
}

// ---------------------------------------------------------------- import
async function open(file) {
  player.pause();
  $('play').textContent = '▶ Lecture';
  state.name = file.name.replace(/\.[^.]+$/, '') || 'morceau';
  const midi = /\.midi?$/i.test(file.name);
  $('result').hidden = true;
  try {
    if (midi) {
      state.kind = 'midi';
      state.midi = readMidi(new Uint8Array(await file.arrayBuffer()), +$('split').value || 60);
      progress(1, `MIDI chargé : ${file.name}`);
    } else {
      state.kind = 'audio';
      state.raw = await analyse(file, progress);
      state.cacheKey = null;
      progress(1, 'Extraction des notes…');
      await new Promise((r) => setTimeout(r, 30));
      const notes = notesFrom(state.raw, detection());
      const t = estimateTempo(notes);
      $('bpm').value = t.bpm;
      $('phase').value = t.phase;
      progress(1, `Terminé : ${file.name} (${fmt(state.raw.duration)}) · tempo estimé ${t.bpm} BPM`);
    }
  } catch (err) {
    console.error(err);
    progress(0, `Impossible de lire ce fichier : ${err.message || err}. Essaie un MP3, un WAV ou un MIDI.`);
    return;
  }
  $('audioOpts').hidden = state.kind !== 'audio';
  $('tempoOpts').hidden = state.kind !== 'audio';
  $('handOpts').hidden = state.kind === 'midi' && !state.midi.warnings.length;
  $('handModeRow').hidden = state.kind !== 'audio';
  $('dlRaw').hidden = state.kind !== 'audio';
  $('result').hidden = false;
  update();
}

const detection = () => ({ onset: +$('onset').value, frame: +$('frame').value, minLen: +$('minlen').value, harmonics: $('harm').checked });

// ---------------------------------------------------------------- calcul
function update() {
  const split = +$('split').value || 60;
  let input;
  let pedal = [];
  state.error = null;
  state.result = null;
  if (state.kind === 'audio') {
    // La détection est longue sur un morceau entier : on ne la refait que si ses réglages changent.
    const key = JSON.stringify(detection());
    if (state.cacheKey !== key) { state.cache = notesFrom(state.raw, detection()); state.cacheKey = key; }
    const found = state.cache;
    const notes = $('handMode').value === 'fixed' ? splitHands(found, split) : assignHands(found, { split });
    state.notes = notes;
    input = toQuarters(notes, +$('bpm').value || 120, +$('phase').value || 0);
  } else {
    if (state.midi.warnings.length) state.midi.notes.forEach((n) => { n.hand = n.pitch < split ? 'L' : 'R'; });
    state.notes = state.midi.notes;
    input = state.midi.notes;
    pedal = state.midi.pedal;
    if (!state.midi.meterOk) {
      state.error = `Cet export demande une mesure à 4/4 (le fichier est en ${state.midi.meters.join(', ')}). La version brute reste affichée.`;
    }
  }
  if (!state.error) {
    try {
      state.result = study(input, pedal, { ppq: PPQ });
    } catch (err) {
      state.error = err.message;
    }
  }
  summary();
  showView();
}

function summary() {
  const parts = [];
  if (state.error) {
    parts.push(`<p class="err">Étude impossible : ${esc(state.error)}</p>`);
  } else {
    const { R, L } = state.result.counts;
    const same = R.entree === R.sortie && L.entree === L.sortie;
    parts.push(
      `<p><b>Notes par main</b> (entrée → Étude)<br>Main droite : ${R.entree} → ${R.sortie}<br>Main gauche : ${L.entree} → ${L.sortie}<br>${same ? '✔ aucune note perdue' : '⚠ écart à vérifier'}</p>`,
    );
    for (const w of [...(state.midi?.warnings || []).filter(() => state.kind === 'midi'), ...state.result.warnings]) {
      parts.push(`<p class="warn">⚠ ${esc(w)}</p>`);
    }
  }
  if (state.kind === 'audio') {
    parts.push('<p><small>Transcription automatique : les mains et la pulsation sont estimées. Corrige-les si besoin.</small></p>');
  }
  $('summary').innerHTML = parts.join('');
  $('dlStudy').disabled = !state.result;
  $('view').querySelector('[value=study]').disabled = !state.result;
  if (!state.result) $('view').value = 'raw';
}

function showView() {
  if ($('view').value === 'study' && state.result) {
    const k = 60 / (+$('studyBpm').value || 130) / state.result.ppq;
    const notes = state.result.notes.map((n) => ({
      start: n.tick * k, end: (n.tick + n.dur) * k, pitch: n.pitch, velocity: n.velocity, hand: n.hand,
    }));
    player.setNotes(notes, pedalSpans(state.result.pedal.filter((p) => p.hand === 'R').map((p) => [p.tick * k, p.value])));
  } else {
    const ped = state.kind === 'midi' ? state.midi.pedal.filter((p) => p.hand === 'R').map((p) => [p.time, p.value]) : [];
    player.setNotes(state.notes, pedalSpans(ped));
  }
}

function pedalSpans(events) {
  const spans = [];
  let down = null;
  for (const [t, v] of events.sort((a, b) => a[0] - b[0])) {
    if (v >= 64 && down === null) down = t;
    else if (v < 64 && down !== null) { spans.push([down, t]); down = null; }
  }
  return spans;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------------------------------------------------------------- export
function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

$('dlStudy').onclick = () => {
  const bpm = +$('studyBpm').value || 130;
  download(toMidiBytes(state.result, bpm), `${state.name}_etude_${bpm}.mid`);
};

$('dlRaw').onclick = () => {
  // Base de temps technique de 120 BPM : les secondes sont conservées telles quelles.
  const k = 2 * PPQ;
  const tracks = [[meta.tempo(0, 120)]];
  [['R', 'Main droite', 0], ['L', 'Main gauche', 1]].forEach(([hand, name, channel]) => {
    const ev = [meta.name(0, name)];
    for (const n of state.notes.filter((x) => x.hand === hand)) {
      const s = Math.round(n.start * k);
      ev.push({ tick: s, kind: 'on', channel, note: n.pitch, velocity: n.velocity });
      ev.push({ tick: Math.max(s + 1, Math.round(n.end * k)), kind: 'off', channel, note: n.pitch });
    }
    tracks.push(ev);
  });
  download(writeMidi(PPQ, tracks), `${state.name}_brut.mid`);
};

// ---------------------------------------------------------------- interface
for (let p = 48; p <= 72; p++) $('split').add(new Option(noteName(p), p, p === 60, p === 60));
$('file').addEventListener('change', (e) => e.target.files[0] && open(e.target.files[0]));
const drop = $('drop');
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => e.dataTransfer.files[0] && open(e.dataTransfer.files[0]));
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });

const busy = (fn) => () => {
  if (!state.kind) return;
  $('status').textContent = 'Recalcul…';
  setTimeout(() => { fn(); $('status').textContent = 'Réglages appliqués.'; }, 30);
};
['onset', 'frame', 'minlen', 'harm', 'bpm', 'phase', 'split', 'handMode'].forEach((id) => $(id).addEventListener('change', busy(update)));
$('studyBpm').addEventListener('change', showView);
$('view').addEventListener('change', showView);
const shiftBeat = (dir) => {
  const period = 60 / (+$('bpm').value || 120);
  $('phase').value = Math.max(0, +(+$('phase').value + dir * period).toFixed(3));
  update();
};
$('minus').onclick = () => shiftBeat(-1);
$('plus').onclick = () => shiftBeat(1);

$('play').onclick = async () => {
  if (player.playing) {
    player.pause();
    $('play').textContent = '▶ Lecture';
    return;
  }
  $('play').textContent = 'Chargement…';
  try {
    await player.play((p) => { $('play').textContent = `Piano ${Math.round(p * 100)} %`; });
    $('play').textContent = '❚❚ Pause';
  } catch {
    $('play').textContent = '▶ Lecture';
  }
};
$('seek').addEventListener('input', (e) => player.seek(+e.target.value));
$('speed').addEventListener('change', (e) => { player.speed = +e.target.value; });
const toggle = (id, fn) => {
  $(id).onclick = () => {
    const on = $(id).getAttribute('aria-pressed') !== 'true';
    $(id).setAttribute('aria-pressed', on);
    fn(on);
    player.draw();
  };
};
toggle('lh', (v) => { player.show.L = v; });
toggle('rh', (v) => { player.show.R = v; });
toggle('nm', (v) => { player.names = v; });
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !['INPUT', 'SELECT', 'BUTTON'].includes(e.target.tagName) && state.kind) {
    e.preventDefault();
    $('play').click();
  }
});
