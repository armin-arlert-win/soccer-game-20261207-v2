// Difficulty presets: one table tunes the whole match, so the title screen's
// choice changes the opponent's brain, the keeper's hands, the drain on the
// human's legs and the wobble on the human's shots — never the rules.
export const DIFFICULTIES = {
  easy: {
    key: 'easy', label: 'MUDAH', blurb: 'Lawan santai, kiper sering salah baca',
    pressers: 1, tackleWin: 0.45, keeperDiveError: 110,
    aiShootRange: 220, aiPassError: 0.18, aiSpeed: 0.92,
    staminaDrain: 0.7, shotError: 34,
  },
  medium: {
    key: 'medium', label: 'SEDANG', blurb: 'Lawan seimbang, duel adil',
    pressers: 2, tackleWin: 0.62, keeperDiveError: 70,
    aiShootRange: 270, aiPassError: 0.10, aiSpeed: 1.0,
    staminaDrain: 1.0, shotError: 18,
  },
  hard: {
    key: 'hard', label: 'SULIT', blurb: 'Lawan menekan bertiga, kiper sigap',
    pressers: 3, tackleWin: 0.72, keeperDiveError: 45,
    aiShootRange: 320, aiPassError: 0.05, aiSpeed: 1.08,
    staminaDrain: 1.35, shotError: 10,
  },
};

export const DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];

export function difficultySettings(key) {
  return DIFFICULTIES[key] || DIFFICULTIES.medium;
}

export function difficultyLabel(key) {
  return difficultySettings(key).label;
}

export function difficultyBlurb(key) {
  return difficultySettings(key).blurb;
}

// Step one preset left or right on the title screen, wrapping around.
export function stepDifficulty(key, dir) {
  const i = DIFFICULTY_ORDER.indexOf(key);
  const next = (i + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
  return DIFFICULTY_ORDER[next];
}
