import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, Target, AlertTriangle } from 'lucide-react';
import type { Character, SchoolMeta } from '../types';
import { CharacterCard } from './CharacterCard';

interface GuessModalProps {
  open: boolean;
  characters: Character[];
  eliminatedIds: Set<string>;
  schoolLogoMap: Record<string, string>;
  schools: SchoolMeta[];
  schaleLogo: string;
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
        const hay = `${c.name} ${c.short_name} ${c.school} ${c.affiliation}`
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

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="guess-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guess-modal-header">
          <div className="guess-modal-title-group">
            <Target size={22} className="accent-icon" />
            <div>
              <h2>Proposer une réponse finale</h2>
              <p>Choisissez le personnage secret de votre adversaire.</p>
            </div>
          </div>
          <button type="button" className="modal-close-inline" onClick={onClose} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>

        <div className="guess-modal-filters">
          <div className="search-input-wrap">
            <Search size={16} />
            <input
              type="text"
              placeholder="Rechercher par nom..."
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
          <div className="guess-warning">
            <AlertTriangle size={16} />
            <span>
              {selectedChar ? (
                <>
                  Proposition : <strong>{selectedChar.name}</strong>. En cas d’erreur, l’adversaire
                  gagne !
                </>
              ) : (
                'Sélectionnez un personnage ci-dessus. Une mauvaise réponse donne la victoire à l’adversaire.'
              )}
            </span>
          </div>
          <div className="guess-footer-btns">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={!selectedChar}
              onClick={() => selectedChar && onConfirmGuess(selectedChar.id)}
            >
              <Target size={16} />
              Valider ma réponse
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
