import crypto from 'node:crypto';
import { getActiveCharacters, getRoster } from './roster.js';

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours inactivity cleanup
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 120;

export class RoomManager {
  constructor() {
    /** @type {Map<string, any>} */
    this.rooms = new Map();
    this.cleanupTimer = setInterval(() => this.cleanupInactiveRooms(), CLEANUP_INTERVAL_MS);
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  destroy() {
    clearInterval(this.cleanupTimer);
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
    throw new Error('Impossible de générer un code de salon unique.');
  }

  sanitizeName(name, fallback = 'Sensei') {
    const clean = String(name ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 24);
    return clean || fallback;
  }

  touch(room) {
    room.lastActivity = Date.now();
  }

  computeTurnNumber(room) {
    if (room.phase !== 'playing' && room.phase !== 'finished') return 0;
    return Math.floor(room.turnsCompleted / 2) + 1;
  }

  cleanupInactiveRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivity > ROOM_TTL_MS) {
        for (const p of room.players) {
          if (p.ws && p.ws.readyState === 1) {
            this.send(p.ws, {
              type: 'error',
              message: 'Le salon a expiré après 2 heures d’inactivité.',
            });
            p.ws.close(1000, 'Room expired');
          }
        }
        this.rooms.delete(code);
      }
    }
  }

  send(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  addSystemMessage(room, text) {
    room.chat.push({
      id: crypto.randomUUID(),
      senderId: 'system',
      senderName: 'SCHALE',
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
        opponent: opponent
          ? {
              id: opponent.id,
              name: opponent.name,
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

  createRoom(ws, rawName) {
    const code = this.generateRoomCode();
    const player = {
      id: 'p1',
      token: crypto.randomBytes(16).toString('hex'),
      name: this.sanitizeName(rawName, 'Sensei 1'),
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

    this.addSystemMessage(room, `${player.name} a créé le salon ${code}.`);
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

  joinRoom(ws, rawCode, rawName) {
    const code = String(rawCode ?? '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'error', message: `Salon "${code}" introuvable.` });
      return;
    }

    if (room.players.length >= 2) {
      this.send(ws, { type: 'error', message: 'Ce salon est déjà complet (2/2 joueurs).' });
      return;
    }

    if (room.phase !== 'lobby') {
      this.send(ws, { type: 'error', message: 'Une partie est déjà en cours dans ce salon.' });
      return;
    }

    const existingIds = new Set(room.players.map((p) => p.id));
    const playerId = existingIds.has('p1') ? 'p2' : 'p1';
    const player = {
      id: playerId,
      token: crypto.randomBytes(16).toString('hex'),
      name: this.sanitizeName(rawName, 'Sensei 2'),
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
    this.touch(room);
    this.addSystemMessage(room, `${player.name} a rejoint le salon.`);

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

  reconnect(ws, rawCode, token) {
    const code = String(rawCode ?? '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, {
        type: 'reconnect_failed',
        message: 'Le salon n’existe plus ou a expiré.',
      });
      return;
    }

    const player = room.players.find((p) => p.token === token);
    if (!player) {
      this.send(ws, {
        type: 'reconnect_failed',
        message: 'Session invalide pour ce salon.',
      });
      return;
    }

    if (player.ws && player.ws !== ws && player.ws.readyState === 1) {
      player.ws.close(4000, 'Reconnected from another tab');
    }

    player.ws = ws;
    player.connected = true;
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
    this.addSystemMessage(room, `${player.name} a quitté le salon.`);
    this.touch(room);
    this.broadcastState(room);
  }

  updateName(ws, rawName) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    player.name = this.sanitizeName(rawName, player.name);
    this.touch(room);
    this.broadcastState(room);
  }

  updateOptions(ws, nextOptions) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (!player.isHost || room.phase !== 'lobby') return;

    const opts = room.options;
    let changed = false;

    const nextIncludeNpc =
      typeof nextOptions?.includeNpc === 'boolean'
        ? nextOptions.includeNpc
        : typeof nextOptions?.includeNpcs === 'boolean'
          ? nextOptions.includeNpcs
          : undefined;
    if (nextIncludeNpc !== undefined && nextIncludeNpc !== opts.includeNpc) {
      opts.includeNpc = nextIncludeNpc;
      changed = true;
    }

    const nextIncludeJp =
      typeof nextOptions?.includeJp === 'boolean'
        ? nextOptions.includeJp
        : typeof nextOptions?.includeJpOnly === 'boolean'
          ? nextOptions.includeJpOnly
          : undefined;
    if (nextIncludeJp !== undefined && nextIncludeJp !== opts.includeJp) {
      opts.includeJp = nextIncludeJp;
      changed = true;
    }

    const nextIncludeCollab =
      typeof nextOptions?.includeCollab === 'boolean'
        ? nextOptions.includeCollab
        : typeof nextOptions?.includeCollabs === 'boolean'
          ? nextOptions.includeCollabs
          : undefined;
    if (nextIncludeCollab !== undefined && nextIncludeCollab !== opts.includeCollab) {
      opts.includeCollab = nextIncludeCollab;
      changed = true;
    }

    if (
      (nextOptions?.secretMode === 'random' || nextOptions?.secretMode === 'manual') &&
      nextOptions.secretMode !== opts.secretMode
    ) {
      opts.secretMode = nextOptions.secretMode;
      changed = true;
    }

    if (
      (nextOptions?.guessMode === 'sudden_death' || nextOptions?.guessMode === 'until_found') &&
      nextOptions.guessMode !== opts.guessMode
    ) {
      opts.guessMode = nextOptions.guessMode;
      changed = true;
    }

    if (changed) {
      const guest = room.players.find((p) => !p.isHost);
      if (guest && guest.ready) {
        guest.ready = false;
        room.rulesChangedAlert = {
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          message: `${player.name} a modifié les règles du salon — reconfirmez « Je suis prêt » !`,
        };
        this.addSystemMessage(
          room,
          `${player.name} a modifié les règles : ${guest.name} doit reconfirmer « Je suis prêt ».`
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
        this.send(p.ws, {
          type: 'error',
          message: 'Il faut au moins 2 personnages actifs pour lancer une partie.',
        });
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
        `La partie commence (${activeChars.length} personnages) ! Tour 1 : ${starter?.name} commence.`
      );
    } else {
      room.phase = 'choosing';
      this.addSystemMessage(
        room,
        `Choix libre (${activeChars.length} personnages) : chaque joueur choisit secrètement sa carte.`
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
      this.send(ws, {
        type: 'error',
        message: 'Il faut exactement 2 joueurs connectés pour lancer la partie.',
      });
      return;
    }

    const readyCount = connectedPlayers.filter((p) => p.ready).length;
    if (readyCount < 2) {
      this.send(ws, {
        type: 'error',
        message: `Tous les joueurs doivent être prêts avant de lancer (${readyCount}/2 prêts).`,
      });
      return;
    }

    this.beginRound(room);
  }

  pickSecret(ws, characterId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'choosing') return;

    if (!room.activeCharacterIds.includes(characterId)) {
      this.send(ws, { type: 'error', message: 'Personnage invalide pour cette partie.' });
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
        `Les deux cartes secrètes sont prêtes ! Tour 1 : ${starter?.name} commence.`
      );
    }

    this.broadcastState(room);
  }

  toggleCard(ws, characterId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;
    if (!room.activeCharacterIds.includes(characterId)) return;

    if (player.eliminatedIds.has(characterId)) {
      player.eliminatedIds.delete(characterId);
    } else {
      player.eliminatedIds.add(characterId);
    }

    this.touch(room);
    this.broadcastState(room);
  }

  setEliminatedIds(ws, characterIds) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;
    if (!Array.isArray(characterIds)) return;

    const activeSet = new Set(room.activeCharacterIds);
    const nextSet = new Set();
    for (const id of characterIds) {
      if (typeof id === 'string' && activeSet.has(id)) {
        nextSet.add(id);
      }
    }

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

  makeGuess(ws, characterId) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.phase !== 'playing') return;

    const currentTurn = this.computeTurnNumber(room);
    if (currentTurn < 2) {
      this.send(ws, {
        type: 'error',
        message: 'Impossible de deviner pendant le Tour 1. Les deux joueurs doivent finir leur premier tour !',
      });
      return;
    }

    const opponent = room.players.find((p) => p.id !== player.id);
    if (!opponent || !opponent.secretCharacterId) return;

    if (!room.activeCharacterIds.includes(characterId)) {
      this.send(ws, { type: 'error', message: 'Personnage invalide.' });
      return;
    }

    const roster = getRoster();
    const guessedChar = roster.characters.find((c) => c.id === characterId);
    const guessedName = guessedChar ? guessedChar.name : characterId;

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
        timestamp: Date.now(),
      };
      this.addSystemMessage(
        room,
        `${player.name} a tenté ${guessedName} — Raté ! (Essais ratés : ${player.failedGuesses}). Tour ${nextTurn} : ${opponent.name}.`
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

    this.addSystemMessage(
      room,
      correct
        ? `${player.name} a trouvé ${guessedName} et remporte la partie !`
        : `${player.name} a proposé ${guessedName} (raté — mort subite) — ${winner.name} remporte la partie !`
    );

    this.touch(room);
    this.broadcastState(room);
  }

  sendChat(ws, rawText) {
    const ctx = this.getContext(ws);
    if (!ctx) return;
    const { room, player } = ctx;

    const text = String(rawText ?? '').trim().slice(0, 400);
    if (!text) return;

    room.chat.push({
      id: crypto.randomUUID(),
      senderId: player.id,
      senderName: player.name,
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
      this.addSystemMessage(room, 'Revanche acceptée ! Nouvelle partie lancée.');
      this.beginRound(room);
    } else {
      this.addSystemMessage(room, `${player.name} propose une revanche.`);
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

    this.addSystemMessage(room, `${player.name} a ramené le salon à l’écran de préparation.`);
    this.touch(room);
    this.broadcastState(room);
  }

  handleMessage(ws, rawMessage) {
    let msg;
    try {
      msg = JSON.parse(String(rawMessage));
    } catch {
      this.send(ws, { type: 'error', message: 'Message JSON invalide.' });
      return;
    }

    switch (msg?.type) {
      case 'create_room':
        this.createRoom(ws, msg.name);
        break;
      case 'join_room':
        this.joinRoom(ws, msg.roomCode, msg.name);
        break;
      case 'reconnect':
        this.reconnect(ws, msg.roomCode, msg.token);
        break;
      case 'leave_room':
        this.leaveRoom(ws);
        break;
      case 'update_name':
        this.updateName(ws, msg.name);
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
