import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  Target,
  MessageSquare,
  RotateCcw,
  ArrowRightCircle,
  Trophy,
  RefreshCw,
  Sliders,
  LogOut,
  CheckCircle2,
  X,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import type { Character, RoomState, RosterData } from '../types';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';
import { CharacterCard } from './CharacterCard';
import { CharacterPreviewModal } from './CharacterPreviewModal';
import { GuessModal } from './GuessModal';

interface GameBoardProps {
  roster: RosterData;
  roomState: RoomState;
  unreadChat: number;
  onPickSecret: (characterId: string) => void;
  onToggleCard: (characterId: string) => void;
  onResetEliminations: () => void;
  onEndTurn: () => void;
  onMakeGuess: (characterId: string) => void;
  onRequestRematch: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onOpenChat: () => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  roster,
  roomState,
  unreadChat,
  onPickSecret,
  onToggleCard,
  onResetEliminations,
  onEndTurn,
  onMakeGuess,
  onRequestRematch,
  onReturnToLobby,
  onLeaveRoom,
  onOpenChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [hideEliminated, setHideEliminated] = useState(false);
  const [secretHidden, setSecretHidden] = useState(false);
  const [previewChar, setPreviewChar] = useState<Character | null>(null);
  const [guessModalOpen, setGuessModalOpen] = useState(false);
  const [pendingManualPickId, setPendingManualPickId] = useState<string | null>(null);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [dismissedWrongGuessId, setDismissedWrongGuessId] = useState<string | null>(null);

  const {
    me,
    opponent,
    phase,
    options,
    activeCharacterIds,
    turnPlayerId,
    turnNumber,
    lastWrongGuess,
    result,
    roomCode,
  } = roomState;

  useEffect(() => {
    if (phase === 'finished') {
      setResultDismissed(false);
      setGuessModalOpen(false);
    }
    if (phase !== 'choosing') {
      setPendingManualPickId(null);
    }
  }, [phase]);

