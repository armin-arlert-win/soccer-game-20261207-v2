// Garuda Cup — the hand-in program (Node 22, standard library only). It copies
// this repository's game/ and screenshots/ into the output directory and writes
// /output/dossier.json with the kit's vendored library, so the judge can read the
// game. It never deletes the output directory itself: the grader may mount it
// owned by another user, so only the contents of game/, screenshots/ and the old
// dossier.json are cleared before the fresh copy lands.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, from the kit's RULES.txt gate: game/ at most 993 files
// and 48 MiB, screenshots at most 4 files of 256 KiB, dossier text 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Clear the entries inside `dir` without removing `dir` itself. */
function clearContents(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

mkdirSync(out, { recursive: true });
clearContents(join(out, 'game'));
clearContents(join(out, 'screenshots'));
if (existsSync(join(out, 'dossier.json'))) rmSync(join(out, 'dossier.json'), { force: true });

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier refuses at the first problem; print it and fail loudly, so a
  // local run (above) is where the refusal is read, not the grader.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(
    `main.ts: caps are game ${caps.game_max_files} files / ${caps.game_max_bytes} bytes, ` +
      `screenshots ${caps.screenshots?.max} x ${caps.screenshots?.max_bytes} bytes, ` +
      `dossier text ${caps.text_max_bytes} bytes, index.html ${INDEX_HTML_MAX_BYTES} bytes, ` +
      `paths ${GAME_PATH_MAX_BYTES} bytes (library caps: ${DOSSIER_MAX_IMAGES} images, ${DOSSIER_MAX_BYTES} bytes).`,
  );
  process.exitCode = 1;
}
