// Formations for a 5-a-side team: one keeper and four outfielders. Spots are
// fractions of the pitch measured from the team's own goal, so the same table
// serves both ends and both halves. The home side picks one on the title
// screen; the away side always plays the balanced 2-1-1.
export const FORMATIONS = {
  '2-1-1': {
    key: '2-1-1', label: '2-1-1 SEIMBANG', blurb: 'Dua bek, satu gelandang, satu striker',
    spots: [
      { role: 'GK', x: 0.04, y: 0.50 },
      { role: 'DF', x: 0.28, y: 0.24 },
      { role: 'DF', x: 0.28, y: 0.76 },
      { role: 'MF', x: 0.50, y: 0.38 },
      { role: 'FW', x: 0.68, y: 0.55 },
    ],
  },
  '1-2-1': {
    key: '1-2-1', label: '1-2-1 MENYERANG', blurb: 'Satu bek, dua gelandang, satu striker',
    spots: [
      { role: 'GK', x: 0.04, y: 0.50 },
      { role: 'DF', x: 0.26, y: 0.50 },
      { role: 'MF', x: 0.48, y: 0.30 },
      { role: 'MF', x: 0.48, y: 0.70 },
      { role: 'FW', x: 0.70, y: 0.50 },
    ],
  },
  '2-2-0': {
    key: '2-2-0', label: '2-2-0 TANPA STRIKER', blurb: 'Dua bek, dua gelandang, false nine',
    spots: [
      { role: 'GK', x: 0.04, y: 0.50 },
      { role: 'DF', x: 0.28, y: 0.24 },
      { role: 'DF', x: 0.28, y: 0.76 },
      { role: 'MF', x: 0.52, y: 0.35 },
      { role: 'MF', x: 0.52, y: 0.65 },
    ],
  },
};

export const FORMATION_ORDER = ['2-1-1', '1-2-1', '2-2-0'];
export const DEFAULT_FORMATION = '2-1-1';

export function formationSpots(key) {
  return (FORMATIONS[key] || FORMATIONS[DEFAULT_FORMATION]).spots;
}

export function formationLabel(key) {
  return (FORMATIONS[key] || FORMATIONS[DEFAULT_FORMATION]).label;
}

export function formationBlurb(key) {
  return (FORMATIONS[key] || FORMATIONS[DEFAULT_FORMATION]).blurb;
}

// Step one formation left or right on the title screen, wrapping around.
export function stepFormation(key, dir) {
  const i = FORMATION_ORDER.indexOf(key);
  const next = (i + dir + FORMATION_ORDER.length) % FORMATION_ORDER.length;
  return FORMATION_ORDER[next];
}
