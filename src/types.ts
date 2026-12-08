export type Language = 'en' | 'ja';

export interface Character {
  id: string;
  name: string;
  display_name_jp: string;
  short_name: string;
  family_name: string;
  base_character_name: string | null;
  is_alt: boolean;
  alt_type: string | null;
  alt_type_jp: string | null;
  school: string;
  school_jp: string;
  affiliation: string;
  club_name: string | null;
  club_name_jp: string | null;
  weapon_type: string | null;
  age: string | null;
  height: string | null;
  birthday: string | null;
  release_date_jp: string | null;
  release_date_global: string | null;
  source: 'global' | 'jp' | 'npc';
  is_npc: boolean;
  enabled: boolean;
  sprite: string;
  avatar: string;
  sprite_width: number;
  sprite_height: number;
  aspect_ratio: number;
  focal_x: number;
  focal_y: number;
  scale: number;
}

export interface SchoolMeta {
  id: string;
  label: string;
  label_jp: string;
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

export type GuessMode = 'sudden_death' | 'until_found';

export interface RoomOptions {
  includeNpc: boolean;
  includeJp: boolean;
  includeAlts: boolean;
  secretMode: 'random' | 'manual';
  guessMode: GuessMode;
}

export interface WrongGuessEvent {
  id: string;
  guesserId: string;
  guesserName: string;
  characterId: string;
  characterName: string;
  characterNameJp?: string;
  timestamp: number;
}

export interface RulesChangedAlert {
  id: string;
  hostName: string;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarId?: string;
  msgKey?: string;
  msgParams?: Record<string, string | number>;
  text: string;
  system?: boolean;
  timestamp: number;
}

export interface MeState {
  id: string;
  name: string;
  avatarId: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  secretCharacterId: string | null;
  secretConfirmed: boolean;
  eliminatedIds: string[];
  remainingCount: number;
  failedGuesses: number;
  rematchRequested: boolean;
}

export interface OpponentState {
  id: string;
  name: string;
  avatarId: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  secretConfirmed: boolean;
  remainingCount: number;
  failedGuesses: number;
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
  turnsCompleted: number;
  turnNumber: number;
  lastWrongGuess: WrongGuessEvent | null;
  rulesChangedAlert: RulesChangedAlert | null;
  chat: ChatMessage[];
  result: GameResult | null;
  me: MeState;
  opponent: OpponentState | null;
}

export interface SocketError {
  code?: string;
  params?: Record<string, string | number>;
  message: string;
}

export interface LocalProfile {
  nickname: string;
  avatarId: string;
}
