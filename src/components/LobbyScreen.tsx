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
  BellRing,
  X,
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
  const [dismissedAlertId, setDismissedAlertId] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (nickname.trim()) {
        localStorage.setItem(NICKNAME_STORAGE_KEY, nickname.trim());
      }
    } catch {
      // ignore
    }
  }, [nickname]);

  const rulesAlert = roomState?.rulesChangedAlert ?? null;
  useEffect(() => {
    if (!rulesAlert) return;
    const timer = window.setTimeout(() => {
      setDismissedAlertId(rulesAlert.id);
    }, 12000);
    return () => clearTimeout(timer);
  }, [rulesAlert]);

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
            <span>SCHALE • DUEL 1v1</span>
          </div>
          <h1>
            BLUE ARCHIVE <span>GUESS WHO</span>
          </h1>
          <p className="home-subtitle">
            Le Qui est-ce multijoueur entre amis —{' '}
            <strong className="tabular">{roster.total}</strong> élèves et PNJ de Kivotos prêts sur
            le plateau !
          </p>
        </header>

        <main className="home-card ba-panel">
          <div className="ba-panel-header">
            <span className="panel-title-inline">Bienvenue, Sensei !</span>
            <div className="connection-pill-row">
              <span className={`conn-dot ${connected ? 'is-online' : 'is-offline'}`} />
              <span className="conn-label">
                {connected
                  ? 'Serveur en ligne'
                  : reconnecting
                    ? 'Reconnexion...'
                    : 'Connexion...'}
              </span>
            </div>
          </div>

          <div className="home-card-body">
            <div className="form-group">
              <label htmlFor="nickname-input">Ton pseudo</label>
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
                <div className="action-box-tag">NOUVEAU SALON</div>
                <h2>Créer une partie</h2>
                <p>
                  Ouvre un salon privé 1v1, invite ton adversaire et choisis tes règles de jeu.
                </p>
                <button
                  type="button"
                  className="btn-game btn-game-yellow btn-lg btn-block"
                  disabled={!connected}
                  onClick={() => onCreateRoom(cleanName)}
                >
                  <Sparkles size={18} />
                  <span>Créer une partie 1v1</span>
                </button>
              </section>

              <div className="home-divider">
                <span>VS</span>
              </div>

              <section className="home-action-box">
                <div className="action-box-tag">INVITATION</div>
                <h2>Rejoindre une partie</h2>
                <p>Entre le code à 6 caractères partagé par ton ami pour entrer dans le salon.</p>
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
                    className={`btn-game btn-lg ${hasInviteCode ? 'btn-game-yellow' : 'btn-game-cyan'}`}
                    disabled={!connected || joinCode.trim().length < 4}
                  >
                    <span>Rejoindre</span>
                  </button>
                </form>
              </section>
            </div>
          </div>
        </main>

        <footer className="home-footer">
          <span>{roster.schools.length} académies &amp; factions</span>
          <span>•</span>
          <span>Clic gauche : retourner</span>
          <span>•</span>
          <span>Clic droit / 🔍 : fiche complète</span>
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

  const showRulesChangedBanner =
    !isHost && !me.ready && rulesAlert && rulesAlert.id !== dismissedAlertId;

  const readyStatusMessage = !opponent
    ? 'En attente d’un second joueur (1/2 connecté)'
    : !opponent.connected
      ? `${opponent.name} est déconnecté — reconnexion attendue`
      : readyCount < 2
        ? `En attente que tous les joueurs soient prêts (${readyCount}/2)`
        : 'Tous les joueurs sont prêts (2/2) — On peut lancer !';

  return (
    <div className="lobby-layout">
      <header className="ba-topbar">
        <div className="lobby-brand">
          <div className="topbar-emblem">
            <img src={assetUrl(roster.schale_logo)} alt="SCHALE" />
          </div>
          <div>
            <strong>Blue Archive • Guess Who</strong>
            <span className="lobby-phase-tag">Salon de jeu 1v1</span>
          </div>
        </div>

        <div className="lobby-topbar-actions">
          <div className="topbar-room-chip tabular">
            <span>Salon</span>
            <strong>{roomCode}</strong>
          </div>
          <button type="button" className="btn-game btn-game-dark btn-sm" onClick={onOpenChat}>
            <MessageSquare size={15} />
            <span>Chat</span>
            {unreadChat > 0 && <span className="unread-pill">{unreadChat}</span>}
          </button>
          <button
            type="button"
            className="btn-game btn-game-danger-soft btn-sm"
            onClick={onLeaveRoom}
          >
            <LogOut size={15} />
            <span>Quitter</span>
          </button>
        </div>
      </header>

      {showRulesChangedBanner && rulesAlert && (
        <div className="rules-changed-alert" role="status">
          <BellRing size={18} />
          <span>{rulesAlert.message}</span>
          <button
            type="button"
            className="banner-dismiss-btn"
            onClick={() => setDismissedAlertId(rulesAlert.id)}
            aria-label="Fermer l’alerte"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <main className="lobby-grid">
        {/* LEFT: Players & VS */}
        <section className="ba-panel lobby-players-panel">
          <div className="ba-panel-header">
            <div className="panel-title-inline">
              <Users size={16} />
              <span>Joueurs ({opponent ? '2/2' : '1/2'})</span>
            </div>
            <span className={`ready-summary-tag ${allReady ? 'is-ok' : ''}`}>
              Prêts {readyCount}/2
            </span>
          </div>

          <div className="ba-panel-body">
            <div className="room-code-banner">
              <div>
                <span className="eyebrow">CODE DU SALON</span>
                <div className="room-code-value tabular">{roomCode}</div>
              </div>
              <button type="button" className="btn-game btn-game-cyan" onClick={handleCopyInvite}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? 'Lien copié !' : 'Copier le lien'}</span>
              </button>
            </div>

            <div className="vs-stage">
              {/* ME */}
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
                    {me.isHost && <span className="role-badge">Hôte</span>}
                    <span className="role-badge you-badge">Vous</span>
                  </div>
                  <span className="player-substatus">Connecté</span>
                </div>
                <span className={`ready-chip ${me.ready ? 'is-ready' : ''}`}>
                  {me.ready ? 'Prêt !' : 'En attente'}
                </span>
              </div>

              <div className="vs-bar">
                <span className="vs-diamond">VS</span>
              </div>

              {/* OPPONENT */}
              {opponent ? (
                <div
                  className={`player-slot ${opponent.ready && opponent.connected ? 'is-ready' : ''}`}
                >
                  <div className="player-avatar is-opp">
                    {opponent.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="player-meta">
                    <div className="player-name-row">
                      <strong>{opponent.name}</strong>
                      {opponent.isHost && <span className="role-badge">Hôte</span>}
                    </div>
                    <span className={`player-substatus ${opponent.connected ? '' : 'is-warn'}`}>
                      {opponent.connected ? 'Connecté' : 'Déconnecté (reconnexion en cours...)'}
                    </span>
                  </div>
                  <span
                    className={`ready-chip ${opponent.ready && opponent.connected ? 'is-ready' : ''}`}
                  >
                    {opponent.ready && opponent.connected ? 'Prêt !' : 'En attente'}
                  </span>
                </div>
              ) : (
                <div className="player-slot is-empty">
                  <div className="player-avatar is-empty">?</div>
                  <div className="player-meta">
                    <strong>En attente d’un adversaire...</strong>
                    <span className="player-substatus">
                      Partage le lien d’invitation ou le code{' '}
                      <code className="tabular">{roomCode}</code>.
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className={`ready-gate-banner ${allReady ? 'is-ready' : ''}`}>
              {allReady ? <ShieldCheck size={17} /> : <Lock size={15} />}
              <span>{readyStatusMessage}</span>
            </div>

            <div className="lobby-cta-bar">
              <button
                type="button"
                className={`btn-game btn-lg ${me.ready ? 'btn-game-success' : 'btn-game-yellow'}`}
                onClick={onToggleReady}
              >
                <ShieldCheck size={18} />
                <span>{me.ready ? 'Prêt ✓ (annuler)' : 'Je suis prêt !'}</span>
              </button>

              {isHost ? (
                <button
                  type="button"
                  className="btn-game btn-game-yellow btn-lg"
                  disabled={!canStart}
                  title={readyStatusMessage}
                  onClick={onStartGame}
                >
                  <Play size={18} />
                  <span>Lancer la partie</span>
                </button>
              ) : (
                <div className="waiting-host-note">
                  {allReady
                    ? 'Tout le monde est prêt — l’hôte peut lancer !'
                    : 'Clique sur « Je suis prêt ! » pour valider les règles.'}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT: Rules & Roster Options */}
        <section className="ba-panel lobby-options-panel">
          <div className="ba-panel-header">
            <div className="panel-title-inline">
              <Sliders size={16} />
              <span>Règles de la partie</span>
            </div>
            {!isHost && <span className="readonly-pill">Réglé par l’hôte</span>}
          </div>

          <div className="ba-panel-body">
            <div className="roster-counter-card">
              <div className="roster-counter-number tabular">{activeCount}</div>
              <div>
                <strong>Personnages sur le plateau</strong>
                <p>Mis à jour en direct chez les deux joueurs</p>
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
                  <span>Élèves sorties au Japon mais pas encore sur Global.</span>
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
                  <span>Tirage aléatoire ou sélection secrète libre sur le plateau.</span>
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
                  <strong>Règle en cas de mauvaise réponse</strong>
                  <span>
                    {options.guessMode === 'sudden_death'
                      ? 'Mort subite : la première erreur fait perdre la partie.'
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
