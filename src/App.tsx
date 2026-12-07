import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { LocalProfile, RosterData } from './types';
import { useLanguage } from './i18n/LanguageContext';
import { apiUrl } from './utils/paths';
import { loadLocalProfile, saveLocalProfile } from './utils/profile';
import { useGameSocket } from './hooks/useGameSocket';
import { LobbyScreen } from './components/LobbyScreen';
import { GameBoard } from './components/GameBoard';
import { ChatDrawer } from './components/ChatDrawer';

export const App: React.FC = () => {
  const { t, formatError } = useLanguage();
  const [roster, setRoster] = useState<RosterData | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  const [profile, setProfile] = useState<LocalProfile>(() => loadLocalProfile());
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);
  const lastSeenChatCountRef = useRef(0);

  const socket = useGameSocket();

  useEffect(() => {
    let active = true;
    fetch(apiUrl('api/roster'))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: RosterData) => {
        if (active) setRoster(data);
      })
      .catch((err) => {
        if (active) {
          setRosterError(err instanceof Error ? err.message : 'Network error');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = useCallback(
    (name: string, avatarId: string) => {
      const next: LocalProfile = { nickname: name, avatarId };
      setProfile(next);
      saveLocalProfile(next);
      if (socket.roomState) {
        socket.updateProfile(name, avatarId);
      }
    },
    [socket]
  );

  // Track unread chat messages when drawer is collapsed
  const chatMessages = socket.roomState?.chat || [];
  useEffect(() => {
    if (!socket.roomState) {
      setChatOpen(false);
      setUnreadChat(0);
      lastSeenChatCountRef.current = 0;
      return;
    }
    if (chatOpen) {
      lastSeenChatCountRef.current = chatMessages.length;
      setUnreadChat(0);
    } else if (chatMessages.length > lastSeenChatCountRef.current) {
      const newOnes = chatMessages
        .slice(lastSeenChatCountRef.current)
        .filter((m) => !m.system && m.senderId !== socket.roomState?.me.id);
      if (newOnes.length > 0) {
        setUnreadChat((prev) => prev + newOnes.length);
      }
      lastSeenChatCountRef.current = chatMessages.length;
    }
  }, [chatMessages, chatOpen, socket.roomState]);

  if (rosterError) {
    return (
      <div className="splash-screen">
        <div className="splash-card">
          <AlertCircle size={32} className="danger-icon" />
          <h2>{t('loadErrorTitle')}</h2>
          <p>{rosterError}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            {t('retry')}
          </button>
        </div>
      </div>
    );
  }

  if (!roster) {
    return (
      <div className="splash-screen">
        <div className="splash-loader" />
        <p>{t('loadingRoster')}</p>
      </div>
    );
  }

  const inMatch =
    socket.roomState !== null &&
    (socket.roomState.phase === 'choosing' ||
      socket.roomState.phase === 'playing' ||
      socket.roomState.phase === 'finished');

  return (
    <div className="app-root">
      {socket.errorInfo && (
        <div className="toast-error" role="alert">
          <AlertCircle size={18} />
          <span>
            {formatError(
              socket.errorInfo.code,
              socket.errorInfo.params,
              socket.errorInfo.message
            )}
          </span>
          <button type="button" onClick={socket.clearError} aria-label={t('close')}>
            <X size={16} />
          </button>
        </div>
      )}

      {!inMatch ? (
        <LobbyScreen
          roster={roster}
          roomState={socket.roomState}
          profile={profile}
          connected={socket.connected}
          reconnecting={socket.reconnecting}
          onSaveProfile={handleSaveProfile}
          onCreateRoom={socket.createRoom}
          onJoinRoom={socket.joinRoom}
          onLeaveRoom={socket.leaveRoom}
          onUpdateOptions={socket.updateOptions}
          onToggleReady={socket.toggleReady}
          onStartGame={socket.startGame}
          onOpenChat={() => setChatOpen(true)}
          unreadChat={unreadChat}
        />
      ) : (
        <GameBoard
          roster={roster}
          roomState={socket.roomState!}
          unreadChat={unreadChat}
          onPickSecret={socket.pickSecret}
          onSetEliminatedIds={socket.setEliminatedIds}
          onEndTurn={socket.endTurn}
          onMakeGuess={socket.makeGuess}
          onRequestRematch={socket.requestRematch}
          onReturnToLobby={socket.returnToLobby}
          onLeaveRoom={socket.leaveRoom}
          onOpenChat={() => setChatOpen(true)}
        />
      )}

      {socket.roomState && (
        <ChatDrawer
          open={chatOpen}
          messages={socket.roomState.chat}
          myId={socket.roomState.me.id}
          roster={roster}
          onSend={socket.sendChat}
          onClose={() => setChatOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
