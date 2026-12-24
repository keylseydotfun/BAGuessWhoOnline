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
  DEFAULT_BOARD_FILTERS,
  formatWeaponTypeLocalized,
  getAltMatches,
  getAltTypeDisplayName,
  getAltTypeMatches,
  getDateMatches,
  getNpcMatches,
  getWeaponMatches,
  matchesBoardFilters,
} = await import(modUrl);

const roster = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/roster.json'), 'utf8'));
const chars = roster.characters;
const emptyElim = new Set();

// 1. Roster weapon_type & alt metadata checks
const playable = chars.filter((c) => !c.is_npc);
const baseStudents = playable.filter((c) => !c.is_alt);
const alts = playable.filter((c) => c.is_alt);
const npcs = chars.filter((c) => c.is_npc);

assert.equal(baseStudents.length, 150, 'Expected 150 base students');
assert.ok(alts.length >= 125, `Expected >= 125 alts, got ${alts.length}`);
assert.equal(npcs.length, 56, 'Expected 56 NPCs');

// Deduplicated dual-stance alt check: Hoshino (Armed) should appear only once
const armedHoshinos = chars.filter((c) => c.name === 'Takanashi Hoshino (Armed)');
assert.equal(armedHoshinos.length, 1, 'Expected Hoshino (Armed) to be deduplicated to 1 entry');

// Shiroko Terror stays a distinct non-alt character
const shirokoTerror = chars.find((c) => c.name === 'Shiroko Terror');
assert.ok(shirokoTerror, 'Expected Shiroko Terror in roster');
assert.equal(shirokoTerror.is_alt, false);
assert.equal(shirokoTerror.alt_type, null);

for (const s of playable) {
  assert.ok(
    typeof s.weapon_type === 'string' && s.weapon_type.length > 0,
    `Playable student ${s.name} should have weapon_type`
  );
}
for (const a of alts) {
  assert.ok(a.alt_type && a.alt_type.length > 0, `Alt ${a.name} missing alt_type`);
  assert.ok(a.alt_type_jp && a.alt_type_jp.length > 0, `Alt ${a.name} missing alt_type_jp`);
  assert.ok(a.base_character_name, `Alt ${a.name} missing base_character_name`);
}
for (const n of npcs) {
  assert.equal(n.weapon_type, null, `NPC ${n.name} should have weapon_type === null`);
  assert.equal(n.is_alt, false);
  assert.equal(n.alt_type, null);
}

// Verify alt-specific metadata is not inherited from base (e.g. Aris (Armed) AR vs base Aris RG)
const arisBase = chars.find((c) => c.name === 'Tendou Aris');
const arisArmed = chars.find((c) => c.name === 'Tendou Aris (Armed)');
assert.ok(arisBase && arisArmed);
assert.equal(arisBase.weapon_type, 'RG');
assert.equal(arisArmed.weapon_type, 'AR');

// Verify Odyssey Global release (2026-12-08) for Toumi Kokoro & Fuchigami Kotone
for (const [id, expectedName] of [
  ['student_10149', 'Toumi Kokoro'],
  ['student_10150', 'Fuchigami Kotone'],
]) {
  const entry = chars.find((c) => c.id === id);
  assert.ok(entry, `Expected ${expectedName} (${id}) in roster`);
  assert.equal(entry.school, 'Odyssey');
  assert.equal(entry.source, 'global', `${expectedName} must have source === 'global'`);
  assert.equal(
    entry.release_date_global,
    '2026-12-08',
    `${expectedName} must have release_date_global === '2026-12-08'`
  );
}
const glEqDec8 = new Set(getDateMatches(chars, emptyElim, 'release_date_global', '2026-12-08', 'eq'));
const glBeforeDec10 = new Set(getDateMatches(chars, emptyElim, 'release_date_global', '2026-12-10', 'lt'));
const glAfterDec10 = new Set(getDateMatches(chars, emptyElim, 'release_date_global', '2026-12-10', 'gt'));
for (const id of ['student_10149', 'student_10150']) {
  assert.equal(glEqDec8.has(id), true);
  assert.equal(glBeforeDec10.has(id), true);
  assert.equal(glAfterDec10.has(id), false);
}

