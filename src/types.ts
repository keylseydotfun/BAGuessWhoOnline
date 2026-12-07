export interface Character {
  id: string;
  name: string;
  short_name: string;
  family_name: string;
  school: string;
  affiliation: string;
  source: 'global' | 'jp' | 'npc';
  is_npc: boolean;
  is_collab: boolean;
  enabled: boolean;
  sprite: string;
  width: number;
  height: number;
  aspect_ratio: number;
  focal_x: number;
}

export interface SchoolMeta {
  id: string;
  label: string;
  logo: string;
  count: number;
}

export interface RosterData {
  generated_at: string;
  total: number;
  schools: SchoolMeta[];
  schale_logo: string;
  characters: Character[];
}

export interface RoomOptions {
  includeNpc: boolean;
  includeJp: boolean;
  includeCollab: boolean;
  secretMode: 'random' | 'manual';
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  system?: boolean;
  timestamp: number;
}

export interface MeState {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  secretCharacterId: string | null;
  secretConfirmed: boolean;
  eliminatedIds: string[];
  remainingCount: number;
  rematchRequested: boolean;
}

export interface OpponentState {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  secretConfirmed: boolean;
  remainingCount: number;
  rematchRequested: boolean;
}

export interface GameResult {
  winnerId: string;
  loserId: string;
  guesserId: string;
  guessedCharacterId: string;
  correct: boolean;
  secrets: Record<string, string>;
}

export type RoomPhase = 'lobby' | 'choosing' | 'playing' | 'finished';

export interface RoomState {
  roomCode: string;
  phase: RoomPhase;
  options: RoomOptions;
  activeCharacterIds: string[];
  activeCount: number;
  turnPlayerId: string | null;
  turnNumber: number;
  chat: ChatMessage[];
  result: GameResult | null;
  me: MeState;
  opponent: OpponentState | null;
}
