// Emberdeck's entry point (Node 22, standard library only).
//
// The game is this directory's game/ folder: static files that a desktop browser
// opens offline, ES modules plus one vendored copy of three.js. This program hands
// that folder and the screenshots to the judge by copying them into /output and
// writing /output/dossier.json with the vendored make.fun library, which is the
// summary the judge actually reads.
//
// Local dry run (MAKEFUN_OUTPUT_DIR stands in for the grader's /output):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve it for a play test:
//   node serve.ts   # then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const shotDir = join(here, 'screenshots');
const gameDir = join(here, 'game');

// The scorer's own caps: a dossier over these is refused before it is ever judged.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function walk(dir, base = dir, found = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, base, found);
    else found.push({ path: relative(base, full).split('\\').join('/'), bytes: statSync(full).size });
  }
  return found;
}

// Fail before copying anything if the entry already breaks a rule the judge enforces.
const problems = [];
if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
if (!existsSync(shotDir)) problems.push('screenshots/ is missing');
const shots = existsSync(shotDir) ? walk(shotDir) : [];
if (shots.length < 3 || shots.length > caps.screenshots.max) {
  problems.push(`screenshots: ${shots.length} found, the judge wants 3 or 4`);
}
for (const shot of shots) {
  if (shot.bytes > caps.screenshots.max_bytes) problems.push(`screenshot over 256 KiB: ${shot.path} (${shot.bytes} bytes)`);
}
const files = existsSync(gameDir) ? walk(gameDir) : [];
if (files.length > caps.game_max_files) problems.push(`game/ has ${files.length} files, cap ${caps.game_max_files}`);
const gameBytes = files.reduce((sum, f) => sum + f.bytes, 0);
if (gameBytes > caps.game_max_bytes) problems.push(`game/ is ${gameBytes} bytes, cap ${caps.game_max_bytes}`);
if (problems.length) {
  console.error('This entry would be refused:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(gameDir, join(out, 'game'), { recursive: true });
  cpSync(shotDir, join(out, 'screenshots'), { recursive: true });

  const started = Date.now();
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const parsed = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8'));
    const entries = parsed.importOrder ?? parsed.files ?? [];
    console.log(`dossier.json written: ${dossier.byteLength} bytes of ${DOSSIER_MAX_BYTES}`);
    console.log(`game: ${files.length} files, ${gameBytes} bytes`);
    console.log(`screenshots: ${shots.map((s) => `${s.path} ${s.bytes}B`).join(', ')}`);
    console.log(`import order entries: ${Array.isArray(entries) ? entries.length : 'n/a'}, built in ${Date.now() - started}ms`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  }
}
