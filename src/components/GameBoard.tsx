import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Undo2,
  PanelLeftOpen,
} from 'lucide-react';
import type { Character, RoomState, RosterData } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { assetUrl } from '../utils/paths';
import { getSchoolTheme } from '../utils/schoolThemes';
import { resolveAvatarSrc } from '../utils/profile';
import {
  getCharDisplayName,
  getSchoolDisplayName,
  matchesCharSearch,
} from '../utils/autoEliminate';
import { CharacterCard } from './CharacterCard';
import { CharacterDetailSidebar } from './CharacterDetailSidebar';
import { GuessModal } from './GuessModal';
import { LanguageSwitch } from './LanguageSwitch';

interface GameBoardProps {
  roster: RosterData;
  roomState: RoomState;
  unreadChat: number;
  onPickSecret: (characterId: string) => void;
  onSetEliminatedIds: (characterIds: string[]) => void;
  onEndTurn: () => void;
  onMakeGuess: (characterId: string) => void;
  onRequestRematch: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onOpenChat: () => void;
}

const MAX_UNDO_HISTORY = 20;

export const GameBoard: React.FC<GameBoardProps> = ({
  roster,
  roomState,
  unreadChat,
  onPickSecret,
  onSetEliminatedIds,
  onEndTurn,
  onMakeGuess,
  onRequestRematch,
  onReturnToLobby,
  onLeaveRoom,
  onOpenChat,
}) => {
  const { lang, t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [hideEliminated, setHideEliminated] = useState(false);
  const [secretHidden, setSecretHidden] = useState(false);
  const [inspectedCharId, setInspectedCharId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [guessModalOpen, setGuessModalOpen] = useState(false);
  const [pendingManualPickId, setPendingManualPickId] = useState<string | null>(null);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [dismissedWrongGuessId, setDismissedWrongGuessId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<string[][]>([]);

  const {
    me,
    opponent,
    phase,
    options,
    activeCharacterIds,
    turnPlayerId,
    turnsCompleted,
    turnNumber,
    lastWrongGuess,
    result,
    roomCode,
  } = roomState;

  const isMyTurn = turnPlayerId === me.id;

  useEffect(() => {
    if (phase === 'finished') {
      setResultDismissed(false);
      setGuessModalOpen(false);
    }
    if (phase !== 'choosing') {
      setPendingManualPickId(null);
    }
    if (phase !== 'playing') {
      setUndoStack([]);
      setInspectedCharId(null);
    }
  }, [phase]);

  // Rule #5: Auto-close GuessModal if turn changes away from player
  useEffect(() => {
    if (guessModalOpen && !isMyTurn) {
      setGuessModalOpen(false);
    }
  }, [guessModalOpen, isMyTurn]);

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
        return matchesCharSearch(c, sc.label, sc.label_jp, searchQuery);
      });

      if (visible.length > 0) {
        groups.push({
          schoolId: sc.id,
          label: getSchoolDisplayName(sc, lang),
          logo: sc.logo,
          characters: visible,
          remainingInSchool,
          totalInSchool: allInSchool.length,
        });
      }
    }
    return groups;
  }, [activeCharacters, activeSchools, eliminatedSet, hideEliminated, lang, schoolFilter, searchQuery]);

  const commitEliminatedIds = useCallback(
    (nextIds: string[]) => {
      const snapshot = [...me.eliminatedIds];
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), snapshot]);
      onSetEliminatedIds(nextIds);
    },
    [me.eliminatedIds, onSetEliminatedIds]
  );

  const handleToggleSingle = useCallback(
    (char: Character) => {
      if (phase !== 'playing') return;
      const nextSet = new Set(me.eliminatedIds);
      if (nextSet.has(char.id)) {
        nextSet.delete(char.id);
      } else {
        nextSet.add(char.id);
      }
      commitEliminatedIds(Array.from(nextSet));
    },
    [commitEliminatedIds, me.eliminatedIds, phase]
  );

  const handleEliminateBatch = useCallback(
    (idsToEliminate: string[]) => {
      if (phase !== 'playing' || idsToEliminate.length === 0) return;
      const nextSet = new Set(me.eliminatedIds);
      let added = 0;
      for (const id of idsToEliminate) {
        if (!nextSet.has(id)) {
          nextSet.add(id);
          added += 1;
        }
      }
      if (added > 0) {
        commitEliminatedIds(Array.from(nextSet));
      }
    },
    [commitEliminatedIds, me.eliminatedIds, phase]
  );

  const handleResetAll = useCallback(() => {
    if (phase !== 'playing' || me.eliminatedIds.length === 0) return;
    commitEliminatedIds([]);
  }, [commitEliminatedIds, me.eliminatedIds.length, phase]);

  const handleUndo = useCallback(() => {
    if (phase !== 'playing' || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    onSetEliminatedIds(previous);
  }, [onSetEliminatedIds, phase, undoStack]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'playing') return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, phase, undoStack.length]);

  const mySecretChar = me.secretCharacterId ? charMap.get(me.secretCharacterId) || null : null;

  // Rule #4: Default to showing own secret card whenever no other character is inspected
  const inspectedChar = inspectedCharId ? charMap.get(inspectedCharId) || null : null;
  const sidebarChar = inspectedChar ?? (phase === 'playing' ? mySecretChar : null);
  const isViewingOwnSecret =
    sidebarChar !== null && mySecretChar !== null && sidebarChar.id === mySecretChar.id;

  const pendingManualChar = pendingManualPickId ? charMap.get(pendingManualPickId) || null : null;
  const guessLockedTurn1 = turnNumber < 2;
  const canGuess = phase === 'playing' && !guessLockedTurn1 && isMyTurn;
  const isUntilFound = options.guessMode === 'until_found';

  const guessBtnLabel = guessLockedTurn1
    ? isUntilFound
      ? t('guessBtnTurn2')
      : t('finalAnswerTurn2')
    : !isMyTurn
      ? t('guessBtnOppTurn')
      : isUntilFound
        ? t('guessBtn')
        : t('finalAnswerBtn');

  const guessBtnTooltip = guessLockedTurn1
    ? t('guessLockTurn1Title')
    : !isMyTurn
      ? t('guessLockOppTurnTitle')
      : isUntilFound
        ? t('guessActiveTitle')
        : t('finalAnswerActiveTitle');

  const handleCardClick = (char: Character) => {
    if (phase === 'choosing') {
      if (!me.secretConfirmed) {
        setPendingManualPickId(char.id);
      }
      return;
    }
    if (phase === 'playing') {
      handleToggleSingle(char);
    }
  };

  const handlePreviewChar = useCallback((char: Character) => {
    setInspectedCharId(char.id);
    setMobileSidebarOpen(true);
  }, []);

  const oppSecretChar =
    result && opponent ? charMap.get(result.secrets[opponent.id]) || null : null;
  const guessedChar = result ? charMap.get(result.guessedCharacterId) || null : null;
  const iWon = result ? result.winnerId === me.id : false;

  const showWrongGuessBanner =
    phase === 'playing' && lastWrongGuess && lastWrongGuess.id !== dismissedWrongGuessId;

  const mySecretName = mySecretChar ? getCharDisplayName(mySecretChar, lang) : '';
  const guessedCharName = guessedChar ? getCharDisplayName(guessedChar, lang) : '';
  const wrongGuessDisplayName = lastWrongGuess
    ? lang === 'ja'
      ? lastWrongGuess.characterNameJp || lastWrongGuess.characterName
      : lastWrongGuess.characterName
    : '';

  return (
    <div className="game-layout">
      {/* GAMEPLAY HUD */}
      <header className="game-hud">
        <div className="hud-top-row">
          {/* SECRET CARD WIDGET */}
          <div className="secret-widget">
            {mySecretChar ? (
              <>
                <div
                  className={`secret-thumb-wrap ${secretHidden ? 'is-hidden' : ''}`}
                  onClick={() => {
                    if (!secretHidden) {
                      setInspectedCharId(null);
                      setMobileSidebarOpen(true);
                    }
                  }}
                  title={secretHidden ? t('secretMaskedTitle') : t('yourSecretBanner')}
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
                        alt={mySecretName}
                        style={{
                          transformOrigin: `${mySecretChar.focal_x}% ${mySecretChar.focal_y}%`,
                          transform: `translateX(${(-mySecretChar.focal_x).toFixed(1)}%) scale(${mySecretChar.scale})`,
                        }}
                      />
                    </div>
                  )}
                </div>
                <div className="secret-meta">
                  <span className="secret-label">{t('mySecretCard')}</span>
                  <strong className="secret-name">
                    {secretHidden ? '••••••••' : mySecretName}
                  </strong>
                  <button
                    type="button"
                    className="btn-tiny-dark"
                    onClick={() => setSecretHidden((v) => !v)}
                  >
                    {secretHidden ? <Eye size={12} /> : <EyeOff size={12} />}
                    <span>{secretHidden ? t('show') : t('hide')}</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="secret-meta">
                <span className="secret-label">{t('mySecretCard')}</span>
                <strong className="secret-name">{t('pickingSecret')}</strong>
              </div>
            )}
          </div>

          {/* COUNTERS WITH AVATARS + PROMINENT END TURN BUTTON */}
          <div className="hud-center">
            <div className="counters-pair">
              <div className="counter-chip is-me">
                <img
                  src={resolveAvatarSrc(me.avatarId, roster)}
                  alt=""
                  className="hud-player-avatar"
                />
                <span className="counter-who">{me.name}</span>
                <strong className="tabular">
                  {me.remainingCount}
                  <small>/{activeCharacters.length}</small>
                </strong>
                {isUntilFound && me.failedGuesses > 0 && (
                  <span className="fail-pill tabular" title={t('missesTooltip')}>
                    ✕ {me.failedGuesses}
                  </span>
                )}
              </div>

              <span className="vs-sep">{t('vs')}</span>

              <div className="counter-chip is-opp">
                <img
                  src={resolveAvatarSrc(opponent?.avatarId, roster)}
                  alt=""
                  className="hud-player-avatar"
                />
                <span className="counter-who">
                  {opponent?.name || 'Opponent'}
                  {opponent && !opponent.connected && ` ${t('offlineTag')}`}
                </span>
                <strong className="tabular">
                  {opponent ? opponent.remainingCount : 0}
                  <small>/{activeCharacters.length}</small>
                </strong>
                {isUntilFound && opponent && opponent.failedGuesses > 0 && (
                  <span className="fail-pill tabular" title={t('missesTooltip')}>
                    ✕ {opponent.failedGuesses}
                  </span>
                )}
              </div>
            </div>

            {phase === 'playing' && (
              <div className="turn-controls-row">
                <span className={`turn-pill tabular ${isMyTurn ? 'is-my-turn' : ''}`}>
                  {t('turnBadge', { turn: turnNumber })}
                  {turnNumber === 1 ? ` (${turnsCompleted === 0 ? '1/2' : '2/2'})` : ''}
                </span>

                <button
                  type="button"
                  className={`btn-end-turn ${isMyTurn ? 'is-active-turn' : 'is-waiting-turn'}`}
                  onClick={onEndTurn}
                  title={
                    isMyTurn
                      ? t('endTurnTooltipMy')
                      : t('endTurnTooltipOpp', { name: opponent?.name || '' })
                  }
                >
                  <ArrowRightCircle size={19} />
                  <span>
                    {isMyTurn
                      ? t('endTurnBtn')
                      : t('opponentTurnBtn', { name: opponent?.name || '' })}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT ACTIONS */}
          <div className="hud-actions">
            <LanguageSwitch />

            {phase === 'playing' && (
              <button
                type="button"
                className="btn-game btn-game-yellow"
                disabled={!canGuess}
                title={guessBtnTooltip}
                onClick={() => canGuess && setGuessModalOpen(true)}
              >
                {!canGuess ? <Lock size={16} /> : <Target size={16} />}
                <span>{guessBtnLabel}</span>
              </button>
            )}
            {phase === 'finished' && (
              <button
                type="button"
                className="btn-game btn-game-yellow"
                onClick={() => setResultDismissed(false)}
              >
                <Trophy size={16} />
                <span>{t('resultBtn')}</span>
              </button>
            )}
            <button type="button" className="btn-game btn-game-dark btn-sm" onClick={onOpenChat}>
              <MessageSquare size={15} />
              <span className="hide-mobile">{t('chatBtn')}</span>
              {unreadChat > 0 && <span className="unread-pill">{unreadChat}</span>}
            </button>
            <button
              type="button"
              className="btn-game btn-game-danger-soft btn-sm icon-only"
              onClick={onLeaveRoom}
              title={`${t('leaveBtn')} (${roomCode})`}
              aria-label={t('leaveBtn')}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>

        {/* FILTER & SEARCH STRIP */}
        <div className="hud-filter-row">
          <button
            type="button"
            className="btn-game btn-game-cyan btn-sm mobile-sidebar-trigger"
            onClick={() => setMobileSidebarOpen(true)}
          >
            <PanelLeftOpen size={15} />
            <span>{t('sidebarToggleBtn')}</span>
          </button>

          <div className="search-input-wrap">
            <Search size={14} />
            <input
              type="text"
              placeholder={t('searchBoardPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setSearchQuery('')}
                aria-label={t('close')}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            className="select-control"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            aria-label={t('specSchool')}
          >
            <option value="ALL">
              {t('allSchoolsCount', { count: activeSchools.length })}
            </option>
            {activeSchools.map((s) => (
              <option key={s.id} value={s.id}>
                {getSchoolDisplayName(s, lang)}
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
                <span>{t('hideEliminated')}</span>
              </label>

              <button
                type="button"
                className="btn-game btn-game-white btn-sm"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                title={t('undoTooltip')}
              >
                <Undo2 size={14} />
                <span>{t('undoBtn')}</span>
              </button>

              {me.eliminatedIds.length > 0 && (
                <button
                  type="button"
                  className="btn-game btn-game-soft btn-sm"
                  onClick={handleResetAll}
                >
                  <RotateCcw size={13} />
                  <span>{t('resetAllBtn')}</span>
                </button>
              )}

              <span className="hud-mode-tag">
                {isUntilFound ? t('modePillUntil') : t('modePillSudden')}
              </span>
            </>
          )}
        </div>
      </header>

      {/* WRONG GUESS LIVE BANNER */}
      {showWrongGuessBanner && lastWrongGuess && (
        <div className="wrong-guess-banner" role="status">
          <div className="wrong-guess-banner-inner">
            <AlertTriangle size={17} />
            <span>
              {lastWrongGuess.guesserId === me.id
                ? t('wrongGuessBannerSelf', {
                    name: lastWrongGuess.guesserName,
                    char: wrongGuessDisplayName,
                  })
                : t('wrongGuessBannerOther', {
                    name: lastWrongGuess.guesserName,
                    char: wrongGuessDisplayName,
                  })}
            </span>
            <button
              type="button"
              className="banner-dismiss-btn"
              onClick={() => setDismissedWrongGuessId(lastWrongGuess.id)}
              aria-label={t('close')}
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
                {t('manualPickWaiting', {
                  name: mySecretName,
                  opp: opponent?.name || '',
                })}
              </span>
            </div>
          ) : (
            <div className="choosing-prompt">
              <div>
                <strong>{t('manualPickTitle')}</strong>
                <p>
                  {opponent?.secretConfirmed
                    ? t('manualPickDescOppDone', { opp: opponent.name })
                    : t('manualPickDesc')}
                </p>
              </div>
              {pendingManualChar && (
                <button
                  type="button"
                  className="btn-game btn-game-yellow"
                  onClick={() => {
                    onPickSecret(pendingManualChar.id);
                    setPendingManualPickId(null);
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>
                    {t('manualPickConfirm', {
                      name: getCharDisplayName(pendingManualChar, lang),
                    })}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TWO-COLUMN WORKSPACE: LEFT DETAIL SIDEBAR + RIGHT BOARD */}
      <div className="game-workspace">
        <CharacterDetailSidebar
          character={sidebarChar}
          mySecretChar={mySecretChar}
          isViewingOwnSecret={isViewingOwnSecret}
          secretHidden={secretHidden}
          schaleLogo={roster.schale_logo}
          activeCharacters={activeCharacters}
          schools={activeSchools}
          schoolLogoMap={schoolLogoMap}
          eliminatedSet={eliminatedSet}
          phase={phase}
          includeNpc={options.includeNpc}
          includeAlts={options.includeAlts}
          secretConfirmed={me.secretConfirmed}
          undoCount={undoStack.length}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onCloseCharacter={() => setInspectedCharId(null)}
          onReturnToSecret={() => setInspectedCharId(null)}
          onToggleSecretHidden={() => setSecretHidden((v) => !v)}
          onToggleSingle={handleToggleSingle}
          onPickSecret={(char) => {
            onPickSecret(char.id);
            setPendingManualPickId(null);
          }}
          onEliminateBatch={handleEliminateBatch}
          onUndo={handleUndo}
          onResetAll={handleResetAll}
        />

        <main className="board-container">
          {filteredBySchool.length === 0 ? (
            <div className="empty-state">
              <p>{t('noFilterMatch')}</p>
              <button
                type="button"
                className="btn-game btn-game-cyan"
                onClick={() => {
                  setSearchQuery('');
                  setSchoolFilter('ALL');
                  setHideEliminated(false);
                }}
              >
                {t('resetFilters')}
              </button>
            </div>
          ) : (
            filteredBySchool.map((group) => {
              const theme = getSchoolTheme(group.schoolId);
              return (
                <section key={group.schoolId} className="school-section">
                  <div className="school-header">
                    <div className="school-header-left">
                      <span
                        className="school-header-emblem"
                        style={{ background: theme.badgeBg }}
                      >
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
                          (phase === 'choosing' &&
                            (pendingManualPickId === char.id || me.secretCharacterId === char.id)) ||
                          inspectedCharId === char.id
                        }
                        onSelect={handleCardClick}
                        onPreview={handlePreviewChar}
                      />
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </main>
      </div>

      {/* GUESS MODAL */}
      <GuessModal
        open={guessModalOpen}
        characters={activeCharacters}
        eliminatedIds={eliminatedSet}
        schoolLogoMap={schoolLogoMap}
        schools={activeSchools}
        schaleLogo={roster.schale_logo}
        guessMode={options.guessMode}
        turnNumber={turnNumber}
        isMyTurn={isMyTurn}
        onConfirmGuess={(charId) => {
          setGuessModalOpen(false);
          onMakeGuess(charId);
        }}
        onClose={() => setGuessModalOpen(false)}
      />

      {/* RESULT MODAL */}
      {phase === 'finished' && result && !resultDismissed && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="result-modal">
            <button
              type="button"
              className="btn-cartoon-close modal-top-close"
              onClick={() => setResultDismissed(true)}
              aria-label={t('close')}
            >
              <X size={18} />
            </button>

            <div className={`result-banner ${iWon ? 'is-win' : 'is-lose'}`}>
              <Trophy size={32} />
              <h2>{iWon ? t('victoryTitle') : t('defeatTitle')}</h2>
              <p>
                {result.guesserId === me.id
                  ? result.correct
                    ? t('resultSelfWin', { char: guessedCharName })
                    : t('resultSelfLose', { char: guessedCharName })
                  : result.correct
                    ? t('resultOppWin', { opp: opponent?.name || '', char: guessedCharName })
                    : t('resultOppLose', { opp: opponent?.name || '', char: guessedCharName })}
              </p>
            </div>

            <div className="result-reveal-grid">
              {mySecretChar && (
                <div className="reveal-column">
                  <span className="reveal-label">{t('yourCardLabel', { name: me.name })}</span>
                  <div className="reveal-card-box">
                    <CharacterCard
                      character={mySecretChar}
                      schoolLogo={schoolLogoMap[mySecretChar.school] || 'assets/logos/NPC.svg'}
                      schaleLogo={roster.schale_logo}
                      compact
                      onSelect={handlePreviewChar}
                      onPreview={handlePreviewChar}
                    />
                  </div>
                </div>
              )}

              {oppSecretChar && (
                <div className="reveal-column">
                  <span className="reveal-label">
                    {t('oppCardLabel', { name: opponent?.name || '' })}
                  </span>
                  <div className="reveal-card-box">
                    <CharacterCard
                      character={oppSecretChar}
                      schoolLogo={schoolLogoMap[oppSecretChar.school] || 'assets/logos/NPC.svg'}
                      schaleLogo={roster.schale_logo}
                      compact
                      onSelect={handlePreviewChar}
                      onPreview={handlePreviewChar}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="result-actions">
              <button
                type="button"
                className="btn-game btn-game-yellow btn-lg"
                disabled={me.rematchRequested}
                onClick={onRequestRematch}
              >
                <RefreshCw size={17} />
                <span>
                  {me.rematchRequested
                    ? t('rematchWait', { name: opponent?.name || '' })
                    : opponent?.rematchRequested
                      ? t('rematchAccept')
                      : t('rematchBtn')}
                </span>
              </button>

              {me.isHost && (
                <button
                  type="button"
                  className="btn-game btn-game-cyan btn-lg"
                  onClick={onReturnToLobby}
                >
                  <Sliders size={16} />
                  <span>{t('changeRulesBtn')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
