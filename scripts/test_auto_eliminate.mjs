import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Bundle TypeScript helper in memory so Node executes exact production logic
const bundled = await esbuild.build({
  entryPoints: [path.join(ROOT_DIR, 'src/utils/autoEliminate.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});

const moduleCode = bundled.outputFiles[0].text;
const modUrl = `data:text/javascript;base64,${Buffer.from(moduleCode, 'utf8').toString('base64')}`;
const {
  formatWeaponTypeLocalized,
  getDateMatches,
  getNpcMatches,
  getWeaponMatches,
} = await import(modUrl);

const roster = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/roster.json'), 'utf8'));
const chars = roster.characters;
const emptyElim = new Set();

// 1. Roster weapon_type enrichment checks
assert.equal(chars.length, 204, 'Expected 204 characters in roster');
const playable = chars.filter((c) => !c.is_npc);
const npcs = chars.filter((c) => c.is_npc);
assert.ok(playable.length > 0 && npcs.length > 0);

for (const s of playable) {
  assert.ok(
    typeof s.weapon_type === 'string' && s.weapon_type.length > 0,
    `Playable student ${s.name} should have weapon_type`
  );
}
for (const n of npcs) {
  assert.equal(n.weapon_type, null, `NPC ${n.name} should have weapon_type === null`);
}
console.log(
  `[PASS] Roster weapon_type enrichment verified (${playable.length} playable with weapon_type, ${npcs.length} NPCs with null)`
);

// 2. GL Date filter rules: JP-only students count as +Infinity (future), NPCs ignored
const jpOnlyPlayable = playable.filter((c) => c.source === 'jp' && !c.release_date_global);
assert.ok(jpOnlyPlayable.length > 0, 'Expected at least one JP-only student');

const cutoff = '2024-01-01';
const glAfterIds = new Set(getDateMatches(chars, emptyElim, 'release_date_global', cutoff, 'gt'));
const glBeforeIds = new Set(getDateMatches(chars, emptyElim, 'release_date_global', cutoff, 'lt'));
const glEqIds = new Set(getDateMatches(chars, emptyElim, 'release_date_global', cutoff, 'eq'));
const glMonthIds = new Set(getDateMatches(chars, emptyElim, 'release_date_global', cutoff, 'same_month'));
const glYearIds = new Set(getDateMatches(chars, emptyElim, 'release_date_global', cutoff, 'same_year'));

for (const jpChar of jpOnlyPlayable) {
  assert.equal(
    glAfterIds.has(jpChar.id),
    true,
    `GL Date 'after' must eliminate JP-only student ${jpChar.name}`
  );
  assert.equal(
    glBeforeIds.has(jpChar.id),
    false,
    `GL Date 'before' must NOT eliminate JP-only student ${jpChar.name}`
  );
  assert.equal(glEqIds.has(jpChar.id), false);
  assert.equal(glMonthIds.has(jpChar.id), false);
  assert.equal(glYearIds.has(jpChar.id), false);
}

for (const npc of npcs) {
  assert.equal(glAfterIds.has(npc.id), false, `NPC ${npc.name} must not be matched by GL Date after`);
  assert.equal(glBeforeIds.has(npc.id), false, `NPC ${npc.name} must not be matched by GL Date before`);
}
console.log(
  `[PASS] GL Date rule verified (${jpOnlyPlayable.length} JP-only eliminated by 'after', kept by 'before/eq/month/year'; ${npcs.length} NPCs untouched)`
);

// 3. Weapon filter checks ('same' ignores null, 'other' eliminates non-matching including null)
const arSame = new Set(getWeaponMatches(chars, emptyElim, 'AR', 'same'));
const arOther = new Set(getWeaponMatches(chars, emptyElim, 'AR', 'other'));

assert.ok(arSame.size > 0);
assert.equal(arSame.size + arOther.size, chars.length, 'AR same + AR other must partition active chars');
for (const c of chars) {
  if (c.weapon_type === 'AR') {
    assert.equal(arSame.has(c.id), true);
    assert.equal(arOther.has(c.id), false);
  } else {
    assert.equal(arSame.has(c.id), false);
    assert.equal(arOther.has(c.id), true);
  }
}
for (const npc of npcs) {
  assert.equal(arSame.has(npc.id), false);
  assert.equal(arOther.has(npc.id), true);
}
assert.equal(formatWeaponTypeLocalized('AR', 'en'), 'AR (Assault Rifle)');
assert.equal(formatWeaponTypeLocalized('AR', 'ja'), 'AR（アサルトライフル）');
assert.equal(formatWeaponTypeLocalized(null, 'en'), '—');
assert.equal(formatWeaponTypeLocalized(null, 'ja'), '—');
console.log('[PASS] Weapon type filtering & EN/JP formatting verified');

// 4. Global NPC filter checks (catches both school-affiliated NPCs and "NPC" category)
const npcIds = new Set(getNpcMatches(chars, emptyElim, 'npcs'));
const nonNpcIds = new Set(getNpcMatches(chars, emptyElim, 'non_npcs'));
assert.equal(npcIds.size, npcs.length);
assert.equal(nonNpcIds.size, playable.length);
assert.equal(npcIds.has('npc_arona'), true, 'Expected school="NPC" Arona in NPC matches');
const schoolNpc = npcs.find((n) => n.school !== 'NPC');
assert.ok(schoolNpc, 'Expected at least one school-affiliated NPC');
assert.equal(
  npcIds.has(schoolNpc.id),
  true,
  `Expected school-affiliated NPC ${schoolNpc.name} (${schoolNpc.school}) in NPC matches`
);
assert.equal(nonNpcIds.has(schoolNpc.id), false);
console.log('[PASS] Global NPC filtering verified across school-affiliated and NPC-category NPCs');

console.log('\nALL AUTO-ELIMINATE UNIT TESTS PASSED!');
