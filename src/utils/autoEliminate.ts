import type { Character } from '../types';

const MONTHS_FR: Record<string, string> = {
  january: 'janvier',
  february: 'février',
  march: 'mars',
  april: 'avril',
  may: 'mai',
  june: 'juin',
  july: 'juillet',
  august: 'août',
  september: 'septembre',
  october: 'octobre',
  november: 'novembre',
  december: 'décembre',
};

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

export function formatAgeFr(raw: string | null): string {
  if (!raw) return '—';
  if (/^\d+$/.test(raw.trim())) return `${raw.trim()} ans`;
  return raw;
}

export function formatBirthdayFr(raw: string | null): string {
  if (!raw) return '—';
  const m = raw.trim().match(/^([A-Za-z]+)\s+(\d{1,2})$/);
  if (m) {
    const monthFr = MONTHS_FR[m[1].toLowerCase()];
    if (monthFr) return `${Number(m[2])} ${monthFr}`;
  }
  return raw;
}

export function formatDateFr(iso: string | null): string {
  const valid = parseIsoDate(iso);
  if (!valid) return '—';
  const [y, m, d] = valid.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMonthFr(iso: string | null): string {
  const valid = parseIsoDate(iso);
  if (!valid) return '—';
  const [y, m] = valid.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('fr-FR', {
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
  clubName: string | null
): string[] {
  if (!clubName) return [];
  return activeChars
    .filter((c) => !eliminatedSet.has(c.id) && c.club_name === clubName)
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
      if (val === null) return false; // Never touch characters with unknown/null age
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
      if (val === null) return false; // Never touch characters with unknown/null height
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
      const val = parseIsoDate(c[field]);
      if (val === null) return false; // Never touch NPCs or unreleased characters with null date
      if (op === 'eq') return val === validTarget;
      if (op === 'same_month') return val.slice(0, 7) === targetMonth;
      if (op === 'same_year') return val.slice(0, 4) === targetYear;
      if (op === 'lt') return val < validTarget;
      return val > validTarget;
    })
    .map((c) => c.id);
}
