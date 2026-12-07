import React from 'react';
import { Search, Check } from 'lucide-react';
import type { Character } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';
import { getCharDisplayName } from '../utils/autoEliminate';

interface CharacterCardProps {
  character: Character;
  schoolLogo: string;
  schaleLogo: string;
  eliminated?: boolean;
  selected?: boolean;
  compact?: boolean;
  onSelect: (character: Character) => void;
  onPreview: (character: Character) => void;
}

export const CharacterCard: React.FC<CharacterCardProps> = React.memo(
  ({
    character,
    schoolLogo,
    schaleLogo,
    eliminated = false,
    selected = false,
    compact = false,
    onSelect,
    onPreview,
  }) => {
    const { lang, t } = useLanguage();
    const theme = getSchoolTheme(character.school);
    const displayName = getCharDisplayName(character, lang);
    const schoolLabel = lang === 'ja' ? character.school_jp : theme.label;

    const focalX = typeof character.focal_x === 'number' ? character.focal_x : 50;
    const focalY = typeof character.focal_y === 'number' ? character.focal_y : 24;
    const scale = typeof character.scale === 'number' ? character.scale : 1;

    const handleContextMenu = (e: React.MouseEvent) => {
      e.preventDefault();
      onPreview(character);
    };

    const handleZoomClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      onPreview(character);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect(character);
      }
    };

    const showTag = character.is_npc || character.source === 'jp' || character.is_collab;
    const tagText = character.is_collab
      ? t('tagCollab')
      : character.is_npc
        ? t('tagNpc')
        : character.source === 'jp'
          ? t('tagJp')
          : '';
    const tagClass = character.is_collab
      ? 'tag-collab'
      : character.is_npc
        ? 'tag-npc'
        : 'tag-jp';

    return (
      <div
        role="button"
        tabIndex={0}
        aria-pressed={eliminated}
        aria-label={`${displayName} (${schoolLabel})${eliminated ? ` — ${t('tagEliminated')}` : ''}`}
        title={
          eliminated ? t('cardEliminatedTitle', { name: displayName }) : displayName
        }
        className={`ba-card ${eliminated ? 'is-eliminated' : ''} ${selected ? 'is-selected' : ''} ${compact ? 'is-compact' : ''}`}
        onClick={() => onSelect(character)}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
      >
        <div className="ba-card-inner">
          {/* FRONT FACE */}
          <div className="card-face card-front" style={{ background: theme.gradient }}>
            <div
              className="ba-card-pattern"
              style={{
                backgroundImage: theme.pattern,
                backgroundSize:
                  character.school === 'Millennium' ||
                  character.school === 'SRT' ||
                  character.school === 'NPC'
                    ? '20px 20px'
                    : 'auto',
              }}
            />
            <div className="ba-card-gloss" />

            <img
              src={assetUrl(schoolLogo)}
              alt=""
              aria-hidden="true"
              className="ba-card-school-logo"
              loading="lazy"
              decoding="async"
            />

            {showTag && !compact && <span className={`ba-card-tag ${tagClass}`}>{tagText}</span>}

            <div className="ba-card-sprite-wrap">
              <img
                src={assetUrl(character.sprite)}
                alt={displayName}
                className="ba-card-sprite"
                loading="lazy"
                decoding="async"
                draggable={false}
                style={{
                  objectPosition: `${focalX}% ${focalY}%`,
                  transformOrigin: `${focalX}% ${focalY}%`,
                  transform: `translateX(${(-focalX).toFixed(2)}%) scale(${scale})`,
                }}
              />
            </div>

            <div className="ba-card-scrim" />
            <div className="ba-card-name-wrap">
              <span className="ba-card-name">{displayName}</span>
            </div>

            {!compact && (
              <button
                type="button"
                className="ba-card-zoom-btn"
                title={t('cardInspectTitle')}
                aria-label={displayName}
                onClick={handleZoomClick}
              >
                <Search size={13} strokeWidth={2.5} />
              </button>
            )}

            {selected && (
              <div className="ba-card-selected-badge">
                <Check size={14} strokeWidth={3} />
              </div>
            )}
          </div>

          {/* OPAQUE SCHALE BACK FACE */}
          <div className="card-face card-back" aria-hidden={!eliminated}>
            <div className="card-back-grid" />
            <div className="card-back-tri-tl" />
            <div className="card-back-tri-br" />
            <div className="card-back-ring">
              <img
                src={assetUrl(schaleLogo)}
                alt="SCHALE"
                className="card-back-logo"
                loading="lazy"
                decoding="async"
                draggable={false}
              />
            </div>
            <div className="card-back-stamp">
              <span>{t('cardEliminatedStamp')}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

CharacterCard.displayName = 'CharacterCard';
