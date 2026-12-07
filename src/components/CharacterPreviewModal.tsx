import React, { useEffect } from 'react';
import { X, RotateCcw, EyeOff, CheckCircle2 } from 'lucide-react';
import type { Character } from '../types';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';

interface CharacterPreviewModalProps {
  character: Character | null;
  schoolLogo: string;
  eliminated?: boolean;
  actionLabel?: string;
  onAction?: (character: Character) => void;
  onClose: () => void;
}

export const CharacterPreviewModal: React.FC<CharacterPreviewModalProps> = ({
  character,
  schoolLogo,
  eliminated,
  actionLabel,
  onAction,
  onClose,
}) => {
  useEffect(() => {
    if (!character) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [character, onClose]);

  if (!character) return null;

  const theme = getSchoolTheme(character.school);
  const statusLabel = character.is_npc
    ? 'PNJ'
    : character.source === 'jp'
      ? 'JP uniquement'
      : 'Global';

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="preview-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Fermer l’aperçu"
        >
          <X size={20} />
        </button>

        <div className="preview-stage" style={{ background: theme.gradient }}>
          <div className="ba-card-pattern" style={{ backgroundImage: theme.pattern }} />
          <img
            src={assetUrl(schoolLogo)}
            alt=""
            aria-hidden="true"
            className="preview-school-watermark"
          />
          <img
            src={assetUrl(character.sprite)}
            alt={character.name}
            className="preview-full-sprite"
            draggable={false}
          />
        </div>

        <div className="preview-info">
          <div className="preview-header-row">
            <div>
              <h2 className="preview-name">{character.name}</h2>
              <div className="preview-school-row">
                <span className="preview-school-pill" style={{ background: theme.badgeBg }}>
                  <img src={assetUrl(schoolLogo)} alt="" className="preview-pill-logo" />
                  {theme.label}
                </span>
                {character.affiliation && (
                  <span className="preview-affiliation">{character.affiliation}</span>
                )}
              </div>
            </div>
          </div>

          <div className="preview-badges">
            <span
              className={`status-badge ${
                character.is_npc
                  ? 'badge-npc'
                  : character.source === 'jp'
                    ? 'badge-jp'
                    : 'badge-global'
              }`}
            >
              {statusLabel}
            </span>
            {character.is_collab && <span className="status-badge badge-collab">Collaboration</span>}
            {eliminated && <span className="status-badge badge-eliminated">Carte éliminée</span>}
          </div>

          {onAction && actionLabel && (
            <div className="preview-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onAction(character);
                  onClose();
                }}
              >
                {eliminated ? (
                  <RotateCcw size={16} />
                ) : actionLabel.includes('Éliminer') ? (
                  <EyeOff size={16} />
                ) : (
                  <CheckCircle2 size={16} />
                )}
                {actionLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
