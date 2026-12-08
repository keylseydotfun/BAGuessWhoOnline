import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROSTER_PATH = path.resolve(__dirname, '../data/roster.json');

let cachedRoster = null;

export function loadRoster() {
  if (!fs.existsSync(ROSTER_PATH)) {
    console.error(
      `[FATAL] Roster file not found: ${ROSTER_PATH}\n` +
        'No copyrighted game assets or generated roster data are bundled in this repository.\n' +
        'Run "python3 scripts/fetch_roster.py" and then "npm run build" before starting the server.'
    );
    process.exit(1);
  }
  const raw = fs.readFileSync(ROSTER_PATH, 'utf-8');
  cachedRoster = JSON.parse(raw);
  return cachedRoster;
}

export function getRoster() {
  if (!cachedRoster) {
    return loadRoster();
  }
  return cachedRoster;
}

export function getActiveCharacters(options = {}) {
  const roster = getRoster();
  const includeNpc = options.includeNpc !== false;
  const includeJp = options.includeJp !== false;
  const includeAlts = options.includeAlts === true;

  return roster.characters.filter((c) => {
    if (c.enabled === false) return false;
    if (!includeNpc && c.is_npc) return false;
    if (!includeAlts && c.is_alt) return false;
    if (!includeJp && c.source === 'jp') return false;
    return true;
  });
}
