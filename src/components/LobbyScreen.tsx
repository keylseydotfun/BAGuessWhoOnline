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
      // fallback prompt
      window.prompt('Lien d’invitation :', inviteUrl(roomState.roomCode));
    }
  };

  // HOME SCREEN (not in a room yet)
  if (!roomState) {
    const cleanName = nickname.trim() || 'Sensei';
    const hasInviteCode = Boolean(joinCode.trim());

    return (
      <div className="home-layout">
        <div className="home-bg-decor" aria-hidden="true" />
        <header className="home-hero">
          <div className="schale-badge">
            <img src={assetUrl(roster.schale_logo)} alt="SCHALE" className="schale-badge-logo" />
            <span>SCHALE // 1v1 DUEL</span>
          </div>
          <h1>
            Blue Archive <span>Guess Who</span>
          </h1>
          <p className="home-subtitle">
            Qui est-ce multijoueur en temps réel entre 2 joueurs humains —{' '}
            <strong>{roster.total} personnages</strong> de Kivotos prêts sur le plateau.
          </p>
        </header>

        <main className="home-card">
          <div className="connection-pill-row">
            <span className={`conn-dot ${connected ? 'is-online' : 'is-offline'}`} />
            <span className="conn-label">
              {connected
                ? 'Serveur temps réel connecté'
                : reconnecting
                  ? 'Reconnexion au serveur...'
                  : 'Connexion au serveur...'}
            </span>
          </div>

          <div className="form-group">
            <label htmlFor="nickname-input">Votre pseudo</label>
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
              <h2>Créer un salon</h2>
              <p>Générez un code privé à partager avec votre adversaire et configurez le roster.</p>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={!connected}
                onClick={() => onCreateRoom(cleanName)}
              >
                <Sparkles size={18} />
                Créer un salon 1v1
              </button>
            </section>

            <div className="home-divider">
              <span>OU</span>
            </div>

            <section className="home-action-box">
              <h2>Rejoindre un salon</h2>
              <p>Entrez le code à 6 caractères envoyé par votre ami.</p>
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
                  className="code-input"
                  maxLength={8}
                  placeholder="CODE 6 CAR."
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                />
                <button
                  type="submit"
                  className={`btn btn-lg ${hasInviteCode ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={!connected || joinCode.trim().length < 4}
                >
                  Rejoindre
                </button>
              </form>
            </section>
          </div>
        </main>

        <footer className="home-footer">
          <span>{roster.schools.length} académies &amp; factions</span>
          <span>•</span>
          <span>Confidentialité serveur garantie</span>
          <span>•</span>
          <span>Clic gauche : retourner · Clic droit : aperçu HD</span>
        </footer>
      </div>
    );
  }

  // LOBBY WAITING ROOM
  const { me, opponent, options, activeCount, roomCode } = roomState;
  const isHost = me.isHost;
  const bothPresent = Boolean(opponent);
  const canStart = isHost && bothPresent && activeCount >= 2;

  return (
    <div className="lobby-layout">
      <header className="lobby-topbar">
        <div className="lobby-brand">
          <img src={assetUrl(roster.schale_logo)} alt="SCHALE" className="topbar-logo" />
          <div>
            <strong>Blue Archive Guess Who</strong>
            <span className="lobby-phase-tag">Salon d’attente 1v1</span>
          </div>
        </div>

        <div className="lobby-topbar-actions">
          <button type="button" className="btn btn-ghost" onClick={onOpenChat}>
            <MessageSquare size={16} />
            <span>Chat</span>
            {unreadChat > 0 && <span className="unread-pill">{unreadChat}</span>}
          </button>
          <button type="button" className="btn btn-ghost danger-text" onClick={onLeaveRoom}>
            <LogOut size={16} />
            <span>Quitter</span>
          </button>
        </div>
      </header>

      <main className="lobby-grid">
        {/* LEFT: Room code + Players */}
        <section className="panel lobby-players-panel">
          <div className="room-code-banner">
            <div>
              <span className="eyebrow">CODE DU SALON</span>
              <div className="room-code-value">{roomCode}</div>
            </div>
            <button type="button" className="btn btn-primary" onClick={handleCopyInvite}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              <span>{copied ? 'Lien copié !' : 'Copier le lien d’invitation'}</span>
            </button>
          </div>

          <div className="panel-section-title">
            <Users size={17} />
            <span>Joueurs ({opponent ? '2/2' : '1/2'})</span>
          </div>

          <div className="player-slots">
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
                      if (e.key === 'Enter') {
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    aria-label="Modifier votre pseudo"
                  />
                  {me.isHost && <span className="role-badge">Hôte</span>}
                  <span className="role-badge you-badge">Vous</span>
                </div>
                <span className="player-substatus">Connecté</span>
              </div>
              <span className={`ready-chip ${me.ready ? 'is-ready' : ''}`}>
                {me.ready ? 'Prêt' : 'En attente'}
              </span>
            </div>

            {/* OPPONENT */}
            {opponent ? (
              <div className={`player-slot ${opponent.ready ? 'is-ready' : ''}`}>
                <div className="player-avatar is-opp">{opponent.name.slice(0, 1).toUpperCase()}</div>
                <div className="player-meta">
                  <div className="player-name-row">
                    <strong>{opponent.name}</strong>
                    {opponent.isHost && <span className="role-badge">Hôte</span>}
                  </div>
                  <span className={`player-substatus ${opponent.connected ? '' : 'is-warn'}`}>
                    {opponent.connected ? 'Connecté' : 'Déconnecté (reconnexion possible...)'}
                  </span>
                </div>
                <span className={`ready-chip ${opponent.ready ? 'is-ready' : ''}`}>
                  {opponent.ready ? 'Prêt' : 'En attente'}
                </span>
              </div>
            ) : (
              <div className="player-slot is-empty">
                <div className="player-avatar is-empty">?</div>
                <div className="player-meta">
                  <strong>En attente d’un adversaire...</strong>
                  <span className="player-substatus">
                    Partagez le lien d’invitation ou le code <code>{roomCode}</code>.
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="lobby-cta-bar">
            <button
              type="button"
              className={`btn btn-lg ${me.ready ? 'btn-success-soft' : 'btn-secondary'}`}
              onClick={onToggleReady}
            >
              <ShieldCheck size={18} />
              <span>{me.ready ? 'Prêt !' : 'Je suis prêt'}</span>
            </button>

            {isHost ? (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={!canStart}
                onClick={onStartGame}
              >
                <Play size={18} />
                <span>Lancer la partie</span>
              </button>
            ) : (
              <div className="waiting-host-note">
                L’hôte peut lancer la partie dès que vous êtes prêts.
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: Synchronized Options */}
        <section className="panel lobby-options-panel">
          <div className="panel-section-title">
            <Sliders size={17} />
            <span>Options de la partie</span>
            {!isHost && <span className="readonly-pill">Configuré par l’hôte</span>}
          </div>

          <div className="roster-counter-card">
            <div className="roster-counter-number">{activeCount}</div>
            <div>
              <strong>personnages actifs sur le plateau</strong>
              <p>Synchronisé en direct chez les deux joueurs</p>
            </div>
          </div>

          <div className="option-list">
            <label className={`option-row ${!isHost ? 'is-readonly' : ''}`}>
              <div className="option-text">
                <strong>Inclure les PNJ (femmes uniquement)</strong>
                <span>Ajoute Arona, Plana, Rin, Yume, Akira, Suou, Beatrice, etc.</span>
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
                <span>Ajoute les élèves sorties sur le serveur japonais mais pas encore sur Global.</span>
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
                <span>Ajoute Hatsune Miku et les personnages Railgun (Tokiwadai / Sakugawa).</span>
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
                <span>Comment chaque joueur reçoit le personnage que l’adversaire doit deviner.</span>
              </div>
              <div className="segmented-control">
                <button
                  type="button"
                  className={options.secretMode === 'random' ? 'is-active' : ''}
                  disabled={!isHost}
                  onClick={() => onUpdateOptions({ secretMode: 'random' })}
                >
                  <Shuffle size={15} />
                  <span>Aléatoire</span>
                </button>
                <button
                  type="button"
                  className={options.secretMode === 'manual' ? 'is-active' : ''}
                  disabled={!isHost}
                  onClick={() => onUpdateOptions({ secretMode: 'manual' })}
                >
                  <Hand size={15} />
                  <span>Choix libre</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
