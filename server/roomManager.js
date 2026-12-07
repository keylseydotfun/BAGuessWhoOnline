import crypto from 'node:crypto';
import { getActiveCharacters, getRoster } from './roster.js';
import {
  MAX_ROOMS,
  SlidingWindowLimiter,
  safeJsonParse,
  sanitizeChatMessage,
  sanitizeNickname,
  validateAvatarId,
  validateCharacterId,
  validateEliminatedIds,
  validateOptions,
  validateRoomCode,
  validateToken,
} from './security.js';

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours inactivity cleanup
const EMPTY_ROOM_TTL_MS = 5 * 60 * 1000; // 5 minutes empty-room cleanup
const CLEANUP_INTERVAL_MS = 60 * 1000; // Check every 60s
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 120;

export class RoomManager {
  constructor() {
    /** @type {Map<string, any>} */
    this.rooms = new Map();
    this.socketLimiter = new SlidingWindowLimiter();
    this.ipLimiter = new SlidingWindowLimiter();
    this.socketCounter = 0;

    this.cleanupTimer = setInterval(() => this.cleanupInactiveRooms(), CLEANUP_INTERVAL_MS);
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  destroy() {
    clearInterval(this.cleanupTimer);
  }

  getSocketKey(ws) {
    if (!ws._limiterKey) {
      this.socketCounter += 1;
      ws._limiterKey = `s_${this.socketCounter}`;
    }
    return ws._limiterKey;
  }

  getValidCharacterIdSet() {
    const roster = getRoster();
    return new Set(roster.characters.map((c) => c.id));
  }

  generateRoomCode() {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Failed to generate a unique room code.');
  }

  touch(room) {
    room.lastActivity = Date.now();
  }

  updateEmptyMarker(room) {
    const anyConnected = room.players.some((p) => p.connected);
    if (anyConnected) {
      room.emptySince = null;
    } else if (room.emptySince === null) {
      room.emptySince = Date.now();
    }
  }

  computeTurnNumber(room) {
    if (room.phase !== 'playing' && room.phase !== 'finished') return 0;
    return Math.floor(room.turnsCompleted / 2) + 1;
  }

  cleanupInactiveRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const isInactive = now - room.lastActivity > ROOM_TTL_MS;
      const isEmptyTooLong = room.emptySince !== null && now - room.emptySince > EMPTY_ROOM_TTL_MS;
      if (isInactive || isEmptyTooLong) {
        for (const p of room.players) {
          if (p.ws && p.ws.readyState === 1) {
            this.sendError(p.ws, 'ROOM_EXPIRED', {}, 'Room expired due to inactivity.');
            p.ws.close(1000, 'Room expired');
          }
        }
        this.rooms.delete(code);
      }
    }
    this.socketLimiter.prune(60 * 1000);
    this.ipLimiter.prune(15 * 60 * 1000);
  }

  send(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  sendError(ws, code, params = {}, message = 'An error occurred.') {
    this.send(ws, {
      type: 'error',
      code,
      params,
      message,
    });
  }

  addSystemMessage(room, msgKey, msgParams = {}, text = '') {
    room.chat.push({
      id: crypto.randomUUID(),
      senderId: 'system',
      senderName: 'SCHALE',
      msgKey,
      msgParams,
      text,
      system: true,
      timestamp: Date.now(),
    });
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }
  }

  buildStateForPlayer(room, player) {
    const opponent = room.players.find((p) => p.id !== player.id) || null;
    const activeIds =
      room.phase === 'lobby'
        ? getActiveCharacters(room.options).map((c) => c.id)
        : room.activeCharacterIds;
    const activeCount = activeIds.length;

    return {
      type: 'room_state',
      state: {
        roomCode: room.code,
        phase: room.phase,
        options: { ...room.options },
        activeCharacterIds: activeIds,
        activeCount,
        turnPlayerId: room.turnPlayerId,
        turnsCompleted: room.turnsCompleted,
        turnNumber: this.computeTurnNumber(room),
        lastWrongGuess: room.lastWrongGuess,
        rulesChangedAlert: room.rulesChangedAlert,
        chat: room.chat,
        result: room.phase === 'finished' ? room.result : null,
        me: {
          id: player.id,
          name: player.name,
          avatarId: player.avatarId,
          isHost: player.isHost,
          ready: player.ready,
          connected: player.connected,
          secretCharacterId: player.secretCharacterId,
          secretConfirmed: player.secretConfirmed,
          eliminatedIds: Array.from(player.eliminatedIds),
          remainingCount: Math.max(0, activeCount - player.eliminatedIds.size),
          failedGuesses: player.failedGuesses,
          rematchRequested: player.rematchRequested,
        },
        // Never leak opponent.secretCharacterId, opponent.eliminatedIds, or opponent.token
        opponent: opponent
          ? {
              id: opponent.id,
              name: opponent.name,
              avatarId: opponent.avatarId,
              isHost: opponent.isHost,
              ready: opponent.ready,
              connected: opponent.connected,
              secretConfirmed: opponent.secretConfirmed,
              remainingCount: Math.max(0, activeCount - opponent.eliminatedIds.size),
              failedGuesses: opponent.failedGuesses,
              rematchRequested: opponent.rematchRequested,
            }
          : null,
      },
    };
  }

  broadcastState(room) {
    for (const p of room.players) {
      if (p.ws && p.ws.readyState === 1) {
        this.send(p.ws, this.buildStateForPlayer(room, p));
      }
    }
  }

  createRoom(ws, rawName, rawAvatarId) {
    if (this.rooms.size >= MAX_ROOMS) {
      this.sendError(ws, 'MAX_ROOMS_REACHED', {}, 'Server room capacity reached. Try again later.');
      return;
    }

    const ip = ws._clientIp || 'unknown';
    if (!this.ipLimiter.consume(`create:${ip}`, 5, 10 * 60 * 1000)) {
      this.sendError(
        ws,
        'CREATE_RATE_LIMITED',
        {},
        'Too many rooms created recently. Please wait a few minutes.'
      );
      return;
    }

    const code = this.generateRoomCode();
    const validIds = this.getValidCharacterIdSet();
    const player = {
      id: 'p1',
      token: crypto.randomBytes(16).toString('hex'),
      name: sanitizeNickname(rawName, 'Sensei 1'),
      avatarId: validateAvatarId(rawAvatarId, validIds),
      isHost: true,
      ready: false,
      connected: true,
      ws,
      secretCharacterId: null,
      secretConfirmed: false,
      eliminatedIds: new Set(),
      failedGuesses: 0,
      rematchRequested: false,
    };

    const room = {
      code,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      emptySince: null,
      phase: 'lobby',
      options: {
        includeNpc: true,
        includeJp: true,
        includeCollab: false,
        secretMode: 'random',
        guessMode: 'sudden_death',
      },
      activeCharacterIds: [],
      players: [player],
      turnPlayerId: null,
      turnsCompleted: 0,
      lastWrongGuess: null,
      rulesChangedAlert: null,
      chat: [],
      result: null,
    };

    this.addSystemMessage(
      room,
      'room_created',
      { name: player.name, code },
      `${player.name} created room ${code}.`
    );
    this.rooms.set(code, room);

    ws._roomCode = code;
    ws._playerId = player.id;

    this.send(ws, {
      type: 'joined',
      roomCode: code,
      playerId: player.id,
      token: player.token,
    });
    this.broadcastState(room);
  }

  recordFailedJoin(ip) {
    this.ipLimiter.consume(`join_fail:${ip}`, 10, 5 * 60 * 1000);
  }

  joinRoom(ws, rawCode, rawName, rawAvatarId) {
    const ip = ws._clientIp || 'unknown';
    if (this.ipLimiter.count(`join_fail:${ip}`, 5 * 60 * 1000) >= 10) {
      this.sendError(
        ws,
        'JOIN_RATE_LIMITED',
        {},
        'Too many failed room join attempts. Please wait 5 minutes.'
      );
      return;
    }

    const code = validateRoomCode(rawCode);
    if (!code) {
      this.recordFailedJoin(ip);
      this.sendError(ws, 'INVALID_ROOM_CODE', {}, 'Invalid room code format.');
      return;
    }

    const room = this.rooms.get(code);
    if (!room) {
      this.recordFailedJoin(ip);
      this.sendError(ws, 'ROOM_NOT_FOUND', { code }, `Room "${code}" not found.`);
      return;
    }

    if (room.players.length >= 2) {
      this.recordFailedJoin(ip);
      this.sendError(ws, 'ROOM_FULL', {}, 'This room is already full (2/2 players).');
      return;
    }

    if (room.phase !== 'lobby') {
      this.recordFailedJoin(ip);
      this.sendError(ws, 'GAME_IN_PROGRESS', {}, 'A match is already in progress in this room.');
      return;
    }

    const validIds = this.getValidCharacterIdSet();
    const existingIds = new Set(room.players.map((p) => p.id));
    const playerId = existingIds.has('p1') ? 'p2' : 'p1';
    const player = {
      id: playerId,
      token: crypto.randomBytes(16).toString('hex'),
      name: sanitizeNickname(rawName, 'Sensei 2'),
      avatarId: validateAvatarId(rawAvatarId, validIds),
      isHost: room.players.length === 0,
      ready: false,
      connected: true,
      ws,
      secretCharacterId: null,
      secretConfirmed: false,
      eliminatedIds: new Set(),
      failedGuesses: 0,
      rematchRequested: false,
    };

    room.players.push(player);
    room.emptySince = null;
    this.touch(room);
    this.addSystemMessage(
      room,
      'player_joined',
      { name: player.name },
      `${player.name} joined the room.`
    );

    ws._roomCode = code;
    ws._playerId = player.id;

    this.send(ws, {
      type: 'joined',
      roomCode: code,
      playerId: player.id,
      token: player.token,
    });
    this.broadcastState(room);
  }

  reconnect(ws, rawCode, rawToken) {
    const ip = ws._clientIp || 'unknown';
    if (this.ipLimiter.count(`join_fail:${ip}`, 5 * 60 * 1000) >= 10) {
      this.send(ws, {
        type: 'reconnect_failed',
        code: 'JOIN_RATE_LIMITED',
        message: 'Too many failed attempts. Please wait 5 minutes.',
      });
      return;
    }

    const code = validateRoomCode(rawCode);
    const token = validateToken(rawToken);
    if (!code || !token) {
      this.recordFailedJoin(ip);
      this.send(ws, {
        type: 'reconnect_failed',
        code: 'INVALID_SESSION',
        message: 'Invalid session credentials.',
      });
      return;
    }

    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, {
        type: 'reconnect_failed',
        code: 'ROOM_EXPIRED',
        message: 'Room no longer exists or has expired.',
      });
      return;
    }

    const player = room.players.find((p) => p.token === token);
    if (!player) {
      this.recordFailedJoin(ip);
      this.send(ws, {
        type: 'reconnect_failed',
        code: 'INVALID_SESSION',
        message: 'Invalid session for this room.',
      });
      return;
    }

    if (player.ws && player.ws !== ws && player.ws.readyState === 1) {
      player.ws.close(4000, 'Reconnected from another tab');
    }

    player.ws = ws;
    player.connected = true;
    room.emptySince = null;
    ws._roomCode = code;
    ws._playerId = player.id;
    this.touch(room);

    this.send(ws, {
      type: 'joined',
      roomCode: code,
      playerId: player.id,
      token: player.token,
    });
    this.broadcastState(room);
  }

  getContext(ws) {
    if (!ws._roomCode || !ws._playerId) return null;
    const room = this.rooms.get(ws._roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === ws._playerId);
    if (!player) return null;
    return { room, player };
  }

  handleDisconnect(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (player.ws !== ws) return;

    player.connected = false;
    player.ws = null;
    if (room.phase === 'lobby') {
      player.ready = false;
    }
    this.updateEmptyMarker(room);
    this.touch(room);
    this.broadcastState(room);
  }

  leaveRoom(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;

    room.players = room.players.filter((p) => p.id !== player.id);
    ws._roomCode = null;
    ws._playerId = null;

    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      return;
    }

    // Preserve remaining player's name, avatarId, and token completely untouched
    const remaining = room.players[0];
    remaining.isHost = true;
    remaining.ready = false;
    remaining.secretCharacterId = null;
    remaining.secretConfirmed = false;
    remaining.eliminatedIds.clear();
    remaining.failedGuesses = 0;
    remaining.rematchRequested = false;

    room.phase = 'lobby';
    room.activeCharacterIds = [];
    room.turnPlayerId = null;
    room.turnsCompleted = 0;
    room.lastWrongGuess = null;
    room.rulesChangedAlert = null;
    room.result = null;
    this.updateEmptyMarker(room);
    this.addSystemMessage(
      room,
      'player_left',
      { name: player.name },
      `${player.name} left the room.`
    );
    this.touch(room);
    this.broadcastState(room);
  }

  updateProfile(ws, rawName, rawAvatarId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    if (!this.socketLimiter.consume(`profile:${this.getSocketKey(ws)}`, 10, 10_000)) {
      this.sendError(ws, 'RATE_LIMITED', {}, 'Too many profile updates. Slow down.');
      return;
    }

    const { room, player } = ctx;
    if (rawName !== undefined) {
      player.name = sanitizeNickname(rawName, player.name);
    }
    if (rawAvatarId !== undefined) {
      player.avatarId = validateAvatarId(rawAvatarId, this.getValidCharacterIdSet());
    }
    this.touch(room);
    this.broadcastState(room);
  }

  updateOptions(ws, rawOptions) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    if (!this.socketLimiter.consume(`opts:${this.getSocketKey(ws)}`, 15, 10_000)) {
      this.sendError(ws, 'RATE_LIMITED', {}, 'Too many settings changes. Slow down.');
      return;
    }

    const { room, player } = ctx;
    if (!player.isHost || room.phase !== 'lobby') return;

    const nextOptions = validateOptions(rawOptions);
    const opts = room.options;
    let changed = false;

    if (nextOptions.includeNpc !== undefined && nextOptions.includeNpc !== opts.includeNpc) {
      opts.includeNpc = nextOptions.includeNpc;
      changed = true;
    }
    if (nextOptions.includeJp !== undefined && nextOptions.includeJp !== opts.includeJp) {
      opts.includeJp = nextOptions.includeJp;
      changed = true;
    }
    if (nextOptions.includeCollab !== undefined && nextOptions.includeCollab !== opts.includeCollab) {
      opts.includeCollab = nextOptions.includeCollab;
      changed = true;
    }
    if (nextOptions.secretMode !== undefined && nextOptions.secretMode !== opts.secretMode) {
      opts.secretMode = nextOptions.secretMode;
      changed = true;
    }
    if (nextOptions.guessMode !== undefined && nextOptions.guessMode !== opts.guessMode) {
      opts.guessMode = nextOptions.guessMode;
      changed = true;
    }

    if (changed) {
      const guest = room.players.find((p) => !p.isHost);
      if (guest && guest.ready) {
        guest.ready = false;
        room.rulesChangedAlert = {
          id: crypto.randomUUID(),
          hostName: player.name,
          timestamp: Date.now(),
        };
        this.addSystemMessage(
          room,
          'rules_changed_chat',
          { hostName: player.name, guestName: guest.name },
          `${player.name} updated the rules: ${guest.name} must confirm Ready again.`
        );
      }
    }

    this.touch(room);
    this.broadcastState(room);
  }

  toggleReady(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'lobby') return;

    player.ready = !player.ready;
    if (!player.isHost && player.ready) {
      room.rulesChangedAlert = null;
    }
    this.touch(room);
    this.broadcastState(room);
  }

  beginRound(room) {
    const activeChars = getActiveCharacters(room.options);
    if (activeChars.length < 2) {
      for (const p of room.players) {
        this.sendError(p.ws, 'NEED_2_CHARS', {}, 'At least 2 active characters are required to start.');
      }
      return false;
    }

    room.activeCharacterIds = activeChars.map((c) => c.id);
    room.result = null;
    room.turnsCompleted = 0;
    room.turnPlayerId = null;
    room.lastWrongGuess = null;
    room.rulesChangedAlert = null;

    for (const p of room.players) {
      p.ready = false;
      p.eliminatedIds.clear();
      p.failedGuesses = 0;
      p.rematchRequested = false;
      p.secretCharacterId = null;
      p.secretConfirmed = false;
    }

    if (room.options.secretMode === 'random') {
      const pool = [...room.activeCharacterIds];
      const idx1 = crypto.randomInt(pool.length);
      const pick1 = pool.splice(idx1, 1)[0];
      const idx2 = crypto.randomInt(pool.length);
      const pick2 = pool[idx2];

      room.players[0].secretCharacterId = pick1;
      room.players[0].secretConfirmed = true;
      room.players[1].secretCharacterId = pick2;
      room.players[1].secretConfirmed = true;

      room.phase = 'playing';
      room.turnPlayerId = room.players[crypto.randomInt(2)].id;
      room.turnsCompleted = 0;
      const starter = room.players.find((p) => p.id === room.turnPlayerId);
      this.addSystemMessage(
        room,
        'game_started_random',
        { count: activeChars.length, starter: starter?.name || '' },
        `Match started (${activeChars.length} characters)! Turn 1: ${starter?.name} goes first.`
      );
    } else {
      room.phase = 'choosing';
      this.addSystemMessage(
        room,
        'game_started_manual',
        { count: activeChars.length },
        `Manual pick (${activeChars.length} characters): each player secretly picks their card.`
      );
    }

    this.touch(room);
    this.broadcastState(room);
    return true;
  }

  startGame(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!player.isHost || room.phase !== 'lobby') return;

    const connectedPlayers = room.players.filter((p) => p.connected);
    if (connectedPlayers.length !== 2) {
      this.sendError(ws, 'NEED_2_PLAYERS', {}, 'Exactly 2 connected players are required to start.');
      return;
    }

    const readyCount = connectedPlayers.filter((p) => p.ready).length;
    if (readyCount < 2) {
      this.sendError(
        ws,
        'PLAYERS_NOT_READY',
        { readyCount },
        `All players must be ready before starting (${readyCount}/2 ready).`
      );
      return;
    }

    this.beginRound(room);
  }

  pickSecret(ws, rawCharacterId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'choosing') return;

    const characterId = validateCharacterId(rawCharacterId, new Set(room.activeCharacterIds));
    if (!characterId) {
      this.sendError(ws, 'INVALID_CHARACTER', {}, 'Invalid character for this match.');
      return;
    }

    player.secretCharacterId = characterId;
    player.secretConfirmed = true;
    this.touch(room);

    if (room.players.length === 2 && room.players.every((p) => p.secretConfirmed && p.secretCharacterId)) {
      room.phase = 'playing';
      room.turnPlayerId = room.players[crypto.randomInt(2)].id;
      room.turnsCompleted = 0;
      const starter = room.players.find((p) => p.id === room.turnPlayerId);
      this.addSystemMessage(
        room,
        'secrets_ready',
        { starter: starter?.name || '' },
        `Both secret cards are locked! Turn 1: ${starter?.name} goes first.`
      );
    }

    this.broadcastState(room);
  }

  toggleCard(ws, rawCharacterId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;

    const characterId = validateCharacterId(rawCharacterId, new Set(room.activeCharacterIds));
    if (!characterId) return;

    if (player.eliminatedIds.has(characterId)) {
      player.eliminatedIds.delete(characterId);
    } else {
      player.eliminatedIds.add(characterId);
    }

    this.touch(room);
    this.broadcastState(room);
  }

  setEliminatedIds(ws, rawCharacterIds) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;

    const maxRosterSize = getRoster().characters.length;
    const nextSet = validateEliminatedIds(
      rawCharacterIds,
      new Set(room.activeCharacterIds),
      maxRosterSize
    );
    if (!nextSet) return;

    player.eliminatedIds = nextSet;
    this.touch(room);
    this.broadcastState(room);
  }

  resetEliminations(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;

    player.eliminatedIds.clear();
    this.touch(room);
    this.broadcastState(room);
  }

  endTurn(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;
    const opponent = room.players.find((p) => p.id !== player.id);
    if (!opponent) return;

    room.turnsCompleted += 1;
    room.turnPlayerId = opponent.id;
    this.touch(room);
    this.broadcastState(room);
  }

  makeGuess(ws, rawCharacterId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    if (!this.socketLimiter.consume(`guess:${this.getSocketKey(ws)}`, 10, 10_000)) {
      this.sendError(ws, 'RATE_LIMITED', {}, 'Too many guess attempts. Slow down.');
      return;
    }

    const { room, player } = ctx;
    if (room.phase !== 'playing') return;

    const currentTurn = this.computeTurnNumber(room);
    if (currentTurn < 2) {
      this.sendError(
        ws,
        'GUESS_TURN_1',
        {},
        'You cannot guess during Turn 1. Both players must finish their first turn!'
      );
      return;
    }

    if (room.turnPlayerId !== player.id) {
      this.sendError(ws, 'NOT_YOUR_TURN', {}, 'You can only guess during your own turn.');
      return;
    }

    const opponent = room.players.find((p) => p.id !== player.id);
    if (!opponent || !opponent.secretCharacterId) return;

    const characterId = validateCharacterId(rawCharacterId, new Set(room.activeCharacterIds));
    if (!characterId) {
      this.sendError(ws, 'INVALID_CHARACTER', {}, 'Invalid character.');
      return;
    }

    const roster = getRoster();
    const guessedChar = roster.characters.find((c) => c.id === characterId);
    const guessedName = guessedChar ? guessedChar.name : characterId;
    const guessedNameJp = guessedChar?.display_name_jp || guessedName;

    const correct = characterId === opponent.secretCharacterId;

    if (!correct && room.options.guessMode === 'until_found') {
      player.eliminatedIds.add(characterId);
      player.failedGuesses += 1;
      room.turnsCompleted += 1;
      room.turnPlayerId = opponent.id;
      const nextTurn = this.computeTurnNumber(room);
      room.lastWrongGuess = {
        id: crypto.randomUUID(),
        guesserId: player.id,
        guesserName: player.name,
        characterId,
        characterName: guessedName,
        characterNameJp: guessedNameJp,
        timestamp: Date.now(),
      };
      this.addSystemMessage(
        room,
        'wrong_guess_until_found',
        {
          name: player.name,
          charName: guessedName,
          charNameJp: guessedNameJp,
          fails: player.failedGuesses,
          nextTurn,
          nextPlayer: opponent.name,
        },
        `${player.name} guessed ${guessedName} — Miss! (Misses: ${player.failedGuesses}). Turn ${nextTurn}: ${opponent.name}.`
      );
      this.touch(room);
      this.broadcastState(room);
      return;
    }

    if (!correct) {
      player.failedGuesses += 1;
    }
    const winner = correct ? player : opponent;
    const loser = correct ? opponent : player;

    room.phase = 'finished';
    room.lastWrongGuess = null;
    room.result = {
      winnerId: winner.id,
      loserId: loser.id,
      guesserId: player.id,
      guessedCharacterId: characterId,
      correct,
      secrets: {
        [player.id]: player.secretCharacterId,
        [opponent.id]: opponent.secretCharacterId,
      },
    };

    if (correct) {
      this.addSystemMessage(
        room,
        'guess_correct_win',
        { name: player.name, charName: guessedName, charNameJp: guessedNameJp },
        `${player.name} found ${guessedName} and wins the match!`
      );
    } else {
      this.addSystemMessage(
        room,
        'guess_wrong_sudden_death',
        {
          name: player.name,
          charName: guessedName,
          charNameJp: guessedNameJp,
          winner: winner.name,
        },
        `${player.name} guessed ${guessedName} (Miss — sudden death) — ${winner.name} wins!`
      );
    }

    this.touch(room);
    this.broadcastState(room);
  }

  sendChat(ws, rawText) {
    const ctx = this.getContext(ws);
    if (!ctx) return;

    if (!this.socketLimiter.consume(`chat:${this.getSocketKey(ws)}`, 5, 6_000)) {
      this.sendError(ws, 'CHAT_RATE_LIMITED', {}, 'Sending messages too fast. Please wait a few seconds.');
      return;
    }

    const text = sanitizeChatMessage(rawText);
    if (!text) return;

    const { room, player } = ctx;
    room.chat.push({
      id: crypto.randomUUID(),
      senderId: player.id,
      senderName: player.name,
      senderAvatarId: player.avatarId,
      text,
      system: false,
      timestamp: Date.now(),
    });
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }

    this.touch(room);
    this.broadcastState(room);
  }

  requestRematch(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'finished') return;
    if (room.players.length < 2) return;

    player.rematchRequested = true;
    this.touch(room);

    if (room.players.every((p) => p.rematchRequested)) {
      this.addSystemMessage(room, 'rematch_started', {}, 'Rematch accepted! Starting a new round.');
      this.beginRound(room);
    } else {
      this.addSystemMessage(
        room,
        'rematch_requested',
        { name: player.name },
        `${player.name} wants a rematch.`
      );
      this.broadcastState(room);
    }
  }

  returnToLobby(ws) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!player.isHost) return;

    room.phase = 'lobby';
    room.activeCharacterIds = [];
    room.turnPlayerId = null;
    room.turnsCompleted = 0;
    room.lastWrongGuess = null;
    room.rulesChangedAlert = null;
    room.result = null;
    for (const p of room.players) {
      p.ready = false;
      p.secretCharacterId = null;
      p.secretConfirmed = false;
      p.eliminatedIds.clear();
      p.failedGuesses = 0;
      p.rematchRequested = false;
    }

    this.addSystemMessage(
      room,
      'returned_to_lobby',
      { name: player.name },
      `${player.name} returned the room to lobby settings.`
    );
    this.touch(room);
    this.broadcastState(room);
  }

  handleMessage(ws, rawMessage) {
    // Global per-socket flood check (max 25 messages / 5 seconds)
    if (!this.socketLimiter.consume(`global:${this.getSocketKey(ws)}`, 25, 5_000)) {
      ws._rateViolations = (ws._rateViolations || 0) + 1;
      this.sendError(ws, 'RATE_LIMITED', {}, 'Too many requests. Slow down.');
      if (ws._rateViolations >= 3) {
        ws.close(1008, 'Rate limit exceeded');
      }
      return;
    }

    const parsed = safeJsonParse(rawMessage);
    if (!parsed.ok) {
      ws._invalidCount = (ws._invalidCount || 0) + 1;
      this.sendError(ws, 'INVALID_JSON', {}, 'Invalid JSON message.');
      if (ws._invalidCount >= 5) {
        ws.close(1008, 'Too many invalid messages');
      }
      return;
    }

    const msg = parsed.data;
    const type = typeof msg.type === 'string' ? msg.type : '';

    switch (type) {
      case 'create_room':
        this.createRoom(ws, msg.name, msg.avatarId);
        break;
      case 'join_room':
        this.joinRoom(ws, msg.roomCode, msg.name, msg.avatarId);
        break;
      case 'reconnect':
        this.reconnect(ws, msg.roomCode, msg.token);
        break;
      case 'leave_room':
        this.leaveRoom(ws);
        break;
      case 'update_name':
        this.updateProfile(ws, msg.name, undefined);
        break;
      case 'update_profile':
        this.updateProfile(ws, msg.name, msg.avatarId);
        break;
      case 'update_options':
      case 'update_settings':
        this.updateOptions(ws, msg.options || msg.settings);
        break;
      case 'toggle_ready':
        this.toggleReady(ws);
        break;
      case 'start_game':
        this.startGame(ws);
        break;
      case 'pick_secret':
        this.pickSecret(ws, msg.characterId);
        break;
      case 'toggle_card':
        this.toggleCard(ws, msg.characterId);
        break;
      case 'set_eliminated_ids':
        this.setEliminatedIds(ws, msg.characterIds);
        break;
      case 'reset_eliminations':
        this.resetEliminations(ws);
        break;
      case 'end_turn':
        this.endTurn(ws);
        break;
      case 'make_guess':
        this.makeGuess(ws, msg.characterId);
        break;
      case 'send_chat':
      case 'chat_message':
        this.sendChat(ws, msg.text);
        break;
      case 'request_rematch':
        this.requestRematch(ws);
        break;
      case 'return_to_lobby':
        this.returnToLobby(ws);
        break;
      default:
        break;
    }
  }
}
