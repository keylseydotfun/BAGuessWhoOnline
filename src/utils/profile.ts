import type { LocalProfile, RosterData } from '../types';
import { assetUrl } from './paths';

export const PROFILE_STORAGE_KEY = 'ba_guess_who_profile';

export function loadLocalProfile(): LocalProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        nickname: typeof parsed?.nickname === 'string' ? parsed.nickname : '',
        avatarId:
          typeof parsed?.avatarId === 'string' && parsed.avatarId.trim()
            ? parsed.avatarId
            : 'schale',
      };
    }
  } catch {
    // ignore
  }
  return { nickname: '', avatarId: 'schale' };
}

export function saveLocalProfile(profile: LocalProfile): void {
  try {
    localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        nickname: profile.nickname.trim().slice(0, 20),
        avatarId: profile.avatarId || 'schale',
      })
    );
  } catch {
    // ignore
  }
}

export function resolveAvatarSrc(avatarId: string | undefined, roster: RosterData): string {
  if (!avatarId || avatarId === 'schale') {
    return assetUrl(roster.schale_logo || 'assets/logos/Schale.png');
  }
  const found = roster.characters.find((c) => c.id === avatarId);
  if (found?.avatar) {
    return assetUrl(found.avatar);
  }
  return assetUrl(roster.schale_logo || 'assets/logos/Schale.png');
}
