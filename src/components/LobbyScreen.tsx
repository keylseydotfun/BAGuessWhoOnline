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
  Pencil,
} from 'lucide-react';
import type { LocalProfile, RoomOptions, RoomState, RosterData } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { assetUrl, getRoomCodeFromUrl, inviteUrl } from '../utils/paths';
import { resolveAvatarSrc } from '../utils/profile';
import { LanguageSwitch } from './LanguageSwitch';
import { ProfilePickerModal } from './ProfilePickerModal';

interface LobbyScreenProps {
  roster: RosterData;
  roomState: RoomState | null;
  profile: LocalProfile;
  connected: boolean;
  reconnecting: boolean;
  onSaveProfile: (name: string, avatarId: string) => void;
  onCreateRoom: (name: string, avatarId: string) => void;
  onJoinRoom: (code: string, name: string, avatarId: string) => void;
  onLeaveRoom: () => void;
  onUpdateOptions: (opts: Partial<RoomOptions>) => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  onOpenChat: () => void;
  unreadChat: number;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  roster,
  roomState,
  profile,
  connected,
  reconnecting,
  onSaveProfile,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateOptions,
  onToggleReady,
  onStartGame,
  onOpenChat,
  unreadChat,
}) => {
  const { t } = useLanguage();
  const [joinCode, setJoinCode] = useState<string>(() => getRoomCodeFromUrl() || '');
  const [copied, setCopied] = useState(false);
  const [dismissedAlertId, setDismissedAlertId] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const contactEmail = (import.meta.env.VITE_CONTACT_EMAIL || '').trim();
  const legalFooter = (
    <footer className="legal-disclaimer">
      <p>{t('disclaimerText')}</p>
      {contactEmail && (
        <a className="legal-disclaimer-link" href={`mailto:${contactEmail}`}>
          {t('disclaimerContact')}
        </a>
      )}
    </footer>
  );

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
      window.prompt('Invite URL:', inviteUrl(roomState.roomCode));
    }
  };

  // HOME SCREEN
  if (!roomState) {
    const cleanName = profile.nickname.trim() || t('defaultName');
    const avatarId = profile.avatarId || 'schale';
    const hasInviteCode = Boolean(joinCode.trim());

    return (
      <div className="home-layout">
        <div className="ba-diagonal-accent" aria-hidden="true" />

        <div className="home-top-lang">
          <LanguageSwitch />
        </div>

        <header className="home-hero">
          <div className="schale-badge">
            <img src={assetUrl(roster.schale_logo)} alt="SCHALE" className="schale-badge-logo" />
            <span>{t('schaleBadge')}</span>
          </div>
          <h1>
            BLUE ARCHIVE <span>GUESS WHO</span>
          </h1>
          <p className="home-subtitle">{t('appSubtitle', { count: roster.total })}</p>
        </header>

        <main className="home-card ba-panel">
          <div className="ba-panel-header">
            <span className="panel-title-inline">{t('welcomeTitle')}</span>
            <div className="connection-pill-row">
              <span className={`conn-dot ${connected ? 'is-online' : 'is-offline'}`} />
              <span className="conn-label">
                {connected
                  ? t('serverOnline')
                  : reconnecting
                    ? t('serverReconnecting')
                    : t('serverConnecting')}
              </span>
            </div>
          </div>

          <div className="home-card-body">
            {/* Local Profile Card */}
            <div className="home-profile-bar">
              <div className="home-profile-left">
                <div className={`player-avatar-img ${avatarId === 'schale' ? 'is-schale' : ''}`}>
                  <img src={resolveAvatarSrc(avatarId, roster)} alt={cleanName} />
                </div>
                <div>
                  <span className="profile-bar-label">{t('yourProfile')}</span>
                  <strong className="profile-bar-name">{cleanName}</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn-game btn-game-white btn-sm"
                onClick={() => setProfileModalOpen(true)}
              >
                <Pencil size={14} />
                <span>{t('editProfile')}</span>
              </button>
            </div>

            <div className="home-actions-split">
              <section className="home-action-box">
                <div className="action-box-tag">{t('newRoomTag')}</div>
                <h2>{t('createRoomTitle')}</h2>
                <p>{t('createRoomDesc')}</p>
                <button
                  type="button"
                  className="btn-game btn-game-yellow btn-lg btn-block"
                  disabled={!connected}
                  onClick={() => onCreateRoom(cleanName, avatarId)}
                >
                  <Sparkles size={18} />
                  <span>{t('createRoomBtn')}</span>
                </button>
              </section>

              <div className="home-divider">
                <span>{t('vs')}</span>
              </div>

              <section className="home-action-box">
                <div className="action-box-tag">{t('inviteTag')}</div>
                <h2>{t('joinRoomTitle')}</h2>
                <p>{t('joinRoomDesc')}</p>
                <form
                  className="join-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCode.trim().length >= 4 && connected) {
                      onJoinRoom(joinCode.trim(), cleanName, avatarId);
                    }
                  }}
                >
                  <input
                    type="text"
                    className="code-input tabular"
                    maxLength={6}
                    placeholder={t('codePlaceholder')}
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
                    <span>{t('joinBtn')}</span>
                  </button>
                </form>
              </section>
            </div>
          </div>
        </main>

        <footer className="home-footer">
          <span>{t('footerSchools', { count: roster.schools.length })}</span>
          <span>•</span>
          <span>{t('footerLeftClick')}</span>
          <span>•</span>
          <span>{t('footerRightClick')}</span>
        </footer>

        {legalFooter}

        <ProfilePickerModal
          open={profileModalOpen}
          roster={roster}
          initialNickname={profile.nickname}
          initialAvatarId={profile.avatarId}
          onSave={onSaveProfile}
          onClose={() => setProfileModalOpen(false)}
        />
      </div>
    );
  }

  // MATCH PREPARATION LOBBY (Names and avatars strictly sourced from roomState!)
  const { me, opponent, options, activeCount, roomCode } = roomState;
  const isHost = me.isHost;
  const opponentConnected = Boolean(opponent && opponent.connected);
  const readyCount = (me.ready ? 1 : 0) + (opponent && opponent.connected && opponent.ready ? 1 : 0);
  const allReady = opponentConnected && readyCount === 2;
  const canStart = isHost && allReady && activeCount >= 2;

  const showRulesChangedBanner =
    !isHost && !me.ready && rulesAlert && rulesAlert.id !== dismissedAlertId;

  const readyStatusMessage = !opponent
    ? t('gateNeedOpponent')
    : !opponent.connected
      ? t('gateOppDisconnected', { name: opponent.name })
      : readyCount < 2
        ? t('gateWaitingReady', { count: readyCount })
        : t('gateAllReady');

  return (
    <div className="lobby-layout">
      <header className="ba-topbar">
        <div className="lobby-brand">
          <div className="topbar-emblem">
            <img src={assetUrl(roster.schale_logo)} alt="SCHALE" />
          </div>
          <div>
            <strong>{t('appTitle')}</strong>
            <span className="lobby-phase-tag">{t('lobbySubtitle')}</span>
          </div>
        </div>

        <div className="lobby-topbar-actions">
          <LanguageSwitch />
          <div className="topbar-room-chip tabular">
            <span>{t('roomLabel')}</span>
            <strong>{roomCode}</strong>
          </div>
          <button type="button" className="btn-game btn-game-dark btn-sm" onClick={onOpenChat}>
            <MessageSquare size={15} />
            <span>{t('chatBtn')}</span>
            {unreadChat > 0 && <span className="unread-pill">{unreadChat}</span>}
          </button>
          <button
            type="button"
            className="btn-game btn-game-danger-soft btn-sm"
            onClick={onLeaveRoom}
          >
            <LogOut size={15} />
            <span>{t('leaveBtn')}</span>
          </button>
        </div>
      </header>

      {showRulesChangedBanner && rulesAlert && (
        <div className="rules-changed-alert" role="status">
          <BellRing size={18} />
          <span>{t('rulesChangedBanner', { hostName: rulesAlert.hostName })}</span>
          <button
            type="button"
            className="banner-dismiss-btn"
            onClick={() => setDismissedAlertId(rulesAlert.id)}
            aria-label={t('close')}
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
              <span>{t('playersHeader', { count: opponent ? 2 : 1 })}</span>
            </div>
            <span className={`ready-summary-tag ${allReady ? 'is-ok' : ''}`}>
              {t('readyCounter', { count: readyCount })}
            </span>
          </div>

          <div className="ba-panel-body">
            <div className="room-code-banner">
              <div>
                <span className="eyebrow">{t('roomCodeEyebrow')}</span>
                <div className="room-code-value tabular">{roomCode}</div>
              </div>
              <button type="button" className="btn-game btn-game-cyan" onClick={handleCopyInvite}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? t('linkCopied') : t('copyLink')}</span>
              </button>
            </div>

            <div className="vs-stage">
              {/* ME (strictly from server state `me`) */}
              <div className={`player-slot ${me.ready ? 'is-ready' : ''}`}>
                <div
                  className={`player-avatar-img ${me.avatarId === 'schale' ? 'is-schale' : ''}`}
                >
                  <img src={resolveAvatarSrc(me.avatarId, roster)} alt={me.name} />
                </div>
                <div className="player-meta">
                  <div className="player-name-row">
                    <strong>{me.name}</strong>
                    {me.isHost && <span className="role-badge">{t('hostBadge')}</span>}
                    <span className="role-badge you-badge">{t('youBadge')}</span>
                    <button
                      type="button"
                      className="btn-edit-inline"
                      onClick={() => setProfileModalOpen(true)}
                      title={t('editProfile')}
                      aria-label={t('editProfile')}
                    >
                      <Pencil size={12} />
                    </button>
                  </div>
                  <span className="player-substatus">{t('connectedLabel')}</span>
                </div>
                <span className={`ready-chip ${me.ready ? 'is-ready' : ''}`}>
                  {me.ready ? t('readyBadge') : t('waitingBadge')}
                </span>
              </div>

              <div className="vs-bar">
                <span className="vs-diamond">{t('vs')}</span>
              </div>

              {/* OPPONENT (strictly from server state `opponent`) */}
              {opponent ? (
                <div
                  className={`player-slot ${opponent.ready && opponent.connected ? 'is-ready' : ''}`}
                >
                  <div
                    className={`player-avatar-img ${opponent.avatarId === 'schale' ? 'is-schale' : ''}`}
                  >
                    <img src={resolveAvatarSrc(opponent.avatarId, roster)} alt={opponent.name} />
                  </div>
                  <div className="player-meta">
                    <div className="player-name-row">
                      <strong>{opponent.name}</strong>
                      {opponent.isHost && <span className="role-badge">{t('hostBadge')}</span>}
                    </div>
                    <span className={`player-substatus ${opponent.connected ? '' : 'is-warn'}`}>
                      {opponent.connected ? t('connectedLabel') : t('disconnectedWait')}
                    </span>
                  </div>
                  <span
                    className={`ready-chip ${opponent.ready && opponent.connected ? 'is-ready' : ''}`}
                  >
                    {opponent.ready && opponent.connected ? t('readyBadge') : t('waitingBadge')}
                  </span>
                </div>
              ) : (
                <div className="player-slot is-empty">
                  <div className="player-avatar is-empty">?</div>
                  <div className="player-meta">
                    <strong>{t('waitingOpponent')}</strong>
                    <span className="player-substatus">
                      {t('shareCodeHint', { code: roomCode })}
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
                <span>{me.ready ? t('readyCancelBtn') : t('readyBtn')}</span>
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
                  <span>{t('startMatchBtn')}</span>
                </button>
              ) : (
                <div className="waiting-host-note">
                  {allReady ? t('hostCanStartHint') : t('clickReadyHint')}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT: Match Rules */}
        <section className="ba-panel lobby-options-panel">
          <div className="ba-panel-header">
            <div className="panel-title-inline">
              <Sliders size={16} />
              <span>{t('rulesHeader')}</span>
            </div>
            {!isHost && <span className="readonly-pill">{t('hostConfigured')}</span>}
          </div>

          <div className="ba-panel-body">
            <div className="roster-counter-card">
              <div className="roster-counter-number tabular">{activeCount}</div>
              <div>
                <strong>{t('activeCharsTitle')}</strong>
                <p>{t('activeCharsSync')}</p>
              </div>
            </div>

            <div className="option-list">
              <label className={`option-row ${!isHost ? 'is-readonly' : ''}`}>
                <div className="option-text">
                  <strong>{t('optNpcTitle')}</strong>
                  <span>{t('optNpcDesc')}</span>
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
                  <strong>{t('optJpTitle')}</strong>
                  <span>{t('optJpDesc')}</span>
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
                  <strong>{t('optAltsTitle')}</strong>
                  <span>{t('optAltsDesc')}</span>
                </div>
                <input
                  type="checkbox"
                  className="ba-switch"
                  checked={options.includeAlts}
                  disabled={!isHost}
                  onChange={(e) => onUpdateOptions({ includeAlts: e.target.checked })}
                />
              </label>

              <div className="option-block">
                <div className="option-text">
                  <strong>{t('optSecretTitle')}</strong>
                  <span>{t('optSecretDesc')}</span>
                </div>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={options.secretMode === 'random' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ secretMode: 'random' })}
                  >
                    <Shuffle size={14} />
                    <span>{t('secretRandom')}</span>
                  </button>
                  <button
                    type="button"
                    className={options.secretMode === 'manual' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ secretMode: 'manual' })}
                  >
                    <Hand size={14} />
                    <span>{t('secretManual')}</span>
                  </button>
                </div>
              </div>

              <div className="option-block">
                <div className="option-text">
                  <strong>{t('optGuessModeTitle')}</strong>
                  <span>
                    {options.guessMode === 'sudden_death'
                      ? t('optGuessModeSudden')
                      : t('optGuessModeUntil')}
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
                    <span>{t('guessModeSudden')}</span>
                  </button>
                  <button
                    type="button"
                    className={options.guessMode === 'until_found' ? 'is-active' : ''}
                    disabled={!isHost}
                    onClick={() => onUpdateOptions({ guessMode: 'until_found' })}
                  >
                    <Repeat size={14} />
                    <span>{t('guessModeUntil')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {legalFooter}

      <ProfilePickerModal
        open={profileModalOpen}
        roster={roster}
        initialNickname={me.name}
        initialAvatarId={me.avatarId}
        onSave={onSaveProfile}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
};
