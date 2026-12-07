import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  RotateCcw,
  EyeOff,
  CheckCircle2,
  Calendar,
  Ruler,
  Cake,
  Building2,
  Users,
  Globe,
  Undo2,
  Wand2,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { Character, RoomPhase, SchoolMeta } from '../types';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';
import {
  formatAgeFr,
  formatBirthdayFr,
  formatDateFr,
  formatMonthFr,
  getAgeMatches,
  getClubMatches,
  getDateMatches,
  getHeightMatches,
  getSchoolMatches,
  parseAge,
  parseHeightCm,
  parseIsoDate,
} from '../utils/autoEliminate';

interface CharacterDetailSidebarProps {
  character: Character | null;
  activeCharacters: Character[];
  schools: SchoolMeta[];
  schoolLogoMap: Record<string, string>;
  eliminatedSet: Set<string>;
  phase: RoomPhase;
  secretConfirmed: boolean;
  undoCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCloseCharacter: () => void;
  onToggleSingle: (character: Character) => void;
  onPickSecret: (character: Character) => void;
  onEliminateBatch: (ids: string[]) => void;
  onUndo: () => void;
  onResetAll: () => void;
}

type AutoTab = 'school' | 'club' | 'age' | 'height' | 'jp' | 'gl';

export const CharacterDetailSidebar: React.FC<CharacterDetailSidebarProps> = ({
  character,
  activeCharacters,
  schools,
  schoolLogoMap,
  eliminatedSet,
  phase,
  secretConfirmed,
  undoCount,
  mobileOpen,
  onCloseMobile,
  onCloseCharacter,
  onToggleSingle,
  onPickSecret,
  onEliminateBatch,
  onUndo,
  onResetAll,
}) => {
  const [autoOpen, setAutoOpen] = useState(true);
  const [autoTab, setAutoTab] = useState<AutoTab>('school');
  const [selectedSchool, setSelectedSchool] = useState<string>('');
  const [selectedClub, setSelectedClub] = useState<string>('');
  const [ageInput, setAgeInput] = useState<string>('16');
  const [heightInput, setHeightInput] = useState<string>('155');
  const [jpDateInput, setJpDateInput] = useState<string>('2023-01-01');
  const [glDateInput, setGlDateInput] = useState<string>('2023-06-01');

  const clubList = useMemo(() => {
    const set = new Set<string>();
    for (const c of activeCharacters) {
      if (c.club_name) set.add(c.club_name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [activeCharacters]);

  useEffect(() => {
    if (schools.length > 0 && !schools.some((s) => s.id === selectedSchool)) {
      setSelectedSchool(schools[0].id);
    }
  }, [schools, selectedSchool]);

  useEffect(() => {
    if (clubList.length > 0 && !clubList.includes(selectedClub)) {
      setSelectedClub(clubList[0]);
    }
  }, [clubList, selectedClub]);

  const isPlaying = phase === 'playing';
  const charEliminated = character ? eliminatedSet.has(character.id) : false;

  // Compute 1-click matches from inspected character
  const charQuickActions = useMemo(() => {
    if (!character || !isPlaying) return null;
    const theme = getSchoolTheme(character.school);
    const sameSchool = getSchoolMatches(activeCharacters, eliminatedSet, character.school, 'same');
    const otherSchools = getSchoolMatches(activeCharacters, eliminatedSet, character.school, 'other');
    const sameClub = getClubMatches(activeCharacters, eliminatedSet, character.club_name);

    const parsedAge = parseAge(character.age);
    const ageLt = getAgeMatches(activeCharacters, eliminatedSet, parsedAge, 'lt');
    const ageEq = getAgeMatches(activeCharacters, eliminatedSet, parsedAge, 'eq');
    const ageGt = getAgeMatches(activeCharacters, eliminatedSet, parsedAge, 'gt');

    const parsedHeight = parseHeightCm(character.height);
    const heightLt = getHeightMatches(activeCharacters, eliminatedSet, parsedHeight, 'lt');
    const heightEq = getHeightMatches(activeCharacters, eliminatedSet, parsedHeight, 'eq');
    const heightGt = getHeightMatches(activeCharacters, eliminatedSet, parsedHeight, 'gt');

    const jpIso = parseIsoDate(character.release_date_jp);
    const jpLt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'lt');
    const jpEq = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'eq');
    const jpMonth = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'same_month');
    const jpGt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpIso, 'gt');

    const glIso = parseIsoDate(character.release_date_global);
    const glLt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'lt');
    const glEq = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'eq');
    const glMonth = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'same_month');
    const glGt = getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glIso, 'gt');

    return {
      schoolLabel: theme.label,
      sameSchool,
      otherSchools,
      sameClub,
      parsedAge,
      ageLt,
      ageEq,
      ageGt,
      parsedHeight,
      heightLt,
      heightEq,
      heightGt,
      jpIso,
      jpLt,
      jpEq,
      jpMonth,
      jpGt,
      glIso,
      glLt,
      glEq,
      glMonth,
      glGt,
    };
  }, [activeCharacters, character, eliminatedSet, isPlaying]);

  // Compute matches for standalone Auto-Elimination tool
  const freeMatches = useMemo(() => {
    if (!isPlaying) return null;
    const ageNum = ageInput.trim() === '' ? null : Number(ageInput);
    const heightNum = heightInput.trim() === '' ? null : Number(heightInput);

    return {
      schoolSame: getSchoolMatches(activeCharacters, eliminatedSet, selectedSchool, 'same'),
      schoolOther: getSchoolMatches(activeCharacters, eliminatedSet, selectedSchool, 'other'),
      clubSame: getClubMatches(activeCharacters, eliminatedSet, selectedClub || null),
      ageLt: getAgeMatches(activeCharacters, eliminatedSet, ageNum, 'lt'),
      ageEq: getAgeMatches(activeCharacters, eliminatedSet, ageNum, 'eq'),
      ageGt: getAgeMatches(activeCharacters, eliminatedSet, ageNum, 'gt'),
      heightLt: getHeightMatches(activeCharacters, eliminatedSet, heightNum, 'lt'),
      heightEq: getHeightMatches(activeCharacters, eliminatedSet, heightNum, 'eq'),
      heightGt: getHeightMatches(activeCharacters, eliminatedSet, heightNum, 'gt'),
      jpLt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'lt'),
      jpEq: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'eq'),
      jpMonth: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'same_month'),
      jpYear: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'same_year'),
      jpGt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_jp', jpDateInput, 'gt'),
      glLt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'lt'),
      glEq: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'eq'),
      glMonth: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'same_month'),
      glYear: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'same_year'),
      glGt: getDateMatches(activeCharacters, eliminatedSet, 'release_date_global', glDateInput, 'gt'),
    };
  }, [
    activeCharacters,
    ageInput,
    eliminatedSet,
    glDateInput,
    heightInput,
    isPlaying,
    jpDateInput,
    selectedClub,
    selectedSchool,
  ]);

  const schoolLabelOf = (id: string) =>
    schools.find((s) => s.id === id)?.label || getSchoolTheme(id).label;

  return (
    <>
      {mobileOpen && <div className="sidebar-mobile-backdrop" onClick={onCloseMobile} />}
      <aside className={`detail-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`}>
        <div className="sidebar-mobile-header">
          <strong>Fiche &amp; Élimination auto</strong>
          <button
            type="button"
            className="btn-cartoon-close"
            onClick={onCloseMobile}
            aria-label="Fermer le panneau"
          >
            <X size={16} />
          </button>
        </div>

        {/* UNDO / RESET TOOLBAR */}
        {isPlaying && (
          <div className="sidebar-undo-bar">
            <button
              type="button"
              className="btn-game btn-game-white btn-sm"
              disabled={undoCount === 0}
              onClick={onUndo}
              title="Annuler la dernière action (Ctrl+Z)"
            >
              <Undo2 size={14} />
              <span>Annuler</span>
              {undoCount > 0 && <span className="undo-badge tabular">{undoCount}</span>}
              <kbd className="kbd-hint">Ctrl+Z</kbd>
            </button>

            {eliminatedSet.size > 0 && (
              <button
                type="button"
                className="btn-game btn-game-soft btn-sm"
                onClick={onResetAll}
                title="Remettre toutes les cartes face visible"
              >
                <RotateCcw size={13} />
                <span>Tout relever</span>
              </button>
            )}
          </div>
        )}

        {/* INSPECTED CHARACTER DOSSIER */}
        <section className="sidebar-card">
          {!character ? (
            <div className="sidebar-empty-inspect">
              <div className="empty-inspect-icon">
                <Search size={22} />
              </div>
              <h3>Inspecter une élève</h3>
              <p>
                Fais un <strong>clic droit</strong> (ou clique sur la loupe 🔍) sur n’importe quelle
                carte pour afficher sa fiche complète et éliminer ses caractéristiques en 1 clic !
              </p>
            </div>
          ) : (
            <div className="sidebar-dossier">
              {(() => {
                const theme = getSchoolTheme(character.school);
                const schoolLogo = schoolLogoMap[character.school] || 'assets/logos/NPC.svg';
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
                const jpDateDisplay = character.is_npc
                  ? '—'
                  : formatDateFr(character.release_date_jp);

                return (
                  <>
                    <div className="dossier-mini-head">
                      <span>Fiche d’élève</span>
                      <button
                        type="button"
                        className="btn-cartoon-close"
                        onClick={onCloseCharacter}
                        aria-label="Fermer la fiche"
                        title="Fermer la fiche"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    <div className="sidebar-portrait-stage" style={{ background: theme.gradient }}>
                      <div className="ba-card-pattern" style={{ backgroundImage: theme.pattern }} />
                      <img
                        src={assetUrl(schoolLogo)}
                        alt=""
                        aria-hidden="true"
                        className="sidebar-school-watermark"
                      />
                      <img
                        src={assetUrl(character.sprite)}
                        alt={character.name}
                        className="sidebar-full-sprite"
                        draggable={false}
                      />
                    </div>

                    <div className="sidebar-identity">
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
                          <span className="status-badge badge-collab">Collab</span>
                        )}
                        {isPlaying && charEliminated && (
                          <span className="status-badge badge-eliminated">Éliminée</span>
                        )}
                      </div>

                      <h3 className="sidebar-char-name">{character.name}</h3>

                      <span className="preview-school-pill" style={{ background: theme.badgeBg }}>
                        <img src={assetUrl(schoolLogo)} alt="" className="preview-pill-logo" />
                        {theme.label}
                      </span>
                    </div>

                    <div className="sidebar-specs-grid">
                      <div className="spec-item is-wide">
                        <span className="spec-label">
                          <Building2 size={12} /> École
                        </span>
                        <strong className="spec-val">{theme.label}</strong>
                      </div>

                      <div className="spec-item is-wide">
                        <span className="spec-label">
                          <Users size={12} /> Club / Affiliation
                        </span>
                        <strong className="spec-val">{character.club_name || '—'}</strong>
                      </div>

                      <div className="spec-item">
                        <span className="spec-label">
                          <Calendar size={12} /> Âge
                        </span>
                        <strong className="spec-val">{formatAgeFr(character.age)}</strong>
                      </div>

                      <div className="spec-item">
                        <span className="spec-label">
                          <Ruler size={12} /> Taille
                        </span>
                        <strong className="spec-val">{character.height || '—'}</strong>
                      </div>

                      <div className="spec-item is-wide">
                        <span className="spec-label">
                          <Cake size={12} /> Anniversaire
                        </span>
                        <strong className="spec-val">{formatBirthdayFr(character.birthday)}</strong>
                      </div>

                      <div className="spec-item">
                        <span className="spec-label">
                          <Globe size={12} /> Sortie JP
                        </span>
                        <strong className="spec-val tabular">{jpDateDisplay}</strong>
                      </div>

                      <div className="spec-item">
                        <span className="spec-label">
                          <Globe size={12} /> Sortie Globale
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

                    {isPlaying && (
                      <button
                        type="button"
                        className={`btn-game btn-block ${
                          charEliminated ? 'btn-game-cyan' : 'btn-game-yellow'
                        }`}
                        onClick={() => onToggleSingle(character)}
                      >
                        {charEliminated ? <RotateCcw size={15} /> : <EyeOff size={15} />}
                        <span>
                          {charEliminated ? 'Relever cette carte' : 'Éliminer cette carte'}
                        </span>
                      </button>
                    )}

                    {phase === 'choosing' && !secretConfirmed && (
                      <button
                        type="button"
                        className="btn-game btn-game-yellow btn-block"
                        onClick={() => onPickSecret(character)}
                      >
                        <CheckCircle2 size={15} />
                        <span>Choisir comme carte secrète</span>
                      </button>
                    )}

                    {/* 1-CLICK QUICK ELIMINATION FROM THIS CHARACTER */}
                    {isPlaying && charQuickActions && (
                      <div className="quick-char-actions">
                        <div className="quick-char-title">
                          <Wand2 size={13} />
                          <span>Éliminer depuis cette fiche</span>
                        </div>

                        <div className="quick-group">
                          <span className="quick-group-label">École ({charQuickActions.schoolLabel})</span>
                          <div className="quick-btn-row">
                            <button
                              type="button"
                              className="btn-auto"
                              disabled={charQuickActions.sameSchool.length === 0}
                              onClick={() => onEliminateBatch(charQuickActions.sameSchool)}
                            >
                              Éliminer {charQuickActions.schoolLabel}{' '}
                              <span className="neg-count tabular">
                                (-{charQuickActions.sameSchool.length})
                              </span>
                            </button>
                            <button
                              type="button"
                              className="btn-auto is-keep"
                              disabled={charQuickActions.otherSchools.length === 0}
                              onClick={() => onEliminateBatch(charQuickActions.otherSchools)}
                            >
                              Garder cette école{' '}
                              <span className="neg-count tabular">
                                (-{charQuickActions.otherSchools.length})
                              </span>
                            </button>
                          </div>
                        </div>

                        {character.club_name && (
                          <div className="quick-group">
                            <span className="quick-group-label">Club ({character.club_name})</span>
                            <div className="quick-btn-row">
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.sameClub.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.sameClub)}
                              >
                                Éliminer ce club{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.sameClub.length})
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {charQuickActions.parsedAge !== null && (
                          <div className="quick-group">
                            <span className="quick-group-label">
                              Âge ({charQuickActions.parsedAge} ans)
                            </span>
                            <div className="quick-btn-row">
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.ageLt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.ageLt)}
                              >
                                &lt; {charQuickActions.parsedAge}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.ageLt.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.ageEq.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.ageEq)}
                              >
                                = {charQuickActions.parsedAge}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.ageEq.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.ageGt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.ageGt)}
                              >
                                &gt; {charQuickActions.parsedAge}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.ageGt.length})
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {charQuickActions.parsedHeight !== null && (
                          <div className="quick-group">
                            <span className="quick-group-label">
                              Taille ({charQuickActions.parsedHeight} cm)
                            </span>
                            <div className="quick-btn-row">
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.heightLt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.heightLt)}
                              >
                                &lt; {charQuickActions.parsedHeight}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.heightLt.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.heightEq.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.heightEq)}
                              >
                                = {charQuickActions.parsedHeight}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.heightEq.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.heightGt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.heightGt)}
                              >
                                &gt; {charQuickActions.parsedHeight}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.heightGt.length})
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {charQuickActions.jpIso && (
                          <div className="quick-group">
                            <span className="quick-group-label">
                              Sortie JP ({formatDateFr(charQuickActions.jpIso)})
                            </span>
                            <div className="quick-btn-row">
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.jpLt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.jpLt)}
                              >
                                Avant{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.jpLt.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.jpEq.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.jpEq)}
                              >
                                Même date{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.jpEq.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.jpMonth.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.jpMonth)}
                              >
                                {formatMonthFr(charQuickActions.jpIso)}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.jpMonth.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.jpGt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.jpGt)}
                              >
                                Après{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.jpGt.length})
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        {charQuickActions.glIso && (
                          <div className="quick-group">
                            <span className="quick-group-label">
                              Sortie Globale ({formatDateFr(charQuickActions.glIso)})
                            </span>
                            <div className="quick-btn-row">
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.glLt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.glLt)}
                              >
                                Avant{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.glLt.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.glEq.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.glEq)}
                              >
                                Même date{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.glEq.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.glMonth.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.glMonth)}
                              >
                                {formatMonthFr(charQuickActions.glIso)}{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.glMonth.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                className="btn-auto"
                                disabled={charQuickActions.glGt.length === 0}
                                onClick={() => onEliminateBatch(charQuickActions.glGt)}
                              >
                                Après{' '}
                                <span className="neg-count tabular">
                                  (-{charQuickActions.glGt.length})
                                </span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </section>

        {/* STANDALONE AUTO-ELIMINATION TOOLBOX */}
        {isPlaying && freeMatches && (
          <section className="sidebar-card auto-elim-card">
            <button
              type="button"
              className="auto-elim-header"
              onClick={() => setAutoOpen((v) => !v)}
            >
              <span className="auto-elim-title">
                <Wand2 size={15} />
                <span>Élimination auto</span>
              </span>
              {autoOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {autoOpen && (
              <div className="auto-elim-body">
                <div className="auto-tabs">
                  {(
                    [
                      ['school', 'École'],
                      ['club', 'Club'],
                      ['age', 'Âge'],
                      ['height', 'Taille'],
                      ['jp', 'Sortie JP'],
                      ['gl', 'Sortie GL'],
                    ] as Array<[AutoTab, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`auto-tab ${autoTab === id ? 'is-active' : ''}`}
                      onClick={() => setAutoTab(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {autoTab === 'school' && (
                  <div className="auto-controls">
                    <select
                      className="select-control"
                      value={selectedSchool}
                      onChange={(e) => setSelectedSchool(e.target.value)}
                    >
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <div className="quick-btn-row">
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.schoolSame.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.schoolSame)}
                      >
                        Éliminer {schoolLabelOf(selectedSchool)}{' '}
                        <span className="neg-count tabular">
                          (-{freeMatches.schoolSame.length})
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto is-keep"
                        disabled={freeMatches.schoolOther.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.schoolOther)}
                      >
                        Garder uniquement{' '}
                        <span className="neg-count tabular">
                          (-{freeMatches.schoolOther.length})
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {autoTab === 'club' && (
                  <div className="auto-controls">
                    <select
                      className="select-control"
                      value={selectedClub}
                      onChange={(e) => setSelectedClub(e.target.value)}
                    >
                      {clubList.map((cl) => (
                        <option key={cl} value={cl}>
                          {cl}
                        </option>
                      ))}
                    </select>
                    <div className="quick-btn-row">
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.clubSame.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.clubSame)}
                      >
                        Éliminer ce club{' '}
                        <span className="neg-count tabular">
                          (-{freeMatches.clubSame.length})
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {autoTab === 'age' && (
                  <div className="auto-controls">
                    <div className="auto-input-row">
                      <label htmlFor="auto-age-input">Âge (ans)</label>
                      <input
                        id="auto-age-input"
                        type="number"
                        min={10}
                        max={30}
                        value={ageInput}
                        onChange={(e) => setAgeInput(e.target.value)}
                      />
                    </div>
                    <div className="quick-btn-row">
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.ageLt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.ageLt)}
                      >
                        &lt; {ageInput || '?'}{' '}
                        <span className="neg-count tabular">(-{freeMatches.ageLt.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.ageEq.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.ageEq)}
                      >
                        = {ageInput || '?'}{' '}
                        <span className="neg-count tabular">(-{freeMatches.ageEq.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.ageGt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.ageGt)}
                      >
                        &gt; {ageInput || '?'}{' '}
                        <span className="neg-count tabular">(-{freeMatches.ageGt.length})</span>
                      </button>
                    </div>
                  </div>
                )}

                {autoTab === 'height' && (
                  <div className="auto-controls">
                    <div className="auto-input-row">
                      <label htmlFor="auto-height-input">Taille (cm)</label>
                      <input
                        id="auto-height-input"
                        type="number"
                        min={110}
                        max={200}
                        value={heightInput}
                        onChange={(e) => setHeightInput(e.target.value)}
                      />
                    </div>
                    <div className="quick-btn-row">
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.heightLt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.heightLt)}
                      >
                        &lt; {heightInput || '?'} cm{' '}
                        <span className="neg-count tabular">
                          (-{freeMatches.heightLt.length})
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.heightEq.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.heightEq)}
                      >
                        = {heightInput || '?'} cm{' '}
                        <span className="neg-count tabular">
                          (-{freeMatches.heightEq.length})
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.heightGt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.heightGt)}
                      >
                        &gt; {heightInput || '?'} cm{' '}
                        <span className="neg-count tabular">
                          (-{freeMatches.heightGt.length})
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {autoTab === 'jp' && (
                  <div className="auto-controls">
                    <div className="auto-input-row">
                      <label htmlFor="auto-jp-date">Date JP</label>
                      <input
                        id="auto-jp-date"
                        type="date"
                        value={jpDateInput}
                        onChange={(e) => setJpDateInput(e.target.value)}
                      />
                    </div>
                    <div className="quick-btn-row">
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.jpLt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.jpLt)}
                      >
                        Avant{' '}
                        <span className="neg-count tabular">(-{freeMatches.jpLt.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.jpEq.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.jpEq)}
                      >
                        Même date{' '}
                        <span className="neg-count tabular">(-{freeMatches.jpEq.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.jpMonth.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.jpMonth)}
                      >
                        Même mois{' '}
                        <span className="neg-count tabular">(-{freeMatches.jpMonth.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.jpYear.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.jpYear)}
                      >
                        Même année{' '}
                        <span className="neg-count tabular">(-{freeMatches.jpYear.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.jpGt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.jpGt)}
                      >
                        Après{' '}
                        <span className="neg-count tabular">(-{freeMatches.jpGt.length})</span>
                      </button>
                    </div>
                  </div>
                )}

                {autoTab === 'gl' && (
                  <div className="auto-controls">
                    <div className="auto-input-row">
                      <label htmlFor="auto-gl-date">Date Globale</label>
                      <input
                        id="auto-gl-date"
                        type="date"
                        value={glDateInput}
                        onChange={(e) => setGlDateInput(e.target.value)}
                      />
                    </div>
                    <div className="quick-btn-row">
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.glLt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.glLt)}
                      >
                        Avant{' '}
                        <span className="neg-count tabular">(-{freeMatches.glLt.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.glEq.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.glEq)}
                      >
                        Même date{' '}
                        <span className="neg-count tabular">(-{freeMatches.glEq.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.glMonth.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.glMonth)}
                      >
                        Même mois{' '}
                        <span className="neg-count tabular">(-{freeMatches.glMonth.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.glYear.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.glYear)}
                      >
                        Même année{' '}
                        <span className="neg-count tabular">(-{freeMatches.glYear.length})</span>
                      </button>
                      <button
                        type="button"
                        className="btn-auto"
                        disabled={freeMatches.glGt.length === 0}
                        onClick={() => onEliminateBatch(freeMatches.glGt)}
                      >
                        Après{' '}
                        <span className="neg-count tabular">(-{freeMatches.glGt.length})</span>
                      </button>
                    </div>
                  </div>
                )}

                <p className="auto-safeguard-note">
                  Les personnages sans valeur connue (ex. PNJ) ne sont jamais touchés par les filtres
                  numériques ou de date.
                </p>
              </div>
            )}
          </section>
        )}
      </aside>
    </>
  );
};
