import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, Target, AlertTriangle, Info } from 'lucide-react';
import type { Character, GuessMode, SchoolMeta } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { CharacterCard } from './CharacterCard';
import {
  getCharDisplayName,
  getSchoolDisplayName,
  matchesCharSearch,
} from '../utils/autoEliminate';

interface GuessModalProps {
  open: boolean;
  characters: Character[];
  eliminatedIds: Set<string>;
  schoolLogoMap: Record<string, string>;
  schools: SchoolMeta[];
  schaleLogo: string;
  guessMode: GuessMode;
  turnNumber: number;
  isMyTurn: boolean;
  onConfirmGuess: (characterId: string) => void;
  onClose: () => void;
}

export const GuessModal: React.FC<GuessModalProps> = ({
  open,
  characters,
  eliminatedIds,
  schoolLogoMap,
  schools,
  schaleLogo,
  guessMode,
  turnNumber,
  isMyTurn,
  onConfirmGuess,
  onClose,
}) => {
  const { lang, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [onlyRemaining, setOnlyRemaining] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSchoolFilter('ALL');
      setOnlyRemaining(true);
      setSelectedId(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const schoolMetaMap = useMemo(() => {
    return new Map(schools.map((s) => [s.id, s]));
  }, [schools]);

  const filtered = useMemo(() => {
    return characters.filter((c) => {
      if (onlyRemaining && eliminatedIds.has(c.id)) return false;
      if (schoolFilter !== 'ALL' && c.school !== schoolFilter) return false;
      const sm = schoolMetaMap.get(c.school);
      return matchesCharSearch(c, sm?.label || c.school, sm?.label_jp || c.school_jp, query);
    });
  }, [characters, eliminatedIds, onlyRemaining, query, schoolFilter, schoolMetaMap]);

  const selectedChar = useMemo(
    () => characters.find((c) => c.id === selectedId) || null,
    [characters, selectedId]
  );

  if (!open) return null;

  const isSuddenDeath = guessMode === 'sudden_death';
  const lockedTurn1 = turnNumber < 2;
  const blocked = lockedTurn1 || !isMyTurn;
  const selectedName = selectedChar ? getCharDisplayName(selectedChar, lang) : '';

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="guess-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guess-modal-header">
          <div className="guess-modal-title-group">
            <div className="guess-icon-badge">
              <Target size={20} />
            </div>
            <div>
              <h2>
                {isSuddenDeath ? t('guessModalTitleSudden') : t('guessModalTitleUntil')}
              </h2>
              <p>
                {t('guessModalModeLabel', {
                  mode: isSuddenDeath ? t('guessModeSudden') : t('guessModeUntil'),
                })}
              </p>
            </div>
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

        <div className="guess-modal-filters">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              placeholder={t('searchBoardPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>

          <select
            className="select-control"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
          >
            <option value="ALL">{t('allSchools')}</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {getSchoolDisplayName(s, lang)}
              </option>
            ))}
          </select>

          <label className="checkbox-pill">
            <input
              type="checkbox"
              checked={onlyRemaining}
              onChange={(e) => setOnlyRemaining(e.target.checked)}
            />
            <span>{t('remainingOnly')}</span>
          </label>
        </div>

        <div className="guess-modal-grid">
          {filtered.length === 0 ? (
            <div className="empty-state-small">
              {t('noGuessMatch')}
              {onlyRemaining && (
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => setOnlyRemaining(false)}
                >
                  {t('showEliminatedInGuess')}
                </button>
              )}
            </div>
          ) : (
            filtered.map((char) => (
              <CharacterCard
                key={char.id}
                character={char}
                schoolLogo={schoolLogoMap[char.school] || 'assets/logos/NPC.svg'}
                schaleLogo={schaleLogo}
                selected={selectedId === char.id}
                compact
                onSelect={() => setSelectedId(char.id)}
                onPreview={() => setSelectedId(char.id)}
              />
            ))
          )}
        </div>

        <div className="guess-modal-footer">
          <div className={`guess-notice ${isSuddenDeath ? 'is-danger' : 'is-info'}`}>
            {isSuddenDeath ? <AlertTriangle size={17} /> : <Info size={17} />}
            <span>
              {lockedTurn1
                ? t('guessNoticeTurn1')
                : !isMyTurn
                  ? t('guessNoticeNotTurn')
                  : isSuddenDeath
                    ? selectedChar
                      ? t('guessNoticeSuddenSelected', { name: selectedName })
                      : t('guessNoticeSuddenDefault')
                    : selectedChar
                      ? t('guessNoticeUntilSelected', { name: selectedName })
                      : t('guessNoticeUntilDefault')}
            </span>
          </div>
          <div className="guess-footer-btns">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className={`btn-game ${isSuddenDeath ? 'btn-game-danger' : 'btn-game-yellow'}`}
              disabled={!selectedChar || blocked}
              onClick={() => selectedChar && !blocked && onConfirmGuess(selectedChar.id)}
            >
              <Target size={16} />
              <span>{isSuddenDeath ? t('confirmSuddenBtn') : t('confirmUntilBtn')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
