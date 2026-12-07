import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomOptions, RoomState } from '../types';
import { setRoomCodeInUrl, wsUrl } from '../utils/paths';

const SESSION_KEY = 'ba_gw_session_v1';

interface SavedSession {
  roomCode: string;
  token: string;
  playerId: string;
}

function loadSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.roomCode && parsed?.token) return parsed;
    return null;
  } catch {
    return null;
  }
}

function saveSession(session: SavedSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function useGameSocket() {
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const intentionalCloseRef = useRef(false);
  const pendingActionRef = useRef<Record<string, unknown> | null>(null);

  const clearError = useCallback(() => setErrorMessage(null), []);

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    } else {
      pendingActionRef.current = payload;
    }
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const socket = new WebSocket(wsUrl());
    wsRef.current = socket;

    socket.onopen = () => {
      setConnected(true);
      setReconnecting(false);

      const saved = loadSession();
      if (saved) {
        socket.send(
          JSON.stringify({
            type: 'reconnect',
            roomCode: saved.roomCode,
            token: saved.token,
          })
        );
      } else if (pendingActionRef.current) {
        socket.send(JSON.stringify(pendingActionRef.current));
        pendingActionRef.current = null;
      }
    };

    socket.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'joined') {
        saveSession({
          roomCode: msg.roomCode,
          token: msg.token,
          playerId: msg.playerId,
        });
        setRoomCodeInUrl(msg.roomCode);
        setErrorMessage(null);
      } else if (msg.type === 'room_state') {
        setRoomState(msg.state);
      } else if (msg.type === 'reconnect_failed') {
        saveSession(null);
        setRoomState(null);
        setErrorMessage(msg.message || 'Impossible de reprendre la session.');
      } else if (msg.type === 'error') {
        setErrorMessage(msg.message || 'Une erreur est survenue.');
      }
    };

    socket.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      if (!intentionalCloseRef.current) {
        setReconnecting(true);
        reconnectTimerRef.current = window.setTimeout(() => {
          connect();
        }, 1500);
      }
    };

    socket.onerror = () => {
      // onclose handles reconnection
    };
  }, []);

  useEffect(() => {
    intentionalCloseRef.current = false;
    connect();
    return () => {
      intentionalCloseRef.current = true;
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [connect]);

  const createRoom = useCallback(
    (name: string) => {
      saveSession(null);
      sendRaw({ type: 'create_room', name });
    },
    [sendRaw]
  );

  const joinRoom = useCallback(
    (roomCode: string, name: string) => {
      saveSession(null);
      sendRaw({ type: 'join_room', roomCode: roomCode.trim().toUpperCase(), name });
    },
    [sendRaw]
  );

  const leaveRoom = useCallback(() => {
    sendRaw({ type: 'leave_room' });
    saveSession(null);
    setRoomState(null);
    setRoomCodeInUrl(null);
  }, [sendRaw]);

  const updateName = useCallback(
    (name: string) => sendRaw({ type: 'update_name', name }),
    [sendRaw]
  );

  const updateOptions = useCallback(
    (options: Partial<RoomOptions>) => sendRaw({ type: 'update_options', options }),
    [sendRaw]
  );

  const toggleReady = useCallback(() => sendRaw({ type: 'toggle_ready' }), [sendRaw]);
  const startGame = useCallback(() => sendRaw({ type: 'start_game' }), [sendRaw]);
  const pickSecret = useCallback(
    (characterId: string) => sendRaw({ type: 'pick_secret', characterId }),
    [sendRaw]
  );
  const toggleCard = useCallback(
    (characterId: string) => sendRaw({ type: 'toggle_card', characterId }),
    [sendRaw]
  );
  const setEliminatedIds = useCallback(
    (characterIds: string[]) => sendRaw({ type: 'set_eliminated_ids', characterIds }),
    [sendRaw]
  );
  const resetEliminations = useCallback(
    () => sendRaw({ type: 'reset_eliminations' }),
    [sendRaw]
  );
  const endTurn = useCallback(() => sendRaw({ type: 'end_turn' }), [sendRaw]);
  const makeGuess = useCallback(
    (characterId: string) => sendRaw({ type: 'make_guess', characterId }),
    [sendRaw]
  );
  const sendChat = useCallback((text: string) => sendRaw({ type: 'send_chat', text }), [sendRaw]);
  const requestRematch = useCallback(() => sendRaw({ type: 'request_rematch' }), [sendRaw]);
  const returnToLobby = useCallback(() => sendRaw({ type: 'return_to_lobby' }), [sendRaw]);

  return {
    connected,
    reconnecting,
    roomState,
    errorMessage,
    clearError,
    createRoom,
    joinRoom,
    leaveRoom,
    updateName,
    updateOptions,
    toggleReady,
    startGame,
    pickSecret,
    toggleCard,
    setEliminatedIds,
    resetEliminations,
    endTurn,
    makeGuess,
    sendChat,
    requestRematch,
    returnToLobby,
  };
}
