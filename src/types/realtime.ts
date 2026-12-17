import type { GiftEvent } from './economy';
import type { ChatMessage, DjState, FunMode, GameResult, PkState, RoomGameState, RoomMode, SeatThemeState, ScreenShareState, Seat, SeatInvite } from './room';
import type { PublicUser } from './user';

/** Eventos que viajan por el canal de tiempo real de una sala. */
export type RoomEvent =
  | { type: 'chat'; message: ChatMessage }
  | { type: 'gift'; gift: GiftEvent }
  | { type: 'seat_take'; seatIndex: number; user: PublicUser }
  | { type: 'seat_leave'; seatIndex: number; userId: string }
  | { type: 'seat_move'; fromIndex: number; toIndex: number; userId: string }
  | { type: 'seat_lock'; seatIndex: number; locked: boolean }
  | { type: 'seat_mute'; seatIndex: number; muted: boolean }
  | { type: 'seat_state'; seatIndex: number; micOn: boolean; cameraOn: boolean }
  | { type: 'seat_sticker'; seatIndex: number; stickerId: string }
  | { type: 'seat_reaction'; seatIndex: number; emoji: string }
  | { type: 'seat_interaction'; fromIndex: number; toIndex: number; emoji: string }
  | { type: 'seat_invite'; invite: SeatInvite }
  | { type: 'seat_config'; seatCount: number; mode: RoomMode }
  | { type: 'member_join'; user: PublicUser; entranceEffectId: string }
  | { type: 'member_leave'; userId: string }
  | { type: 'kick'; userId: string; by: string }
  | { type: 'ban'; userId: string; by: string }
  | { type: 'moderator'; userId: string; isModerator: boolean }
  | { type: 'room_closed'; by: string }
  | { type: 'pk'; state: PkState }
  | { type: 'dj'; state: DjState }
  | { type: 'screen_share'; state: ScreenShareState }
  | { type: 'announcement'; text: string }
  | { type: 'game'; state: RoomGameState; by: PublicUser }
  | { type: 'game_result'; result: GameResult }
  | { type: 'seat_theme'; theme: SeatThemeState; by: PublicUser }
  | { type: 'game_join'; sessionId: string; user: PublicUser }
  | { type: 'game_leave'; sessionId: string; userId: string }
  | { type: 'game_mp'; sessionId: string; kind: 'commit' | 'intent' | 'sync' | 'log'; seq?: number; action: unknown; from: string }
  | { type: 'dice'; id: string; seatIndex: number; userName: string; values: [number, number] }
  /** Solo local (no viaja por el canal): aviso del sistema en el chat. */
  | { type: 'local_note'; text: string; fun?: boolean }
  | { type: 'fun_mode'; mode: FunMode; by: PublicUser }
  | { type: 'pk_punishments'; list: string[] | null }
  | { type: 'gift_counter'; on: boolean; by: PublicUser }
  | { type: 'roulette'; id: string; seatIndex: number; userName: string; number: string }
  | { type: 'room_style'; backgroundUrl?: string | null; allowPhotos?: boolean; by: PublicUser };

export type RoomEventHandler = (event: RoomEvent) => void;

export interface PresenceMember {
  user: PublicUser;
  onlineAt: number;
}

export interface SeatSnapshot {
  seats: Seat[];
}