console.log(
  `[PASS] Roster metadata verified (${baseStudents.length} base, ${alts.length} alts, ${npcs.length} NPCs; Kokoro & Kotone global 2026-12-08)`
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

// 5. Alt & Alt-Type filtering checks + GL Date rule on JP-only alts
const allAltIds = new Set(getAltMatches(chars, emptyElim, 'alts'));
const nonAltIds = new Set(getAltMatches(chars, emptyElim, 'non_alts'));
assert.equal(allAltIds.size, alts.length);
assert.equal(nonAltIds.size, baseStudents.length + npcs.length);
assert.equal(allAltIds.size + nonAltIds.size, chars.length);

const swimsuitSame = new Set(getAltTypeMatches(chars, emptyElim, 'Swimsuit', 'same'));
const swimsuitOther = new Set(getAltTypeMatches(chars, emptyElim, 'Swimsuit', 'other'));
assert.ok(swimsuitSame.size > 0);
assert.equal(swimsuitSame.size + swimsuitOther.size, chars.length);
for (const c of chars) {
  if (c.is_alt && c.alt_type === 'Swimsuit') {
    assert.equal(swimsuitSame.has(c.id), true);
    assert.equal(swimsuitOther.has(c.id), false);
  } else {
    assert.equal(swimsuitSame.has(c.id), false);
    assert.equal(swimsuitOther.has(c.id), true);
  }
}

const sampleAlt = alts.find((a) => a.alt_type === 'Swimsuit');
assert.ok(sampleAlt);
assert.equal(getAltTypeDisplayName(sampleAlt, 'en'), 'Swimsuit');
assert.equal(getAltTypeDisplayName(sampleAlt, 'ja'), '水着');

const jpOnlyAlts = alts.filter((a) => a.source === 'jp' && !a.release_date_global);
assert.ok(jpOnlyAlts.length > 0, 'Expected at least one JP-only alt');
for (const jpAlt of jpOnlyAlts) {
  assert.equal(glAfterIds.has(jpAlt.id), true, `GL Date 'after' must eliminate JP-only alt ${jpAlt.name}`);
  assert.equal(glBeforeIds.has(jpAlt.id), false, `GL Date 'before' must keep JP-only alt ${jpAlt.name}`);
}
console.log(
  `[PASS] Alts & Alt-Type filtering + GL Date rule on ${jpOnlyAlts.length} JP-only alts verified`
);

// 6. Visual display filter bar (matchesBoardFilters AND logic)
const schoolLabels = new Map(roster.schools.map((s) => [s.id, { en: s.label, ja: s.label_jp }]));
const filterChars = (overrides) =>
  chars.filter((c) => {
    const sc = schoolLabels.get(c.school);
    return matchesBoardFilters(c, sc?.en || c.school, sc?.ja || c.school_jp, {
      ...DEFAULT_BOARD_FILTERS,
      ...overrides,
    });
  });

assert.equal(filterChars({}).length, chars.length);
assert.equal(filterChars({ outfitFilter: 'BASE' }).length, baseStudents.length);
assert.equal(filterChars({ outfitFilter: 'ALTS' }).length, alts.length);
assert.equal(filterChars({ outfitFilter: 'NPC' }).length, npcs.length);
assert.equal(filterChars({ outfitFilter: 'ALT:Swimsuit' }).length, swimsuitSame.size);
assert.equal(
  filterChars({ outfitFilter: 'ALT:Swimsuit', schoolFilter: 'Abydos', weaponFilter: 'SG' }).every(
    (c) => c.is_alt && c.alt_type === 'Swimsuit' && c.school === 'Abydos' && c.weapon_type === 'SG'
  ),
  true
);
assert.equal(
  filterChars({ clubFilter: 'NONE' }).every((c) => !c.club_name),
  true
);
assert.equal(
  filterChars({ weaponFilter: 'NONE' }).every((c) => !c.weapon_type),
  true
);
assert.equal(
  filterChars({ ageFilter: '17' }).every((c) => c.age === '17'),
  true
);
assert.equal(
  filterChars({ regionFilter: 'jp', glYearFilter: 'UNRELEASED' }).length,
  jpOnlyPlayable.length
);
assert.equal(
  filterChars({ glYearFilter: '2026', schoolFilter: 'Odyssey' }).some((c) => c.id === 'student_10149'),
  true
);

// 7. Endou Shimiko (Magical) JP-only alt checks (student_10155)
const shimikoMagical = chars.find((c) => c.id === 'student_10155');
assert.ok(shimikoMagical, 'Expected Endou Shimiko (Magical) (student_10155) in roster');
assert.equal(shimikoMagical.name, 'Endou Shimiko (Magical)');
assert.equal(shimikoMagical.display_name_jp, '円堂 シミコ（マジカル）');
assert.equal(shimikoMagical.base_character_name, 'Endou Shimiko');
assert.equal(shimikoMagical.is_alt, true);
assert.equal(shimikoMagical.alt_type, 'Magical');
assert.equal(shimikoMagical.alt_type_jp, 'マジカル');
assert.equal(shimikoMagical.school, 'Trinity');
assert.equal(shimikoMagical.club_name, 'Library Committee');
assert.equal(shimikoMagical.weapon_type, 'AR');
assert.equal(shimikoMagical.release_date_jp, '2026-12-09');
assert.equal(shimikoMagical.release_date_global, null);
assert.equal(shimikoMagical.source, 'jp');
assert.equal(glAfterIds.has('student_10155'), true);
assert.equal(glBeforeIds.has('student_10155'), false);
assert.equal(
  filterChars({
    outfitFilter: 'ALT:Magical',
    schoolFilter: 'Trinity',
    regionFilter: 'jp',
    glYearFilter: 'UNRELEASED',
    jpYearFilter: '2026',
  }).some((c) => c.id === 'student_10155'),
  true
);
assert.equal(
  filterChars({ regionFilter: 'global' }).some((c) => c.id === 'student_10155'),
  false
);

console.log('[PASS] Board visual display filters & Endou Shimiko (Magical) verified');

// 8. Hida Ikumi (student_10156) & Makabe Mami (student_20065) — JP 2026-12-23, Gardening Club
for (const [id, expectedName, expectedJp, expectedWeapon] of [
  ['student_10156', 'Hida Ikumi', '肥田 イクミ', 'SMG'],
  ['student_20065', 'Makabe Mami', '真壁 マミ', 'MG'],
]) {
  const entry = chars.find((c) => c.id === id);
  assert.ok(entry, `Expected ${expectedName} (${id}) in roster`);
  assert.equal(entry.name, expectedName);
  assert.equal(entry.display_name_jp, expectedJp);
  assert.equal(entry.is_alt, false);
  assert.equal(entry.is_npc, false);
  assert.equal(entry.school, 'Trinity');
  assert.equal(entry.club_name, 'Gardening Club');
  assert.equal(entry.club_name_jp, '園芸部');
  assert.equal(entry.weapon_type, expectedWeapon);
  assert.equal(entry.release_date_jp, '2026-12-23');
  assert.equal(entry.release_date_global, null);
  assert.equal(entry.source, 'jp');
  assert.equal(glAfterIds.has(id), true);
  assert.equal(glBeforeIds.has(id), false);
  assert.equal(
    filterChars({
      schoolFilter: 'Trinity',
      clubFilter: 'Gardening Club',
      regionFilter: 'jp',
      glYearFilter: 'UNRELEASED',
    }).some((c) => c.id === id),
    true
  );
}

// 9. Kinugawa Kasumi (Swimsuit) (student_20061) — Global release 2026-12-22
const kasumiSw = chars.find((c) => c.id === 'student_20061');
assert.ok(kasumiSw, 'Expected Kinugawa Kasumi (Swimsuit) (student_20061) in roster');
assert.equal(kasumiSw.name, 'Kinugawa Kasumi (Swimsuit)');
assert.equal(kasumiSw.is_alt, true);
assert.equal(kasumiSw.alt_type, 'Swimsuit');
assert.equal(kasumiSw.school, 'Gehenna');
assert.equal(kasumiSw.source, 'global');
assert.equal(kasumiSw.release_date_global, '2026-12-22');
const glEqDec22 = new Set(getDateMatches(chars, emptyElim, 'release_date_global', '2026-12-22', 'eq'));
const glBeforeDec24 = new Set(getDateMatches(chars, emptyElim, 'release_date_global', '2026-12-24', 'lt'));
const glAfterDec24 = new Set(getDateMatches(chars, emptyElim, 'release_date_global', '2026-12-24', 'gt'));
assert.equal(glEqDec22.has('student_20061'), true);
assert.equal(glBeforeDec24.has('student_20061'), true);
assert.equal(glAfterDec24.has('student_20061'), false);
assert.equal(
  filterChars({ outfitFilter: 'ALT:Swimsuit', regionFilter: 'global', glYearFilter: '2026' }).some(
    (c) => c.id === 'student_20061'
  ),
  true
);
console.log('[PASS] Hida Ikumi, Makabe Mami (JP 2026-12-23) & Kasumi (Swimsuit) (GL 2026-12-22) verified');

console.log('\nALL AUTO-ELIMINATE UNIT TESTS PASSED!');
