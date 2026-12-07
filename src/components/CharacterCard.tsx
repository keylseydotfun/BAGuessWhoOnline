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

    // Keep wide-winged / wide-weapon characters at normal human scale,
    // centered horizontally on their computed upper-body focal_x.
    const spriteHeightPct =
      character.aspect_ratio > 1.35 ? 88 : character.aspect_ratio > 1.05 ? 92 : 95;
    const translateXPct = -(character.focal_x * 100);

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
        aria-label={`${character.name} (${theme.label})${eliminated ? ' — éliminé' : ''}`}
        className={`ba-card ${eliminated ? 'is-eliminated' : ''} ${selected ? 'is-selected' : ''} ${compact ? 'is-compact' : ''}`}
        onClick={() => onSelect(character)}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
      >
        <div className="ba-card-inner">
          {/* FRONT FACE */}
          <div className="ba-card-face ba-card-front" style={{ background: theme.gradient }}>
            <div
              className="ba-card-pattern"
              style={{
                backgroundImage: theme.pattern,
                backgroundSize:
                  character.school === 'Millennium' || character.school === 'SRT' || character.school === 'NPC'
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

            {/* Standing CG sprite centered on focal_x */}
            <div className="ba-card-sprite-wrap">
              <img
                src={assetUrl(character.sprite)}
                alt={character.name}
                className="ba-card-sprite"
                loading="lazy"
                decoding="async"
                draggable={false}
                style={{
                  height: `${spriteHeightPct}%`,
                  transform: `translateX(${translateXPct.toFixed(2)}%)`,
                }}
              />
            </div>

            {/* Bottom readability gradient + full name */}
            <div className="ba-card-scrim" />
            <div className="ba-card-name-wrap">
              <span className="ba-card-name" title={character.name}>
                {character.name}
              </span>
            </div>

            {/* Hover magnifier button */}
            {!compact && (
              <button
                type="button"
                className="ba-card-zoom-btn"
                title="Aperçu agrandi (ou clic droit)"
                aria-label={`Aperçu agrandi de ${character.name}`}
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

          {/* BACK FACE (SCHALE tactical card back) */}
          <div className="ba-card-face ba-card-back">
            <div className="ba-card-back-grid" />
            <div className="ba-card-back-stripe" />
            <img
              src={assetUrl(schaleLogo)}
              alt="SCHALE"
              className="ba-card-back-logo"
              loading="lazy"
              decoding="async"
              draggable={false}
            />
            <span className="ba-card-back-label">SCHALE</span>
            <span className="ba-card-back-name" title={character.name}>
              {character.name}
            </span>
          </div>
        </div>
      </div>
    );
  }
);

CharacterCard.displayName = 'CharacterCard';
