import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { RosterData } from './types';
import { apiUrl } from './utils/paths';
import { useGameSocket } from './hooks/useGameSocket';
import { LobbyScreen } from './components/LobbyScreen';
import { GameBoard } from './components/GameBoard';
import { ChatDrawer } from './components/ChatDrawer';

export const App: React.FC = () => {
  const [roster, setRoster] = useState<RosterData | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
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
          setRosterError(
            `Impossible de charger le roster (${err instanceof Error ? err.message : 'erreur réseau'}).`
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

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
          <h2>Erreur de chargement</h2>
          <p>{rosterError}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (!roster) {
    return (
      <div className="splash-screen">
        <div className="splash-loader" />
        <p>Chargement du dossier SCHALE...</p>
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
      {socket.errorMessage && (
        <div className="toast-error" role="alert">
          <AlertCircle size={18} />
          <span>{socket.errorMessage}</span>
          <button type="button" onClick={socket.clearError} aria-label="Fermer">
            <X size={16} />
          </button>
        </div>
      )}

      {!inMatch ? (
        <LobbyScreen
          roster={roster}
          roomState={socket.roomState}
          connected={socket.connected}
          reconnecting={socket.reconnecting}
          onCreateRoom={socket.createRoom}
          onJoinRoom={socket.joinRoom}
          onLeaveRoom={socket.leaveRoom}
          onUpdateName={socket.updateName}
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
          onToggleCard={socket.toggleCard}
          onSetEliminatedIds={socket.setEliminatedIds}
          onResetEliminations={socket.resetEliminations}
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
          onSend={socket.sendChat}
          onClose={() => setChatOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
