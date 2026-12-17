// Répartition des mains pour une transcription audio (aucune piste n'existe).
// On suit la position moyenne de chaque main : à chaque groupe de notes attaquées ensemble,
// on choisit la coupure grave/aigu la plus proche de ces positions, en évitant les écarts
// impossibles (plus d'une dixième dans une main). C'est une estimation, réglable.

export function assignHands(notes, { split = 60, window = 0.05 } = {}) {
  const sorted = notes.map((n, i) => ({ ...n, i })).sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  const groups = [];
  for (const n of sorted) {
    const g = groups[groups.length - 1];
    if (g && n.start - g[0].start <= window) g.push(n);
    else groups.push([n]);
  }
  let left = split - 10;
  let right = split + 7;
  const hand = new Array(notes.length);
  for (const g of groups) {
    g.sort((a, b) => a.pitch - b.pitch);
    let best = null;
    for (let k = 0; k <= g.length; k++) {
      const L = g.slice(0, k);
      const R = g.slice(k);
      let cost = 0;
      if (L.length) {
        cost += Math.abs(mean(L) - left);
        if (L[L.length - 1].pitch - L[0].pitch > 15) cost += 40;
        if (L[L.length - 1].pitch > split + 7) cost += 3 * (L[L.length - 1].pitch - split - 7);
      }
      if (R.length) {
        cost += Math.abs(mean(R) - right);
        if (R[R.length - 1].pitch - R[0].pitch > 15) cost += 40;
        if (R[0].pitch < split - 7) cost += 3 * (split - 7 - R[0].pitch);
      }
      if (L.length > 5 || R.length > 5) cost += 30;
      if (!best || cost < best.cost) best = { cost, k };
    }
    g.forEach((n, j) => { hand[n.i] = j < best.k ? 'L' : 'R'; });
    const L = g.slice(0, best.k);
    const R = g.slice(best.k);
    if (L.length) left = 0.6 * left + 0.4 * mean(L);
    if (R.length) right = 0.6 * right + 0.4 * mean(R);
    // Les deux mains ne se croisent pas durablement.
    if (right - left < 5) { const c = (left + right) / 2; left = c - 2.5; right = c + 2.5; }
  }
  return notes.map((n, i) => ({ ...n, hand: hand[i] }));
}

const mean = (g) => g.reduce((s, n) => s + n.pitch, 0) / g.length;
