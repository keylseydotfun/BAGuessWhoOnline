import type { Character, Language, SchoolMeta } from '../types';
import { getLangLocale } from '../i18n/translations';

const MONTHS_INDEX: Record<string, number> = {
  january: 0,
  february: 1,
  march: 2,
  april: 3,
  may: 4,
  june: 5,
  july: 6,
  august: 7,
  september: 8,
  october: 9,
  november: 10,
  december: 11,
};

export function getCharDisplayName(char: Character, lang: Language): string {
  return lang === 'ja' ? char.display_name_jp || char.name : char.name;
}

export function getSchoolDisplayName(school: SchoolMeta, lang: Language): string {
  return lang === 'ja' ? school.label_jp || school.label : school.label;
}

export function getClubDisplayName(char: Character, lang: Language): string | null {
  return lang === 'ja' ? char.club_name_jp || char.club_name : char.club_name;
}

export function getAltTypeDisplayName(char: Character, lang: Language): string | null {
  if (!char.is_alt) return null;
  return lang === 'ja' ? char.alt_type_jp || char.alt_type : char.alt_type;
}

const WEAPON_TYPE_LABELS: Record<string, { en: string; ja: string }> = {
  AR: { en: 'AR (Assault Rifle)', ja: 'AR（アサルトライフル）' },
  SR: { en: 'SR (Sniper Rifle)', ja: 'SR（スナイパーライフル）' },
  SG: { en: 'SG (Shotgun)', ja: 'SG（ショットガン）' },
  SMG: { en: 'SMG (Submachine Gun)', ja: 'SMG（サブマシンガン）' },
  HG: { en: 'HG (Handgun)', ja: 'HG（ハンドガン）' },
  MG: { en: 'MG (Machine Gun)', ja: 'MG（マシンガン）' },
  RL: { en: 'RL (Rocket Launcher)', ja: 'RL（ロケットランチャー）' },
  GL: { en: 'GL (Grenade Launcher)', ja: 'GL（グレネードランチャー）' },
  MT: { en: 'MT (Mortar)', ja: 'MT（迫撃砲）' },
  RG: { en: 'RG (Railgun)', ja: 'RG（レールガン）' },
  FT: { en: 'FT (Flamethrower)', ja: 'FT（火炎放射器）' },
};

export function formatWeaponTypeLocalized(
  weaponType: string | null,
  lang: Language
): string {
  if (!weaponType) return '—';
  return WEAPON_TYPE_LABELS[weaponType]?.[lang] ?? weaponType;
}

