// Ember Banner hand-in: copy the browser game plus screenshots to the
// output directory and emit dossier.json via the vendored make.fun helper.
// Set MAKEFUN_OUTPUT_DIR to rehearse the hand-in locally.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const dest = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(dest, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  cpSync(join(here, folder), join(dest, folder), { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const text = buildDossier(dest, caps);
writeFileSync(join(dest, 'dossier.json'), text);
console.log(`Ember Banner dossier ready: ${text.length} bytes`);
