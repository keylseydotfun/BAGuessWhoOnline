import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Users,
  Play,
  LogOut,
  Sliders,
  Sparkles,
  ShieldCheck,
  Shuffle,
  Hand,
  MessageSquare,
  Skull,
  Repeat,
  Lock,
} from 'lucide-react';
import type { RoomOptions, RoomState, RosterData } from '../types';
import { assetUrl, getRoomCodeFromUrl, inviteUrl } from '../utils/paths';

const NICKNAME_STORAGE_KEY = 'ba_gw_nickname_v1';

interface LobbyScreenProps {
  roster: RosterData;
  roomState: RoomState | null;
  connected: boolean;
  reconnecting: boolean;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
  onLeaveRoom: () => void;
  onUpdateName: (name: string) => void;
  onUpdateOptions: (opts: Partial<RoomOptions>) => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  onOpenChat: () => void;
  unreadChat: number;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  roster,
  roomState,
  connected,
  reconnecting,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateName,
  onUpdateOptions,
  onToggleReady,
  onStartGame,
  onOpenChat,
  unreadChat,
}) => {
  const [nickname, setNickname] = useState<string>(() => {
    try {
      return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [joinCode, setJoinCode] = useState<string>(() => getRoomCodeFromUrl() || '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      if (nickname.trim()) {
        localStorage.setItem(NICKNAME_STORAGE_KEY, nickname.trim());
      }
    } catch {
      // ignore
    }
  }, [nickname]);

  const handleCopyInvite = async () => {
    if (!roomState) return;
    try {
      await navigator.clipboard.writeText(inviteUrl(roomState.roomCode));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Lien d’invitation :', inviteUrl(roomState.roomCode));
    }
  };

  // HOME SCREEN
  if (!roomState) {
    const cleanName = nickname.trim() || 'Sensei';
    const hasInviteCode = Boolean(joinCode.trim());

    return (
      <div className="home-layout">
        <div className="ba-diagonal-accent" aria-hidden="true" />

        <header className="home-hero">
          <div className="schale-badge">
            <img src={assetUrl(roster.schale_logo)} alt="SCHALE" className="schale-badge-logo" />
            <span>SHITTIM CHEST // SCHALE 1v1</span>
          </div>
          <h1>
            BLUE ARCHIVE <span>GUESS WHO</span>
          </h1>
          <p className="home-subtitle">
            Duel tactique 1v1 entre deux Senseis —{' '}
            <strong className="tabular">{roster.total}</strong> fiches de Kivotos chargées
            localement.
          </p>
        </header>

        <main className="home-card ba-panel">
          <div className="ba-panel-header">
            <span className="panel-code">AUTH // SENSEI ACCESS</span>
            <div className="connection-pill-row">
              <span className={`conn-dot ${connected ? 'is-online' : 'is-offline'}`} />
              <span className="conn-label">
                {connected
                  ? 'SERVEUR EN LIGNE'
                  : reconnecting
                    ? 'RECONNEXION...'
                    : 'CONNEXION...'}
              </span>
            </div>
          </div>

          <div className="home-card-body">
            <div className="form-group">
              <label htmlFor="nickname-input">IDENTIFIANT SENSEI</label>
              <input
                id="nickname-input"
                type="text"
                maxLength={24}
                placeholder="Ex. Sensei, Arona..."
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>

            <div className="home-actions-split">
              <section className="home-action-box">
                <div className="action-box-tag">OPÉRATION 01</div>
                <h2>CRÉER UN SALON</h2>
                <p>
                  Ouvrez un salon privé 1v1, invitez votre adversaire et configurez les règles du
                  match.
                </p>
                <button
                  type="button"
                  className="btn-skew btn-skew-yellow btn-block"
                  disabled={!connected}
                  onClick={() => onCreateRoom(cleanName)}
                >
                  <span className="btn-skew-inner">
                    <Sparkles size={17} />
                    CRÉER UN SALON 1V1
                  </span>
                </button>
              </section>

              <div className="home-divider">
                <span>VS</span>
              </div>

              <section className="home-action-box">
                <div className="action-box-tag">OPÉRATION 02</div>
                <h2>REJOINDRE UN SALON</h2>
                <p>Saisissez le code à 6 caractères transmis par l’hôte pour entrer en briefing.</p>
                <form
                  className="join-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCode.trim().length >= 4 && connected) {
                      onJoinRoom(joinCode.trim(), cleanName);
                    }
                  }}
                >
                  <input
                    type="text"
                    className="code-input tabular"
                    maxLength={8}
                    placeholder="CODE"
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                  />
                  <button
                    type="submit"
                    className={`btn-skew ${hasInviteCode ? 'btn-skew-yellow' : 'btn-skew-cyan'}`}
                    disabled={!connected || joinCode.trim().length < 4}
                  >
                    <span className="btn-skew-inner">REJOINDRE</span>
                  </button>
                </form>
              </section>
            </div>
          </div>
        </main>

        <footer className="home-footer">
          <span>{roster.schools.length} ACADÉMIES &amp; FACTIONS</span>
          <span>//</span>
          <span>CLIC GAUCHE : ÉLIMINER</span>
          <span>//</span>
          <span>CLIC DROIT : FICHE ÉLÈVE HD</span>
        </footer>
      </div>
    );
  }

  // MATCH PREPARATION LOBBY
  const { me, opponent, options, activeCount, roomCode } = roomState;
  const isHost = me.isHost;
  const opponentConnected = Boolean(opponent && opponent.connected);
  const readyCount = (me.ready ? 1 : 0) + (opponent && opponent.connected && opponent.ready ? 1 : 0);
  const allReady = opponentConnected && readyCount === 2;
  const canStart = isHost && allReady && activeCount >= 2;

  const readyStatusMessage = !opponent
    ? 'En attente d’un second Sensei (1/2 connecté)'
    : !opponent.connected
      ? `${opponent.name} est déconnecté — en attente de reconnexion`
      : readyCount < 2
        ? `En attente que tous les joueurs soient prêts (${readyCount}/2)`
        : 'Tous les joueurs sont prêts (2/2) — Prêt au déploiement !';

  return (
    <div className="lobby-layout">
      <header className="ba-topbar">
        <div className="lobby-brand">
          <div className="topbar-emblem">
            <img src={assetUrl(roster.schale_logo)} alt="SCHALE" />
          </div>
          <div>
            <strong>BLUE ARCHIVE // GUESS WHO</strong>
            <span className="lobby-phase-tag">PRÉPARATION DE MATCH 1V1</span>
          </div>
        </div>

        <div className="lobby-topbar-actions">
          <div className="topbar-room-chip tabular">
            <span>SALON</span>
            <strong>{roomCode}</strong>
          </div>
          <button type="button" className="btn-tactical" onClick={onOpenChat}>
            <MessageSquare size={15} />
            <span>Chat</span>
            {unreadChat > 0 && <span className="unread-pill">{unreadChat}</span>}
          </button>
          <button type="button" className="btn-tactical is-danger" onClick={onLeaveRoom}>
            <LogOut size={15} />
            <span>Quitter</span>
          </button>
        </div>
      </header>

      <main className="lobby-grid">
        {/* LEFT: Briefing / VS Matchup */}
        <section className="ba-panel lobby-players-panel">
          <div className="ba-panel-header">
            <div className="panel-title-inline">
              <Users size={16} />
              <span>ESCOUADE 1V1 ({opponent ? '2/2' : '1/2'})</span>
            </div>
            <span className={`ready-summary-tag ${allReady ? 'is-ok' : ''}`}>
              PRÊTS {readyCount}/2
            </span>
          </div>

          <div className="ba-panel-body">
            <div className="room-code-banner">
              <div>
                <span className="eyebrow">CODE D’ACCÈS SALON</span>
                <div className="room-code-value tabular">{roomCode}</div>
              </div>
              <button type="button" className="btn-skew btn-skew-cyan" onClick={handleCopyInvite}>
                <span className="btn-skew-inner">
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'LIEN COPIÉ' : 'COPIER LE LIEN'}
                </span>
              </button>
            </div>

            <div className="vs-stage">
              {/* PLAYER 1 (ME) */}
              <div className={`player-slot ${me.ready ? 'is-ready' : ''}`}>
                <div className="player-avatar">{me.name.slice(0, 1).toUpperCase()}</div>
                <div className="player-meta">
                  <div className="player-name-edit">
                    <input
                      type="text"
                      maxLength={24}
                      value={nickname || me.name}
                      onChange={(e) => setNickname(e.target.value)}
                      onBlur={() => {
                        const clean = nickname.trim();
                        if (clean && clean !== me.name) onUpdateName(clean);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      aria-label="Modifier votre pseudo"
                    />
                    {me.isHost && <span className="role-badge">HÔTE</span>}
                    <span className="role-badge you-badge">VOUS</span>
                  </div>
                  <span className="player-substatus">Connecté · Prêt à jouer</span>
                </div>
                <span className={`ready-chip ${me.ready ? 'is-ready' : ''}`}>
                  {me.ready ? 'PRÊT' : 'EN ATTENTE'}
                </span>
              </div>

              <div className="vs-bar">
                <span className="vs-diamond">VS</span>
              </div>

              {/* PLAYER 2 (OPPONENT) */}
              {opponent ? (
                <div className={`player-slot ${opponent.ready && opponent.connected ? 'is-ready' : ''}`}>
                  <div className="player-avatar is-opp">
                    {opponent.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="player-meta">
                    <div className="player-name-row">
                      <strong>{opponent.name}</strong>
                      {opponent.isHost && <span className="role-badge">HÔTE</span>}
                    </div>
                    <span className={`player-substatus ${opponent.connected ? '' : 'is-warn'}`}>
                      {opponent.connected ? 'Connecté' : 'Déconnecté (reconnexion en cours...)'}
                    </span>
                  </div>
                  <span
                    className={`ready-chip ${opponent.ready && opponent.connected ? 'is-ready' : ''}`}
                  >
                    {opponent.ready && opponent.connected ? 'PRÊT' : 'EN ATTENTE'}
                  </span>
                </div>
              ) : (
                <div className="player-slot is-empty">
                  <div className="player-avatar is-empty">?</div>
                  <div className="player-meta">
                    <strong>EN ATTENTE D’UN ADVERSAIRE...</strong>
                    <span className="player-substatus">
                      Partagez le lien d’invitation ou le code <code className="tabular">{roomCode}</code>.
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className={`ready-gate-banner ${allReady ? 'is-ready' : ''}`}>
              {allReady ? <ShieldCheck size={16} /> : <Lock size={15} />}
              <span>{readyStatusMessage}</span>
            </div>

            <div className="lobby-cta-bar">
              <button
                type="button"
                className={`btn-skew ${me.ready ? 'btn-skew-success' : 'btn-skew-yellow'}`}
                onClick={onToggleReady}
              >
                <span className="btn-skew-inner">
                  <ShieldCheck size={17} />
                  {me.ready ? 'PRÊT ✓ (ANNULER)' : 'JE SUIS PRÊT'}
                </span>
              </button>

              {isHost ? (
                <button
                  type="button"
                  className="btn-skew btn-skew-yellow"
                  disabled={!canStart}
                  title={readyStatusMessage}
                  onClick={onStartGame}
                >
                  <span className="btn-skew-inner">
                    <Play size={17} />
                    LANCER LA PARTIE
                  </span>
                </button>
              ) : (
                <div className="waiting-host-note">
                  {allReady
                    ? 'Tout le monde est prêt — l’hôte peut lancer le match.'
                    : 'Cliquez sur « JE SUIS PRÊT » pour autoriser le lancement.'}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT: Match Rules & Roster Options */}
        <section className="ba-panel lobby-options-panel">
          <div className="ba-panel-header">
            <div className="panel-title-inline">
              <Sliders size={16} />
              <span>PARAMÈTRES DU MATCH</span>
            </div>
            {!isHost && <span className="readonly-pill">CONFIGURÉ PAR L’HÔTE</span>}
          </div>

          <div className="ba-panel-body">
            <div className="roster-counter-card">
              <div className="roster-counter-number tabular">{activeCount}</div>
              <div>
                <strong>PERSONNAGES ACTIFS SUR LE PLATEAU</strong>
                <p>Synchronisé en temps réel chez les deux Senseis</p>
              </div>
            </div>

            <div className="option-list">
              <label className={`option-row ${!isHost ? 'is-readonly' : ''}`}>
                <div className="option-text">
                  <strong>Inclure les PNJ (femmes uniquement)</strong>
                  <span>Arona, Plana, Rin, Yume, Akira, Suou, Beatrice, etc.</span>
                </div>
                <input
                  type="checkbox"
                  className="ba-switch"
                  checked={options.includeNpc}
                  disabled={!isHost}
                  onChange={(e) => onUpdateOptions({ includeNpc: e.target.checked })}
                />
              </label>

              <label className={`option-row ${!isHost ? 'is-readonly' : ''}`}>
                <div className="option-text">
                  <strong>Inclure les personnages JP uniquement</strong>
                  <span>Élèves sorties sur le serveur JP mais pas encore sur Global.</span>
                </div>
                <input
                  type="checkbox"
                  className="ba-switch"
                  checked={options.includeJp}
                  disabled={!isHost}
                  onChange={(e) => onUpdateOptions({ includeJp: e.target.checked })}
                />
              </label>

              <label className={`option-row ${!isHost ? 'is-readonly' : ''}`}>
                <div className="option-text">
                  <strong>Inclure les collaborations</strong>
                  <span>Hatsune Miku et les personnages Railgun (Tokiwadai / Sakugawa).</span>
                </div>
                <input
                  type="checkbox"
                  className="ba-switch"
                  checked={options.includeCollab}
                  disabled={!isHost}
                  onChange={(e) => onUpdateOptions({ includeCollab: e.target.checked })}
                />
              </label>

              <div className="option-block">
                <div className="option-text">
                  <strong>Choix de la carte secrète</strong>
                  <span>Attribution aléatoire par SCHALE ou sélection secrète libre.</span>
                </div>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={options.secretMode === 'random' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ secretMode: 'random' })}
                  >
                    <Shuffle size={14} />
                    <span>Aléatoire</span>
                  </button>
                  <button
                    type="button"
                    className={options.secretMode === 'manual' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ secretMode: 'manual' })}
                  >
                    <Hand size={14} />
                    <span>Choix libre</span>
                  </button>
                </div>
              </div>

              <div className="option-block">
                <div className="option-text">
                  <strong>Règle sur mauvaise réponse finale</strong>
                  <span>
                    {options.guessMode === 'sudden_death'
                      ? 'Mort subite : la première erreur fait perdre immédiatement.'
                      : 'Jusqu’à trouver : une erreur élimine la carte tentée et passe le tour.'}
                  </span>
                </div>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={options.guessMode === 'sudden_death' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ guessMode: 'sudden_death' })}
                  >
                    <Skull size={14} />
                    <span>Mort subite</span>
                  </button>
                  <button
                    type="button"
                    className={options.guessMode === 'until_found' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ guessMode: 'until_found' })}
                  >
                    <Repeat size={14} />
                    <span>Jusqu’à trouver</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
