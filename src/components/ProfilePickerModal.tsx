import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, Check } from 'lucide-react';
import type { RosterData } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { assetUrl } from '../utils/paths';
import {
  getAltTypeDisplayName,
  getCharDisplayName,
  getSchoolDisplayName,
  matchesCharSearch,
} from '../utils/autoEliminate';

type AvatarCategoryFilter = 'all' | 'base' | 'alts' | 'npcs';

interface ProfilePickerModalProps {
  open: boolean;
  roster: RosterData;
  initialNickname: string;
  initialAvatarId: string;
  onSave: (nickname: string, avatarId: string) => void;
  onClose: () => void;
}

export const ProfilePickerModal: React.FC<ProfilePickerModalProps> = ({
  open,
  roster,
  initialNickname,
  initialAvatarId,
  onSave,
  onClose,
}) => {
  const { lang, t } = useLanguage();
  const [nickname, setNickname] = useState(initialNickname);
  const [avatarId, setAvatarId] = useState(initialAvatarId || 'schale');
  const [query, setQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState<AvatarCategoryFilter>('all');

  useEffect(() => {
    if (!open) return;
    setNickname(initialNickname);
    setAvatarId(initialAvatarId || 'schale');
    setQuery('');
    setSchoolFilter('ALL');
    setCategoryFilter('all');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialNickname, initialAvatarId, onClose]);

  const schoolMetaMap = useMemo(() => {
    const map = new Map(roster.schools.map((s) => [s.id, s]));
    return map;
  }, [roster.schools]);

  const filteredChars = useMemo(() => {
    return roster.characters.filter((c) => {
      if (c.enabled === false) return false;
      if (categoryFilter === 'base' && (c.is_npc || c.is_alt)) return false;
      if (categoryFilter === 'alts' && !c.is_alt) return false;
      if (categoryFilter === 'npcs' && !c.is_npc) return false;
      if (schoolFilter !== 'ALL' && c.school !== schoolFilter) return false;
      const sm = schoolMetaMap.get(c.school);
      return matchesCharSearch(c, sm?.label || c.school, sm?.label_jp || c.school_jp, query);
    });
  }, [categoryFilter, query, roster.characters, schoolFilter, schoolMetaMap]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim() || t('defaultName');
    onSave(clean, avatarId);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form className="profile-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="guess-modal-header">
          <div>
            <h2>{t('profileModalTitle')}</h2>
            <p>{t('profileModalSubtitle')}</p>
          </div>
          <button
            type="button"
            className="btn-cartoon-close is-light-on-dark"
            onClick={onClose}
            aria-label={t('close')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="profile-modal-top">
          <div className="form-group">
            <label htmlFor="profile-nick-input">{t('yourNickname')}</label>
            <input
              id="profile-nick-input"
              type="text"
              maxLength={20}
              placeholder={t('nicknamePlaceholder')}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </div>
        </div>

        <div className="guess-modal-filters">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              placeholder={t('searchAvatarPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="select-control"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
          >
            <option value="ALL">{t('allSchools')}</option>
            {roster.schools.map((s) => (
              <option key={s.id} value={s.id}>
                {getSchoolDisplayName(s, lang)}
              </option>
            ))}
          </select>

          <div className="profile-category-tabs" role="group">
            {(
              [
                ['all', t('filterAll')],
                ['base', t('filterBase')],
                ['alts', t('filterAlts')],
                ['npcs', t('filterNpcs')],
              ] as Array<[AvatarCategoryFilter, string]>
            ).map(([catId, catLabel]) => (
              <button
                key={catId}
                type="button"
                className={`profile-cat-btn ${categoryFilter === catId ? 'is-active' : ''}`}
                onClick={() => setCategoryFilter(catId)}
              >
                {catLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="profile-avatar-grid">
          {categoryFilter === 'all' && !query.trim() && schoolFilter === 'ALL' && (
            <button
              type="button"
              className={`avatar-pick-item ${avatarId === 'schale' ? 'is-selected' : ''}`}
              onClick={() => setAvatarId('schale')}
            >
              <div className="avatar-pick-thumb is-schale">
                <img src={assetUrl(roster.schale_logo)} alt="SCHALE" />
              </div>
              <span>{t('schaleDefaultAvatar')}</span>
              {avatarId === 'schale' && (
                <span className="avatar-check-dot">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </button>
          )}

          {filteredChars.map((c) => {
            const label = getCharDisplayName(c, lang);
            const altLabel = getAltTypeDisplayName(c, lang);
            const selected = avatarId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                className={`avatar-pick-item ${selected ? 'is-selected' : ''}`}
                onClick={() => setAvatarId(c.id)}
                title={label}
              >
                <div className="avatar-pick-thumb">
                  <img src={assetUrl(c.avatar)} alt={label} loading="lazy" />
                  {altLabel && <em className="avatar-alt-chip">{altLabel}</em>}
                </div>
                <span>{label}</span>
                {selected && (
                  <span className="avatar-check-dot">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="guess-modal-footer">
          <div />
          <div className="guess-footer-btns">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t('cancel')}
            </button>
            <button type="submit" className="btn-game btn-game-yellow">
              <Check size={16} />
              <span>{t('save')}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
