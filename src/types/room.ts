import type { PublicUser } from './user';

export type RoomMode = 'multi_audio' | 'multi_camera' | 'vertical_live';

export type AudioSeatCount = 5 | 10 | 15 | 20;
/** 1×4, 2×4, 3×4 y 3×5. */
export type CameraSlotCount = 4 | 8 | 12 | 15;

export type RoomRole = 'host' | 'moderator' | 'member';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'failed';

/** Salas fijas de la casa (no tienen anfitrión con cuenta). */
export type RoomKind = 'normal' | 'reports';

export interface RoomSummary {
  id: string;
  title: string;
  coverUrl: string;
  mode: RoomMode;
  host: PublicUser;
  country: string;
  tags: string[];
  viewerCount: number;
  /** PK ganados seguidos (se reinicia al perder). */
  pkStreak?: number;
  isLocked: boolean;
  isPkActive: boolean;
  createdAt: string;
  kind?: RoomKind;
  /** Sala fija de la casa: siempre abierta, no se puede cerrar desde la app. */
  isHouse?: boolean;
}

export interface Room extends RoomSummary {
  announcement: string;
  seatCount: number;
  moderatorIds: string[];
  bannedUserIds: string[];
  isClosed: boolean;
  allowScreenShare: boolean;
  game: RoomGameState;
  seatTheme: SeatThemeState;
  /** Fondo personalizado que pone el anfitrión (null = portada desenfocada). */
  backgroundUrl?: string | null;
  /** El anfitrión permite enviar fotos en el chat. */
  allowPhotos?: boolean;
  /** Castigos propios de la ruleta del PK (null = lista normal). */
  pkPunishments?: string[] | null;
  /** Juego rápido activo en la sala (lo activa el anfitrión; solo uno a la vez). */
  funMode?: FunMode;
  /** Contador de regalos en los asientos (lo enciende o apaga el anfitrión o un administrador). */
  giftCounter?: boolean;
  /** Diseño de asientos (multi-audio). */
  seatLayout?: import('@/constants/seatLayouts').SeatLayout;
  seatShape?: import('@/constants/seatLayouts').SeatShape;
  /** Diseño multi-cámara. */
  cameraLayout?: import('@/constants/cameraLayouts').CameraDesign;
}

export type FunMode = 'none' | 'dice' | 'roulette';

export interface Seat {
  index: number;
  user: PublicUser | null;
  isLocked: boolean;
  isMuted: boolean; // silenciado por el anfitrión/moderador
  micOn: boolean; // estado del micrófono del propio usuario
  cameraOn: boolean;
  volume: number; // 0..1, usado para el anillo luminoso
  stickerId: string | null;
  stickerExpiresAt: number | null;
  reaction: string | null;
  reactionExpiresAt: number | null;
}

export interface RoomMember {
  user: PublicUser;
  role: RoomRole;
  joinedAt: number;
  seatIndex: number | null;
}

export type ChatMessageKind = 'text' | 'gift' | 'system' | 'join' | 'pk' | 'moderation' | 'image' | 'fun' | 'sticker';

export interface ChatMessage {
  id: string;
  roomId: string;
  kind: ChatMessageKind;
  user: PublicUser | null;
  text: string;
  language: string;
  translatedText?: string;
  giftId?: string;
  giftCount?: number;
  /** Color de la burbuja de chat que compró quien escribe. */
  bubbleColor?: string;
  /** Foto enviada en el chat (kind = 'image'). */
  imageUrl?: string;
  createdAt: number;
  /** Mensaje al que responde (copia corta: sigue visible aunque el original ya no esté en pantalla). */
  replyTo?: ChatReplyRef;
}

export interface ChatReplyRef {
  id: string;
  userId: string | null;
  userName: string;
  text: string;
}

export interface SeatInvite {
  id: string;
  roomId: string;
  from: PublicUser;
  toUserId: string;
  seatIndex: number;
  createdAt: number;
}

export interface ScreenShareState {
  status: 'idle' | 'requested' | 'active';
  userId: string | null;
  userName: string | null;
}

export interface DjTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  url: string;
}

export interface DjState {
  djUserId: string | null;
  queue: DjTrack[];
  currentIndex: number;
  isPlaying: boolean;
  positionSec: number;
  volume: number;
}

export type PkPhase = 'idle' | 'matching' | 'fighting' | 'punishment' | 'ended';

export interface PkState {
  phase: PkPhase;
  opponentRoomId: string | null;
  opponentHost: PublicUser | null;
  ourScore: number;
  theirScore: number;
  endsAt: number | null;
  durationSec: number;
  punishment: string | null;
  winner: 'us' | 'them' | 'draw' | null;
}

export interface TopDonor {
  user: PublicUser;
  totalCoins: number;
}

export type GameId = 'parchis' | 'domino' | 'uno' | 'ajedrez';

/** Juego activo en la sala. Solo el anfitrión o un moderador puede activarlo o cerrarlo. */
export interface RoomGameState {
  gameId: GameId | null;
  /** Entradas que pueden elegir los jugadores (0 = gratis). */
  entries: number[];
  openedBy: PublicUser | null;
  openedAt: number | null;
  /** Mesa multijugador: solo juegan quienes están en un asiento y pulsan "Unirse". */
  table?: GameTable | null;
}

export type GameTableStatus = 'lobby' | 'playing' | 'finished' | 'cancelled';

export interface GameTable {
  sessionId: string;
  /** 2, 3 o 4 (ajedrez siempre 2). Lo decide el anfitrión o un administrador. */
  maxPlayers: number;
  /** Monedas que paga cada jugador al unirse (0 = gratis). El ganador se lleva el 90% del bote. */
  entry: number;
  /** En orden de llegada: el primero que se une es el asiento 0 del juego. */
  players: PublicUser[];
  status: GameTableStatus;
  seed: number;
  startedAt: number | null;
  winnerId?: string | null;
  /** Los espectadores ven las cartas/fichas de todos (UNO y dominó). Lo decide quien abre la mesa. */
  showHands?: boolean;
}

export interface GameResult {
  user: PublicUser;
  gameId: GameId;
  result: 'win' | 'lose' | 'draw';
  entry: number;
  prize: number;
}

export type SeatThemeId = 'normal' | 'royal' | 'corazon-real' | 'dragon-rojo' | 'dragon-imperial' | 'corazon-glass' | 'estrella-glass' | 'diablito-glass';

/** Tema de asientos aplicado a la sala por el anfitrión (caduca a los 15 días de la compra). */
export interface SeatThemeState {
  id: SeatThemeId;
  expiresAt: number | null;
}

/** Resultado de búsqueda de YouTube. */
export interface VideoItem {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationText: string;
  durationSec: number;
  isLive: boolean;
}

/** Video puesto en una sala multi-audio (estado compartido; cada teléfono lo reproduce sincronizado). */
export interface RoomVideo extends VideoItem {
  playing: boolean;
  /** Posición (s) en el momento `updatedAt`. */
  positionSec: number;
  /** Hora del servidor (ms) del último cambio. */
  updatedAt: number;
  seatCount: number;
  prevSeatCount: number;
  setBy: string | null;
  /** Luz RGB detrás de la pantalla (la apaga el anfitrión o un moderador). */
  rgbOn: boolean;
}

export const VIDEO_SEAT_COUNTS = [4, 6, 8, 10] as const;