export function matchesCharSearch(
  char: Character,
  schoolLabelEn: string,
  schoolLabelJp: string,
  rawQuery: string
): boolean {
  const q = rawQuery
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (!q) return true;

  const hay = [
    char.name,
    char.display_name_jp,
    char.short_name,
    char.base_character_name || '',
    char.alt_type || '',
    char.alt_type_jp || '',
    char.school,
    schoolLabelEn,
    schoolLabelJp,
    char.club_name || '',
    char.club_name_jp || '',
    char.affiliation,
  ]
    .join(' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  return hay.includes(q);
}

export function parseAge(age: string | null): number | null {
  if (!age) return null;
  const trimmed = age.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function parseHeightCm(height: string | null): number | null {
  if (!height) return null;
  const m = height.trim().match(/^(\d+(?:\.\d+)?)\s*cm$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export function parseIsoDate(iso: string | null): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

export function formatAgeLocalized(raw: string | null, lang: Language): string {
  if (!raw) return '—';
  if (/^\d+$/.test(raw.trim())) {
    return lang === 'ja' ? `${raw.trim()}歳` : `${raw.trim()} yrs`;
  }
  return raw;
}

export function formatBirthdayLocalized(raw: string | null, lang: Language): string {
  if (!raw) return '—';
  const m = raw.trim().match(/^([A-Za-z]+)\s+(\d{1,2})$/);
  if (m) {
    const monthIdx = MONTHS_INDEX[m[1].toLowerCase()];
    const day = Number(m[2]);
    if (monthIdx !== undefined && Number.isFinite(day)) {
      const dt = new Date(Date.UTC(2024, monthIdx, day));
      return dt.toLocaleDateString(getLangLocale(lang), {
        month: lang === 'ja' ? 'numeric' : 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    }
  }
  return raw;
}

export function formatDateLocalized(iso: string | null, lang: Language): string {
  const valid = parseIsoDate(iso);
  if (!valid) return '—';
  const [y, m, d] = valid.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString(getLangLocale(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMonthLocalized(iso: string | null, lang: Language): string {
  const valid = parseIsoDate(iso);
  if (!valid) return '—';
  const [y, m] = valid.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString(getLangLocale(lang), {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getSchoolMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  schoolId: string,
  mode: 'same' | 'other'
): string[] {
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      return mode === 'same' ? c.school === schoolId : c.school !== schoolId;
    })
    .map((c) => c.id);
}

export function getClubMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  clubName: string | null,
  mode: 'same' | 'other' = 'same'
): string[] {
  if (!clubName) return [];
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      return mode === 'same' ? c.club_name === clubName : c.club_name !== clubName;
    })
    .map((c) => c.id);
}

export function getWeaponMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  weaponType: string | null,
  mode: 'same' | 'other' = 'same'
): string[] {
  if (!weaponType) return [];
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      return mode === 'same' ? c.weapon_type === weaponType : c.weapon_type !== weaponType;
    })
    .map((c) => c.id);
}

export function getNpcMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  mode: 'npcs' | 'non_npcs'
): string[] {
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      return mode === 'npcs' ? c.is_npc === true : c.is_npc === false;
    })
    .map((c) => c.id);
}

export function getAltMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  mode: 'alts' | 'non_alts'
): string[] {
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      return mode === 'alts' ? c.is_alt === true : c.is_alt === false;
    })
    .map((c) => c.id);
}

export function getAltTypeMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  altType: string | null,
  mode: 'same' | 'other' = 'same'
): string[] {
  if (!altType) return [];
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      const isMatch = c.is_alt && c.alt_type === altType;
      return mode === 'same' ? isMatch : !isMatch;
    })
    .map((c) => c.id);
}

export function getAgeMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  targetAge: number | null,
  op: 'eq' | 'lt' | 'gt'
): string[] {
  if (targetAge === null || !Number.isFinite(targetAge)) return [];
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      const val = parseAge(c.age);
      if (val === null) return false;
      if (op === 'eq') return val === targetAge;
      if (op === 'lt') return val < targetAge;
      return val > targetAge;
    })
    .map((c) => c.id);
}

export function getHeightMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  targetHeight: number | null,
  op: 'eq' | 'lt' | 'gt'
): string[] {
  if (targetHeight === null || !Number.isFinite(targetHeight)) return [];
  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      const val = parseHeightCm(c.height);
      if (val === null) return false;
      if (op === 'eq') return val === targetHeight;
      if (op === 'lt') return val < targetHeight;
      return val > targetHeight;
    })
    .map((c) => c.id);
}

export function getDateMatches(
  activeChars: Character[],
  eliminatedSet: Set<string>,
  field: 'release_date_jp' | 'release_date_global',
  targetIso: string | null,
  op: 'eq' | 'same_month' | 'same_year' | 'lt' | 'gt'
): string[] {
  const validTarget = parseIsoDate(targetIso);
  if (!validTarget) return [];
  const targetMonth = validTarget.slice(0, 7);
  const targetYear = validTarget.slice(0, 4);

  return activeChars
    .filter((c) => {
      if (eliminatedSet.has(c.id)) return false;
      // NPCs have no playable JP/Global release dates and are never eliminated by date filters.
      if (c.is_npc) return false;

      const val = parseIsoDate(c[field]);
      if (val === null) {
        // Playable JP-only students not yet released on Global count as +Infinity (released after any Global date).
        if (field === 'release_date_global') {
          return op === 'gt';
        }
        return false;
      }
      if (op === 'eq') return val === validTarget;
      if (op === 'same_month') return val.slice(0, 7) === targetMonth;
      if (op === 'same_year') return val.slice(0, 4) === targetYear;
      if (op === 'lt') return val < validTarget;
      return val > validTarget;
    })
    .map((c) => c.id);
}

