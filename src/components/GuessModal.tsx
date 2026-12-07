import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, Target, AlertTriangle, Info } from 'lucide-react';
import type { Character, GuessMode, SchoolMeta } from '../types';
import { CharacterCard } from './CharacterCard';

interface GuessModalProps {
  open: boolean;
  characters: Character[];
  eliminatedIds: Set<string>;
  schoolLogoMap: Record<string, string>;
  schools: SchoolMeta[];
  schaleLogo: string;
  guessMode: GuessMode;
  turnNumber: number;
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
  onConfirmGuess,
  onClose,
}) => {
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

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return characters.filter((c) => {
      if (onlyRemaining && eliminatedIds.has(c.id)) return false;
      if (schoolFilter !== 'ALL' && c.school !== schoolFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.short_name} ${c.school} ${c.club_name || ''} ${c.affiliation}`
          .normalize('NFKD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [characters, eliminatedIds, onlyRemaining, query, schoolFilter]);

  const selectedChar = useMemo(
    () => characters.find((c) => c.id === selectedId) || null,
    [characters, selectedId]
  );

  if (!open) return null;

  const isSuddenDeath = guessMode === 'sudden_death';
  const lockedTurn1 = turnNumber < 2;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="guess-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guess-modal-header">
          <div className="guess-modal-title-group">
            <div className="guess-icon-badge">
              <Target size={20} />
            </div>
            <div>
              <h2>PROPOSER UNE RÉPONSE FINALE</h2>
              <p>
                Mode actif :{' '}
                <strong>
                  {isSuddenDeath ? 'Mort subite (défaite si faux)' : 'Jouer jusqu’à trouver'}
                </strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-inline is-dark"
            onClick={onClose}
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="guess-modal-filters">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              placeholder="Rechercher par nom, école ou club..."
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
            <option value="ALL">Toutes les écoles</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <label className="checkbox-pill">
            <input
              type="checkbox"
              checked={onlyRemaining}
              onChange={(e) => setOnlyRemaining(e.target.checked)}
            />
            <span>Restantes uniquement</span>
          </label>
        </div>

        <div className="guess-modal-grid">
          {filtered.length === 0 ? (
            <div className="empty-state-small">
              Aucun personnage ne correspond à ce filtre.
              {onlyRemaining && (
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => setOnlyRemaining(false)}
                >
                  Afficher aussi les cartes éliminées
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
              {lockedTurn1 ? (
                'La réponse finale est verrouillée au tour 1 — débloquée à partir du tour 2.'
              ) : isSuddenDeath ? (
                selectedChar ? (
                  <>
                    <strong>Mort subite :</strong> vous proposez <strong>{selectedChar.name}</strong>.
                    En cas d’erreur, la défaite est immédiate !
                  </>
                ) : (
                  <>
                    <strong>Mode Mort subite :</strong> une mauvaise réponse fait immédiatement
                    perdre la partie et révèle les deux cartes.
                  </>
                )
              ) : selectedChar ? (
                <>
                  <strong>Jusqu’à trouver :</strong> si <strong>{selectedChar.name}</strong> est
                  incorrect, la carte sera éliminée et le tour passera à l’adversaire.
                </>
              ) : (
                <>
                  <strong>Mode Jusqu’à trouver :</strong> en cas d’erreur, la carte tentée est
                  éliminée automatiquement et le tour passe à l’adversaire.
                </>
              )}
            </span>
          </div>
          <div className="guess-footer-btns">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button
              type="button"
              className={`btn-skew ${isSuddenDeath ? 'btn-skew-danger' : 'btn-skew-yellow'}`}
              disabled={!selectedChar || lockedTurn1}
              onClick={() => selectedChar && !lockedTurn1 && onConfirmGuess(selectedChar.id)}
            >
              <span className="btn-skew-inner">
                <Target size={16} />
                CONFIRMER
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
