import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROSTER_PATH = path.resolve(__dirname, '../data/roster.json');

let cachedRoster = null;

export function loadRoster() {
  if (!fs.existsSync(ROSTER_PATH)) {
    throw new Error(
      `Fichier roster introuvable : ${ROSTER_PATH}. Exécutez d'abord "python3 scripts/fetch_roster.py".`
    );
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
  const includeCollab = options.includeCollab === true;

  return roster.characters.filter((c) => {
    if (c.enabled === false) return false;
    if (!includeNpc && c.is_npc) return false;
    if (!includeJp && c.source === 'jp') return false;
    if (!includeCollab && c.is_collab) return false;
    return true;
  });
}