export interface BoardDisplayFilters {
  searchQuery: string;
  schoolFilter: string;
  outfitFilter: string;
  clubFilter: string;
  weaponFilter: string;
  ageFilter: string;
  regionFilter: string;
  jpYearFilter: string;
  glYearFilter: string;
}

export const DEFAULT_BOARD_FILTERS: BoardDisplayFilters = {
  searchQuery: '',
  schoolFilter: 'ALL',
  outfitFilter: 'ALL',
  clubFilter: 'ALL',
  weaponFilter: 'ALL',
  ageFilter: 'ALL',
  regionFilter: 'ALL',
  jpYearFilter: 'ALL',
  glYearFilter: 'ALL',
};

export function matchesBoardFilters(
  char: Character,
  schoolLabelEn: string,
  schoolLabelJp: string,
  filters: BoardDisplayFilters
): boolean {
  if (filters.schoolFilter !== 'ALL' && char.school !== filters.schoolFilter) {
    return false;
  }

  if (filters.outfitFilter !== 'ALL') {
    if (filters.outfitFilter === 'BASE') {
      if (char.is_npc || char.is_alt) return false;
    } else if (filters.outfitFilter === 'ALTS') {
      if (!char.is_alt) return false;
    } else if (filters.outfitFilter === 'NPC') {
      if (!char.is_npc) return false;
    } else if (filters.outfitFilter.startsWith('ALT:')) {
      const targetAlt = filters.outfitFilter.slice(4);
      if (!char.is_alt || char.alt_type !== targetAlt) return false;
    }
  }

  if (filters.clubFilter !== 'ALL') {
    if (filters.clubFilter === 'NONE') {
      if (char.club_name) return false;
    } else if (char.club_name !== filters.clubFilter) {
      return false;
    }
  }

  if (filters.weaponFilter !== 'ALL') {
    if (filters.weaponFilter === 'NONE') {
      if (char.weapon_type) return false;
    } else if (char.weapon_type !== filters.weaponFilter) {
      return false;
    }
  }

  if (filters.ageFilter !== 'ALL') {
    const parsed = parseAge(char.age);
    if (filters.ageFilter === 'UNKNOWN') {
      if (parsed !== null) return false;
    } else if (parsed === null || String(parsed) !== filters.ageFilter) {
      return false;
    }
  }

  if (filters.regionFilter !== 'ALL') {
    if (filters.regionFilter === 'global') {
      if (char.is_npc || char.source !== 'global') return false;
    } else if (filters.regionFilter === 'jp') {
      if (char.is_npc || char.source !== 'jp') return false;
    } else if (filters.regionFilter === 'npc') {
      if (!char.is_npc) return false;
    }
  }

  if (filters.jpYearFilter !== 'ALL') {
    if (char.is_npc) return false;
    const jpIso = parseIsoDate(char.release_date_jp);
    if (!jpIso || jpIso.slice(0, 4) !== filters.jpYearFilter) return false;
  }

  if (filters.glYearFilter !== 'ALL') {
    if (char.is_npc) return false;
    const glIso = parseIsoDate(char.release_date_global);
    if (filters.glYearFilter === 'UNRELEASED') {
      if (glIso !== null) return false;
    } else if (!glIso || glIso.slice(0, 4) !== filters.glYearFilter) {
      return false;
    }
  }

  return matchesCharSearch(char, schoolLabelEn, schoolLabelJp, filters.searchQuery);
}