  const schoolLogoMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const sc of roster.schools) {
      map[sc.id] = sc.logo;
    }
    return map;
  }, [roster.schools]);

  const charMap = useMemo(() => {
    const map = new Map<string, Character>();
    for (const c of roster.characters) {
      map.set(c.id, c);
    }
    return map;
  }, [roster.characters]);

  const activeSet = useMemo(() => new Set(activeCharacterIds), [activeCharacterIds]);
  const eliminatedSet = useMemo(() => new Set(me.eliminatedIds), [me.eliminatedIds]);

  const activeCharacters = useMemo(
    () => roster.characters.filter((c) => activeSet.has(c.id)),
    [roster.characters, activeSet]
  );

  const activeSchools = useMemo(() => {
    const present = new Set(activeCharacters.map((c) => c.school));
    return roster.schools.filter((s) => present.has(s.id));
  }, [activeCharacters, roster.schools]);

  const filteredBySchool = useMemo(() => {
    const q = searchQuery
      .trim()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    const groups: Array<{
      schoolId: string;
      label: string;
      logo: string;
      characters: Character[];
      remainingInSchool: number;
      totalInSchool: number;
    }> = [];

    for (const sc of activeSchools) {
      if (schoolFilter !== 'ALL' && sc.id !== schoolFilter) continue;
      const allInSchool = activeCharacters.filter((c) => c.school === sc.id);
      const remainingInSchool = allInSchool.filter((c) => !eliminatedSet.has(c.id)).length;

      const visible = allInSchool.filter((c) => {
        if (hideEliminated && eliminatedSet.has(c.id)) return false;
        if (q) {
          const hay = `${c.name} ${c.short_name} ${sc.label} ${c.school} ${c.club_name || ''} ${c.affiliation}`
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (visible.length > 0) {
        groups.push({
          schoolId: sc.id,
          label: sc.label,
          logo: sc.logo,
          characters: visible,
          remainingInSchool,
          totalInSchool: allInSchool.length,
        });
      }
    }
    return groups;
  }, [activeCharacters, activeSchools, eliminatedSet, hideEliminated, schoolFilter, searchQuery]);

  const mySecretChar = me.secretCharacterId ? charMap.get(me.secretCharacterId) || null : null;
  const pendingManualChar = pendingManualPickId ? charMap.get(pendingManualPickId) || null : null;
  const isMyTurn = turnPlayerId === me.id;
  const guessLockedTurn1 = turnNumber < 2;
  const isUntilFound = options.guessMode === 'until_found';

  const handleCardClick = (char: Character) => {
    if (phase === 'choosing') {
      if (!me.secretConfirmed) {
        setPendingManualPickId(char.id);
      }
      return;
    }
    if (phase === 'playing') {
      onToggleCard(char.id);
    }
  };

  const oppSecretChar =
    result && opponent ? charMap.get(result.secrets[opponent.id]) || null : null;
  const guessedChar = result ? charMap.get(result.guessedCharacterId) || null : null;
  const iWon = result ? result.winnerId === me.id : false;

  const showWrongGuessBanner =
    phase === 'playing' &&
    lastWrongGuess &&
    lastWrongGuess.id !== dismissedWrongGuessId;

  return (
    <div className="game-layout">
      {/* TACTICAL SCHALE HUD */}
      <header className="game-hud">
        <div className="hud-top-row">
          {/* SECRET CARD DOSSIER WIDGET */}
          <div className="secret-widget">
            {mySecretChar ? (
              <>
                <div
                  className={`secret-thumb-wrap ${secretHidden ? 'is-hidden' : ''}`}
                  onClick={() => !secretHidden && setPreviewChar(mySecretChar)}
                  title={
                    secretHidden
                      ? 'Carte masquée'
                      : 'Cliquer pour ouvrir la fiche de votre carte secrète'
                  }
                >
                  {secretHidden ? (
                    <div className="secret-thumb-back">
                      <img src={assetUrl(roster.schale_logo)} alt="SCHALE" />
                    </div>
                  ) : (
                    <div
                      className="secret-thumb-front"
                      style={{ background: getSchoolTheme(mySecretChar.school).gradient }}
                    >
                      <img
                        src={assetUrl(mySecretChar.sprite)}
                        alt={mySecretChar.name}
                        style={{
                          transformOrigin: `${mySecretChar.focal_x}% ${mySecretChar.focal_y}%`,
                          transform: `translateX(${(-mySecretChar.focal_x).toFixed(1)}%) scale(${mySecretChar.scale})`,
                        }}
                      />
                    </div>
                  )}
                </div>
                <div className="secret-meta">
                  <span className="secret-label">DOSSIER SECRET</span>
                  <strong className="secret-name">
                    {secretHidden ? '••••••••' : mySecretChar.name}
                  </strong>
                  <button
                    type="button"
                    className="btn-tiny-dark"
                    onClick={() => setSecretHidden((v) => !v)}
                  >
                    {secretHidden ? <Eye size={12} /> : <EyeOff size={12} />}
                    <span>{secretHidden ? 'Afficher' : 'Masquer'}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="secret-meta">
                <span className="secret-label">DOSSIER SECRET</span>
                <strong className="secret-name">Sélection en cours...</strong>
              </div>
            )}
          </div>

          {/* FACE-TO-FACE COUNTERS + TURN */}
          <div className="hud-center">
            <div className="counters-pair">
              <div className="counter-chip is-me">
                <span className="counter-who">{me.name}</span>
                <strong className="tabular">
                  {me.remainingCount}
                  <small>/{activeCharacters.length}</small>
                </strong>
                {isUntilFound && me.failedGuesses > 0 && (
                  <span className="fail-pill tabular" title="Essais ratés">
                    ✕ {me.failedGuesses}
                  </span>
                )}
              </div>

              <span className="vs-sep">VS</span>

              <div className="counter-chip is-opp">
                <span className="counter-who">
                  {opponent?.name || 'Adversaire'}
                  {opponent && !opponent.connected && ' (off)'}
                </span>
                <strong className="tabular">
                  {opponent ? opponent.remainingCount : 0}
                  <small>/{activeCharacters.length}</small>
                </strong>
                {isUntilFound && opponent && opponent.failedGuesses > 0 && (
                  <span className="fail-pill tabular" title="Essais ratés de l’adversaire">
                    ✕ {opponent.failedGuesses}
                  </span>
                )}
              </div>
            </div>

            {phase === 'playing' && (
              <div className="turn-bar">
                <span className={`turn-pill tabular ${isMyTurn ? 'is-my-turn' : ''}`}>
                  TOUR {turnNumber} · {isMyTurn ? 'VOTRE TOUR' : `TOUR DE ${opponent?.name}`}
                </span>
                <button
                  type="button"
                  className="btn-tactical btn-tactical-sm"
                  onClick={onEndTurn}
                  title="Passer au tour suivant"
                >
                  <ArrowRightCircle size={14} />
                  <span>Fin de tour</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT ACTIONS */}
          <div className="hud-actions">
            {phase === 'playing' && (
              <button
                type="button"
                className="btn-skew btn-skew-yellow"
                disabled={guessLockedTurn1}
                title={
                  guessLockedTurn1
                    ? 'Impossible de deviner au tour 1 — débloqué au tour 2'
                    : 'Proposer une réponse finale'
                }
                onClick={() => !guessLockedTurn1 && setGuessModalOpen(true)}
              >
                <span className="btn-skew-inner">
                  {guessLockedTurn1 ? <Lock size={15} /> : <Target size={16} />}
                  <span>{guessLockedTurn1 ? 'TOUR 2 REQUIS' : 'RÉPONSE FINALE'}</span>
                </span>
              </button>
            )}
            {phase === 'finished' && (
              <button
                type="button"
                className="btn-skew btn-skew-yellow"
                onClick={() => setResultDismissed(false)}
              >
                <span className="btn-skew-inner">
                  <Trophy size={16} />
                  RÉSULTAT
                </span>
              </button>
            )}
            <button type="button" className="btn-tactical" onClick={onOpenChat}>
              <MessageSquare size={15} />
              <span className="hide-mobile">Chat</span>
              {unreadChat > 0 && <span className="unread-pill">{unreadChat}</span>}
            </button>
            <button
              type="button"
              className="btn-tactical is-danger icon-only"
              onClick={onLeaveRoom}
              title={`Quitter le salon ${roomCode}`}
              aria-label="Quitter le salon"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>

        {/* FILTER & SEARCH STRIP */}
        <div className="hud-filter-row">
          <div className="search-input-wrap">
            <Search size={14} />
            <input
              type="text"
              placeholder="Rechercher par nom, école ou club..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer la recherche"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            className="select-control"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            aria-label="Filtrer par école"
          >
            <option value="ALL">Toutes les écoles ({activeSchools.length})</option>
            {activeSchools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          {phase === 'playing' && (
            <>
              <label className="checkbox-pill">
                <input
                  type="checkbox"
                  checked={hideEliminated}
                  onChange={(e) => setHideEliminated(e.target.checked)}
                />
                <span>Masquer éliminées</span>
              </label>

              {me.eliminatedIds.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onResetEliminations}
                  title="Remettre toutes vos cartes face visible"
                >
                  <RotateCcw size={13} />
                  <span>Tout relever</span>
                </button>
              )}

              <span className="hud-mode-tag">
                {isUntilFound ? 'Mode : Jusqu’à trouver' : 'Mode : Mort subite'}
              </span>
            </>
          )}
        </div>
      </header>

      {/* WRONG GUESS LIVE BANNER (UNTIL FOUND MODE) */}
      {showWrongGuessBanner && lastWrongGuess && (
        <div className="wrong-guess-banner" role="status">
          <div className="wrong-guess-banner-inner">
            <AlertTriangle size={17} />
            <span>
              <strong>{lastWrongGuess.guesserName}</strong> a tenté{' '}
              <strong>{lastWrongGuess.characterName}</strong> — <strong>Raté !</strong>{' '}
              {lastWrongGuess.guesserId === me.id
                ? 'La carte a été éliminée de votre plateau et le tour passe à votre adversaire.'
                : 'C’est maintenant à votre tour !'}
            </span>
            <button
              type="button"
              className="banner-dismiss-btn"
              onClick={() => setDismissedWrongGuessId(lastWrongGuess.id)}
              aria-label="Masquer cette notification"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* MANUAL SECRET PICK BANNER */}
      {phase === 'choosing' && (
        <div className="choosing-banner">
          {me.secretConfirmed ? (
            <div className="choosing-waiting">
              <CheckCircle2 size={20} />
              <span>
                Votre dossier secret (<strong>{mySecretChar?.name}</strong>) est verrouillé ! En
                attente de <strong>{opponent?.name}</strong>...
              </span>
            </div>
          ) : (
            <div className="choosing-prompt">
              <div>
                <strong>CHOIX LIBRE DU DOSSIER SECRET</strong>
                <p>
                  Cliquez sur un personnage du plateau ci-dessous pour le sélectionner secrètement
                  {opponent?.secretConfirmed ? ` (${opponent.name} a déjà choisi !)` : '.'}
                </p>
              </div>
              {pendingManualChar && (
                <button
                  type="button"
                  className="btn-skew btn-skew-yellow"
                  onClick={() => {
                    onPickSecret(pendingManualChar.id);
                    setPendingManualPickId(null);
                  }}
                >
                  <span className="btn-skew-inner">
                    <CheckCircle2 size={16} />
                    CONFIRMER : {pendingManualChar.name}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* MAIN BOARD GROUPED BY SCHOOL */}
      <main className="board-container">
        {filteredBySchool.length === 0 ? (
          <div className="empty-state">
            <p>Aucun personnage trouvé avec ces filtres.</p>
            <button
              type="button"
              className="btn-skew btn-skew-cyan"
              onClick={() => {
                setSearchQuery('');
                setSchoolFilter('ALL');
                setHideEliminated(false);
              }}
            >
              <span className="btn-skew-inner">RÉINITIALISER LES FILTRES</span>
            </button>
          </div>
        ) : (
          filteredBySchool.map((group) => {
            const theme = getSchoolTheme(group.schoolId);
            return (
              <section key={group.schoolId} className="school-section">
                <div className="school-header">
                  <div className="school-header-left">
                    <span className="school-header-emblem" style={{ background: theme.badgeBg }}>
                      <img src={assetUrl(group.logo)} alt="" aria-hidden="true" />
                    </span>
                    <h2>{group.label}</h2>
                  </div>
                  <div className="school-header-line" />
                  <span className="school-header-count tabular">
                    {phase === 'playing'
                      ? `${group.remainingInSchool} / ${group.totalInSchool}`
                      : `${group.totalInSchool}`}
                  </span>
                </div>

                <div className="cards-grid">
                  {group.characters.map((char) => (
                    <CharacterCard
                      key={char.id}
                      character={char}
                      schoolLogo={group.logo}
                      schaleLogo={roster.schale_logo}
                      eliminated={phase === 'playing' && eliminatedSet.has(char.id)}
                      selected={
                        phase === 'choosing' &&
                        (pendingManualPickId === char.id || me.secretCharacterId === char.id)
                      }
                      onSelect={handleCardClick}
                      onPreview={setPreviewChar}
                    />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </main>

      {/* ENRICHED STUDENT DOSSIER MODAL */}
      <CharacterPreviewModal
        character={previewChar}
        schoolLogo={previewChar ? schoolLogoMap[previewChar.school] || 'assets/logos/NPC.svg' : ''}
        eliminated={previewChar ? eliminatedSet.has(previewChar.id) : false}
        actionLabel={
          phase === 'playing' && previewChar
            ? eliminatedSet.has(previewChar.id)
              ? 'REMETTRE FACE VISIBLE'
              : 'ÉLIMINER CETTE CARTE'
            : phase === 'choosing' && !me.secretConfirmed && previewChar
              ? 'CHOISIR COMME CARTE SECRÈTE'
              : undefined
        }
        onAction={
          phase === 'playing'
            ? (c) => onToggleCard(c.id)
            : phase === 'choosing' && !me.secretConfirmed
              ? (c) => {
                  onPickSecret(c.id);
                  setPendingManualPickId(null);
                }
              : undefined
        }
        onClose={() => setPreviewChar(null)}
      />

      {/* FINAL GUESS MODAL */}
      <GuessModal
        open={guessModalOpen}
        characters={activeCharacters}
        eliminatedIds={eliminatedSet}
        schoolLogoMap={schoolLogoMap}
        schools={activeSchools}
        schaleLogo={roster.schale_logo}
        guessMode={options.guessMode}
        turnNumber={turnNumber}
        onConfirmGuess={(charId) => {
          setGuessModalOpen(false);
          onMakeGuess(charId);
        }}
        onClose={() => setGuessModalOpen(false)}
      />

      {/* END OF GAME RESULT MODAL */}
      {phase === 'finished' && result && !resultDismissed && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="result-modal">
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => setResultDismissed(true)}
              aria-label="Voir le plateau"
            >
              <X size={20} />
            </button>

            <div className={`result-banner ${iWon ? 'is-win' : 'is-lose'}`}>
              <Trophy size={30} />
              <h2>{iWon ? 'MISSION ACCOMPLIE !' : 'DÉFAITE !'}</h2>
              <p>
                {result.guesserId === me.id ? (
                  result.correct ? (
                    <>
                      Vous avez identifié <strong>{guessedChar?.name}</strong> !
                    </>
                  ) : (
                    <>
                      Vous avez proposé <strong>{guessedChar?.name}</strong> — mauvaise cible (mort
                      subite).
                    </>
                  )
                ) : result.correct ? (
                  <>
                    <strong>{opponent?.name}</strong> a identifié votre carte secrète (
                    <strong>{guessedChar?.name}</strong>).
                  </>
                ) : (
                  <>
                    <strong>{opponent?.name}</strong> a proposé <strong>{guessedChar?.name}</strong>{' '}
                    et s’est trompé !
                  </>
                )}
              </p>
            </div>

            <div className="result-reveal-grid">
              {mySecretChar && (
                <div className="reveal-column">
                  <span className="reveal-label">VOTRE CARTE ({me.name})</span>
                  <div className="reveal-card-box">
                    <CharacterCard
                      character={mySecretChar}
                      schoolLogo={schoolLogoMap[mySecretChar.school] || 'assets/logos/NPC.svg'}
                      schaleLogo={roster.schale_logo}
                      compact
                      onSelect={setPreviewChar}
                      onPreview={setPreviewChar}
                    />
                  </div>
                </div>
              )}

              {oppSecretChar && (
                <div className="reveal-column">
                  <span className="reveal-label">
                    CARTE DE {opponent?.name?.toUpperCase() || 'L’ADVERSAIRE'}
                  </span>
                  <div className="reveal-card-box">
                    <CharacterCard
                      character={oppSecretChar}
                      schoolLogo={schoolLogoMap[oppSecretChar.school] || 'assets/logos/NPC.svg'}
                      schaleLogo={roster.schale_logo}
                      compact
                      onSelect={setPreviewChar}
                      onPreview={setPreviewChar}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="result-actions">
              <button
                type="button"
                className="btn-skew btn-skew-yellow"
                disabled={me.rematchRequested}
                onClick={onRequestRematch}
              >
                <span className="btn-skew-inner">
                  <RefreshCw size={16} />
                  {me.rematchRequested
                    ? `EN ATTENTE DE ${opponent?.name?.toUpperCase()}...`
                    : opponent?.rematchRequested
                      ? 'ACCEPTER LA REVANCHE'
                      : 'REVANCHE'}
                </span>
              </button>

              {me.isHost && (
                <button
                  type="button"
                  className="btn-skew btn-skew-cyan"
                  onClick={onReturnToLobby}
                >
                  <span className="btn-skew-inner">
                    <Sliders size={15} />
                    OPTIONS DU SALON
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
