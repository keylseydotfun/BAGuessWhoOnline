import React, { useEffect } from 'react';
import { X, RotateCcw, EyeOff, CheckCircle2, Calendar, Ruler, Cake, Building2, Users, Globe } from 'lucide-react';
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

function formatBirthdayFr(raw: string | null): string {
  if (!raw) return '—';
  const m = raw.trim().match(/^([A-Za-z]+)\s+(\d{1,2})$/);
  if (m) {
    const monthFr = MONTHS_FR[m[1].toLowerCase()];
    if (monthFr) return `${Number(m[2])} ${monthFr}`;
  }
  return raw;
}

function formatAgeFr(raw: string | null): string {
  if (!raw) return '—';
  if (/^\d+$/.test(raw.trim())) return `${raw.trim()} ans`;
  return raw;
}

function formatDateFr(iso: string | null): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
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

  const globalDateDisplay = character.is_npc
    ? '—'
    : character.source === 'jp' && !character.release_date_global
      ? 'Non sortie'
      : formatDateFr(character.release_date_global);

  const jpDateDisplay = character.is_npc ? '—' : formatDateFr(character.release_date_jp);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="preview-modal ba-dossier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dossier-topbar">
          <div className="dossier-topbar-title">
            <span className="dossier-code">SCHALE // STUDENT FILE</span>
            <span className="dossier-divider">/</span>
            <span className="dossier-id">{character.id.toUpperCase()}</span>
          </div>
          <button
            type="button"
            className="modal-close-inline is-dark"
            onClick={onClose}
            aria-label="Fermer la fiche"
          >
            <X size={18} />
          </button>
        </div>

        <div className="dossier-body">
          {/* LEFT: Full uncropped standing CG */}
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

          {/* RIGHT: Structured SCHALE student dossier */}
          <div className="preview-info">
            <div className="dossier-identity">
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
                {character.is_collab && (
                  <span className="status-badge badge-collab">Collaboration</span>
                )}
                {eliminated && <span className="status-badge badge-eliminated">Éliminée</span>}
              </div>

              <h2 className="preview-name">{character.name}</h2>

              <div className="preview-school-row">
                <span className="preview-school-pill" style={{ background: theme.badgeBg }}>
                  <img src={assetUrl(schoolLogo)} alt="" className="preview-pill-logo" />
                  {theme.label}
                </span>
              </div>
            </div>

            <div className="dossier-specs">
              <div className="spec-item is-wide">
                <span className="spec-label">
                  <Building2 size={13} /> École
                </span>
                <strong className="spec-val">{theme.label}</strong>
              </div>

              <div className="spec-item is-wide">
                <span className="spec-label">
                  <Users size={13} /> Club / Affiliation
                </span>
                <strong className="spec-val">{character.club_name || '—'}</strong>
              </div>

              <div className="spec-item">
                <span className="spec-label">
                  <Calendar size={13} /> Âge
                </span>
                <strong className="spec-val">{formatAgeFr(character.age)}</strong>
              </div>

              <div className="spec-item">
                <span className="spec-label">
                  <Ruler size={13} /> Taille
                </span>
                <strong className="spec-val">{character.height || '—'}</strong>
              </div>

              <div className="spec-item is-wide">
                <span className="spec-label">
                  <Cake size={13} /> Anniversaire
                </span>
                <strong className="spec-val">{formatBirthdayFr(character.birthday)}</strong>
              </div>

              <div className="spec-item">
                <span className="spec-label">
                  <Globe size={13} /> Sortie JP
                </span>
                <strong className="spec-val tabular">{jpDateDisplay}</strong>
              </div>

              <div className="spec-item">
                <span className="spec-label">
                  <Globe size={13} /> Sortie Globale
                </span>
                <strong
                  className={`spec-val tabular ${
                    globalDateDisplay === 'Non sortie' ? 'is-unreleased' : ''
                  }`}
                >
                  {globalDateDisplay}
                </strong>
              </div>
            </div>

            {onAction && actionLabel && (
              <div className="preview-actions">
                <button
                  type="button"
                  className="btn-skew btn-skew-cyan"
                  onClick={() => {
                    onAction(character);
                    onClose();
                  }}
                >
                  <span className="btn-skew-inner">
                    {eliminated ? (
                      <RotateCcw size={16} />
                    ) : actionLabel.includes('Éliminer') ? (
                      <EyeOff size={16} />
                    ) : (
                      <CheckCircle2 size={16} />
                    )}
                    {actionLabel}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
