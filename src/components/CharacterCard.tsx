import React from 'react';
import { Search, Check } from 'lucide-react';
import type { Character } from '../types';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';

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
    const theme = getSchoolTheme(character.school);

    // Framing values come directly from roster.json (auto-computed or FRAMING_OVERRIDES)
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
      ? 'COLLAB'
      : character.is_npc
        ? 'PNJ'
        : character.source === 'jp'
          ? 'JP'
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
        aria-label={`${character.name} (${theme.label})${eliminated ? ' — éliminée' : ''}`}
        title={eliminated ? `${character.name} (Éliminée — cliquer pour réafficher)` : character.name}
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

            {/* White academy logo top-right */}
            <img
              src={assetUrl(schoolLogo)}
              alt=""
              aria-hidden="true"
              className="ba-card-school-logo"
              loading="lazy"
              decoding="async"
            />

            {/* Status micro-tag top-left */}
            {showTag && !compact && <span className={`ba-card-tag ${tagClass}`}>{tagText}</span>}

            {/* Standing CG sprite centered using focal_x, focal_y & scale */}
            <div className="ba-card-sprite-wrap">
              <img
                src={assetUrl(character.sprite)}
                alt={character.name}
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

            {/* Bottom readability gradient + full name */}
            <div className="ba-card-scrim" />
            <div className="ba-card-name-wrap">
              <span className="ba-card-name">{character.name}</span>
            </div>

            {/* Hover magnifier button */}
            {!compact && (
              <button
                type="button"
                className="ba-card-zoom-btn"
                title="Fiche élève & aperçu HD (ou clic droit)"
                aria-label={`Fiche détaillée de ${character.name}`}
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

          {/* OPAQUE SCHALE BACK FACE (Eliminated) */}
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
              <span>ÉLIMINÉE</span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

CharacterCard.displayName = 'CharacterCard';
