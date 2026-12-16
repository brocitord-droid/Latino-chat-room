import { VERTICAL_SEATS, seatCountLabel } from '@/constants/cameraLayouts';
import { REPORTS_WELCOME } from '@/constants/reports';
import { ENTRANCES } from '@/constants/catalog';
import { gameInfo } from '@/constants/games';
import { seatThemeInfo } from '@/constants/seatImages';
import { emptySeat } from '@/services/roomService';
import type {
  ChatMessage,
  DjState,
  GiftEvent,
  PkState,
  PresenceMember,
  PublicUser,
  Room,
  RoomEvent,
  ScreenShareState,
  Seat,
  SeatInvite,
  TopDonor,
} from '@/types';
import { uid } from '@/utils';

export type RoomStatus = 'loading' | 'ready' | 'closed' | 'kicked' | 'banned' | 'not_found' | 'error';

export interface SeatInteraction {
  id: string;
  fromIndex: number;
  toIndex: number;
  emoji: string;
  expiresAt: number;
}

export interface EntranceBanner {
  id: string;
  user: PublicUser;
  emoji: string;
  text: string;
  imageUrl?: string;
}

export interface RoomViewState {
  status: RoomStatus;
  error: string | null;
  room: Room | null;
  seats: Seat[];
  members: PresenceMember[];
  messages: ChatMessage[];
  giftQueue: GiftEvent[];
  donors: Record<string, TopDonor>;
  /** Monedas recibidas en regalos por cada usuario (contador de los asientos). */
  giftTotals: Record<string, number>;
  pk: PkState;
  dj: DjState;
  screenShare: ScreenShareState;
  invites: SeatInvite[];
  interactions: SeatInteraction[];
  entrance: EntranceBanner | null;
  /** Última tirada de dados recibida (la sala la anima y luego avisa en el chat). */
  lastDice: { id: string; seatIndex: number; userName: string; values: [number, number] } | null;
  /** Última tirada de la ruleta (000–999). */
  lastRoulette: { id: string; seatIndex: number; userName: string; number: string } | null;
}

export const initialPk: PkState = {
  phase: 'idle',
  opponentRoomId: null,
  opponentHost: null,
  ourScore: 0,
  theirScore: 0,
  endsAt: null,
  durationSec: 300,
  punishment: null,
  winner: null,
};

export const initialDj: DjState = {
  djUserId: null,
  queue: [],
  currentIndex: 0,
  isPlaying: false,
  positionSec: 0,
  volume: 0.7,
};

export const initialRoomState: RoomViewState = {
  lastDice: null,
  lastRoulette: null,
  status: 'loading',
  error: null,
  room: null,
  seats: [],
  members: [],
  messages: [],
  giftQueue: [],
  donors: {},
  giftTotals: {},
  pk: initialPk,
  dj: initialDj,
  screenShare: { status: 'idle', userId: null, userName: null },
  invites: [],
  interactions: [],
  entrance: null,
};

export type RoomAction =
  | { type: 'loaded'; room: Room; seats: Seat[]; messages: ChatMessage[]; donors: TopDonor[] }
  | { type: 'status'; status: RoomStatus; error?: string }
  | { type: 'presence'; members: PresenceMember[] }
  | { type: 'event'; event: RoomEvent; meId: string }
  | { type: 'gift_done'; id: string }
  | { type: 'gift_totals'; totals: Record<string, number> }
  | { type: 'dismiss_invite'; id: string }
  | { type: 'dismiss_entrance' }
  | { type: 'translated'; messageId: string; text: string }
  | { type: 'dj_progress'; positionSec: number }
  | { type: 'sweep'; now: number }
  /** Modo video (multi-audio): cambia los asientos sin pasar por el canal y deja un aviso en el chat. */
  | { type: 'video_mode'; seatCount: number; text: string | null };

// El chat de la sala guarda los últimos 30 mensajes: al llegar el 31 se borra el más viejo.
const MAX_MESSAGES = 30;
const STICKER_MS = 4000;
const REACTION_MS = 2500;
const INTERACTION_MS = 1800;

const system = (roomId: string, text: string, kind: ChatMessage['kind'] = 'system', user: PublicUser | null = null): ChatMessage => ({
  id: uid('sys'),
  roomId,
  kind,
  user,
  text,
  language: 'es',
  createdAt: Date.now(),
});

const pushMessage = (state: RoomViewState, message: ChatMessage): ChatMessage[] =>
  [...state.messages, message].slice(-MAX_MESSAGES);

const updateSeat = (seats: Seat[], index: number, patch: Partial<Seat>): Seat[] =>
  seats.map((s) => (s.index === index ? { ...s, ...patch } : s));

const resizeSeats = (seats: Seat[], count: number): Seat[] =>
  Array.from({ length: count }, (_, i) => seats[i] ?? emptySeat(i));

const userName = (state: RoomViewState, userId: string): string =>
  state.members.find((m) => m.user.id === userId)?.user.displayName ??
  state.seats.find((s) => s.user?.id === userId)?.user?.displayName ??
  'Un usuario';

const applyEvent = (state: RoomViewState, event: RoomEvent, meId: string): RoomViewState => {
  const roomId = state.room?.id ?? '';
  switch (event.type) {
    case 'chat':
      if (state.messages.some((m) => m.id === event.message.id)) return state;
      return { ...state, messages: pushMessage(state, event.message) };

    case 'gift': {
      const g = event.gift;
      const total = g.gift.price * g.count;
      const prev = state.donors[g.sender.id];
      const pk =
        state.pk.phase === 'fighting' && g.roomId === roomId ? { ...state.pk, ourScore: state.pk.ourScore + total } : state.pk;
      return {
        ...state,
        pk,
        giftQueue: [...state.giftQueue, g].slice(-12),
        donors: { ...state.donors, [g.sender.id]: { user: g.sender, totalCoins: (prev?.totalCoins ?? 0) + total } },
        giftTotals: g.roomId === roomId ? { ...state.giftTotals, [g.receiverId]: (state.giftTotals[g.receiverId] ?? 0) + total } : state.giftTotals,
        messages: pushMessage(state, {
          id: uid('gmsg'),
          roomId,
          kind: 'gift',
          user: g.sender,
          text: `envió ${g.gift.emoji} ${g.gift.name} x${g.count} a ${g.receiverName}`,
          language: 'es',
          giftId: g.gift.id,
          giftCount: g.count,
          createdAt: g.createdAt,
        }),
      };
    }

    case 'seat_take': {
      const target = state.seats[event.seatIndex];
      if (!target || target.user || target.isLocked) return state;
      // Un usuario solo puede ocupar un asiento.
      const cleared = state.seats.map((s) => (s.user?.id === event.user.id ? { ...emptySeat(s.index), isLocked: s.isLocked } : s));
      return {
        ...state,
        seats: updateSeat(cleared, event.seatIndex, { user: event.user, micOn: false, isMuted: false, volume: 0 }),
        invites: state.invites.filter((i) => i.toUserId !== event.user.id),
      };
    }

    case 'seat_leave': {
      const seat = state.seats[event.seatIndex];
      if (!seat || seat.user?.id !== event.userId) return state;
      return { ...state, seats: updateSeat(state.seats, event.seatIndex, { ...emptySeat(event.seatIndex), isLocked: seat.isLocked }) };
    }

    case 'seat_move': {
      const from = state.seats[event.fromIndex];
      const to = state.seats[event.toIndex];
      if (!from?.user || from.user.id !== event.userId || !to || to.user) return state;
      let seats = updateSeat(state.seats, event.toIndex, { user: from.user, micOn: from.micOn, cameraOn: from.cameraOn, isMuted: from.isMuted, isLocked: false });
      seats = updateSeat(seats, event.fromIndex, { ...emptySeat(event.fromIndex) });
      return { ...state, seats };
    }

    case 'seat_lock':
      return { ...state, seats: updateSeat(state.seats, event.seatIndex, { isLocked: event.locked }) };

    case 'seat_mute': {
      const seat = state.seats[event.seatIndex];
      const msg = seat?.user
        ? system(roomId, `${seat.user.displayName} fue ${event.muted ? 'silenciado' : 'reactivado'} por un moderador`, 'moderation')
        : null;
      return {
        ...state,
        seats: updateSeat(state.seats, event.seatIndex, { isMuted: event.muted, ...(event.muted ? { micOn: false } : {}) }),
        messages: msg ? pushMessage(state, msg) : state.messages,
      };
    }

    case 'seat_state':
      return { ...state, seats: updateSeat(state.seats, event.seatIndex, { micOn: event.micOn, cameraOn: event.cameraOn }) };

    case 'seat_sticker':
      return { ...state, seats: updateSeat(state.seats, event.seatIndex, { stickerId: event.stickerId, stickerExpiresAt: Date.now() + STICKER_MS }) };

    case 'seat_reaction':
      return { ...state, seats: updateSeat(state.seats, event.seatIndex, { reaction: event.emoji, reactionExpiresAt: Date.now() + REACTION_MS }) };

    case 'seat_interaction':
      return {
        ...state,
        interactions: [
          ...state.interactions,
          { id: uid('int'), fromIndex: event.fromIndex, toIndex: event.toIndex, emoji: event.emoji, expiresAt: Date.now() + INTERACTION_MS },
        ],
      };

    case 'seat_invite':
      if (event.invite.toUserId !== meId) return state;
      return { ...state, invites: [...state.invites.filter((i) => i.id !== event.invite.id), event.invite] };

    case 'seat_config': {
      if (!state.room) return state;
      return {
        ...state,
        room: { ...state.room, seatCount: event.seatCount, mode: event.mode },
        seats: resizeSeats(state.seats, event.mode === 'vertical_live' ? VERTICAL_SEATS : event.seatCount),
        messages: pushMessage(state, system(roomId, `La sala cambió a ${event.mode === 'multi_audio' ? 'Multi-audio' : event.mode === 'multi_camera' ? 'Multi-cámara' : 'Live vertical'} con ${event.mode === 'multi_camera' ? `cámaras ${seatCountLabel(event.mode, event.seatCount)}` : `${event.seatCount} asientos`}`)),
      };
    }

    case 'member_join': {
      const effect = ENTRANCES.find((e) => e.id === event.entranceEffectId) ?? ENTRANCES[0];
      return {
        ...state,
        entrance: effect.id !== 'none' ? { id: uid('ent'), user: event.user, emoji: effect.emoji, text: effect.text, imageUrl: effect.imageUrl } : state.entrance,
        messages: pushMessage(state, system(roomId, `${effect.emoji} ${event.user.displayName} ${effect.text}`, 'join', event.user)),
      };
    }

    case 'member_leave':
      return { ...state, members: state.members.filter((m) => m.user.id !== event.userId) };

    case 'kick': {
      if (event.userId === meId) return { ...state, status: 'kicked' };
      return {
        ...state,
        seats: state.seats.map((s) => (s.user?.id === event.userId ? { ...emptySeat(s.index), isLocked: s.isLocked } : s)),
        members: state.members.filter((m) => m.user.id !== event.userId),
        messages: pushMessage(state, system(roomId, `${userName(state, event.userId)} fue expulsado de la sala`, 'moderation')),
      };
    }

    case 'ban': {
      if (event.userId === meId) return { ...state, status: 'banned' };
      return {
        ...state,
        room: state.room ? { ...state.room, bannedUserIds: [...state.room.bannedUserIds, event.userId] } : state.room,
        seats: state.seats.map((s) => (s.user?.id === event.userId ? { ...emptySeat(s.index), isLocked: s.isLocked } : s)),
        members: state.members.filter((m) => m.user.id !== event.userId),
        messages: pushMessage(state, system(roomId, `${userName(state, event.userId)} fue vetado de la sala`, 'moderation')),
      };
    }

    case 'moderator': {
      if (!state.room) return state;
      const ids = new Set(state.room.moderatorIds);
      if (event.isModerator) ids.add(event.userId);
      else ids.delete(event.userId);
      return {
        ...state,
        room: { ...state.room, moderatorIds: [...ids] },
        messages: pushMessage(state, system(roomId, `${userName(state, event.userId)} ${event.isModerator ? 'ahora es moderador 🛡️' : 'ya no es moderador'}`, 'moderation')),
      };
    }

    case 'room_closed':
      return { ...state, status: 'closed' };

    case 'pk': {
      const prev = state.pk;
      const msgs: ChatMessage[] = [];
      if (prev.phase !== 'fighting' && event.state.phase === 'fighting') {
        msgs.push(system(roomId, `⚔️ ¡Comienza el PK contra ${event.state.opponentHost?.displayName ?? 'la sala rival'}!`, 'pk'));
      }
      if (prev.phase === 'fighting' && event.state.phase === 'punishment') {
        const result = event.state.winner === 'us' ? '¡Ganamos el PK! 🏆' : event.state.winner === 'them' ? 'Perdimos el PK 😢' : 'Empate en el PK 🤝';
        msgs.push(system(roomId, result, 'pk'));
      }
      if (event.state.punishment && event.state.punishment !== prev.punishment) {
        msgs.push(system(roomId, `🎡 Castigo: ${event.state.punishment}`, 'pk'));
      }
      return { ...state, pk: event.state, messages: msgs.reduce((acc, m) => [...acc, m].slice(-MAX_MESSAGES), state.messages) };
    }

    case 'dj':
      return { ...state, dj: event.state };

    case 'screen_share':
      return { ...state, screenShare: event.state };

    case 'game': {
      if (!state.room) return state;
      const prev = state.room.game;
      const next = event.state.gameId;
      const t = event.state.table;
      const sameSession = prev.table && t && prev.table.sessionId === t.sessionId;
      let text: string | null;
      if (!next) text = `🎮 ${event.by.displayName} cerró el juego de la sala`;
      else if (!sameSession && t) text = `${gameInfo(next).emoji} ${event.by.displayName} abrió una mesa de ${gameInfo(next).name} para ${t.maxPlayers}${t.entry ? ` · entrada ${t.entry} 🪙` : ' · gratis'}. Sube a un asiento y toca "Unirse"`;
      else if (t && prev.table?.status === 'lobby' && t.status === 'playing') text = `${gameInfo(next).emoji} ¡Empieza ${gameInfo(next).name}! Juegan: ${t.players.map((p) => p.displayName).join(', ')}`;
      else if (t && t.status === 'finished' && prev.table?.status !== 'finished') {
        const w = t.players.find((p) => p.id === t.winnerId);
        text = w ? `🏆 ${w.displayName} ganó ${gameInfo(next).name}${t.entry ? ` y se lleva ${Math.floor(t.entry * t.players.length * 0.9)} 🪙` : ''}` : `🤝 ${gameInfo(next).name} terminó en empate${t.entry ? ': se devolvieron las entradas' : ''}`;
      } else if (t && t.status === 'cancelled' && prev.table?.status !== 'cancelled') text = `🎮 ${event.by.displayName} cerró la mesa${t.entry ? ': se devolvieron las entradas' : ''}`;
      else text = null;
      const room = { ...state.room, game: event.state };
      return { ...state, room, messages: text ? pushMessage(state, system(roomId, text)) : state.messages };
    }

    case 'game_join': {
      const t = state.room?.game.table;
      if (!state.room || !t || t.sessionId !== event.sessionId || t.status !== 'lobby') return state;
      if (t.players.some((p) => p.id === event.user.id) || t.players.length >= t.maxPlayers) return state;
      const table = { ...t, players: [...t.players, event.user] };
      return {
        ...state,
        room: { ...state.room, game: { ...state.room.game, table } },
        messages: pushMessage(state, system(roomId, `🙋 ${event.user.displayName} se unió a la mesa (${table.players.length}/${t.maxPlayers})`)),
      };
    }

    case 'game_leave': {
      const t = state.room?.game.table;
      if (!state.room || !t || t.sessionId !== event.sessionId || t.status !== 'lobby') return state;
      const table = { ...t, players: t.players.filter((p) => p.id !== event.userId) };
      return { ...state, room: { ...state.room, game: { ...state.room.game, table } } };
    }

    case 'game_mp':
      return state;

    case 'seat_theme': {
      if (!state.room) return state;
      const theme = seatThemeInfo(event.theme.id);
      return {
        ...state,
        room: { ...state.room, seatTheme: event.theme },
        messages: pushMessage(state, system(roomId, `🎨 ${event.by.displayName} puso el tema de asientos "${theme.name}"`)),
      };
    }

    case 'game_result': {
      const r = event.result;
      const info = gameInfo(r.gameId);
      const text =
        r.result === 'win'
          ? `🏆 ${r.user.displayName} ganó en ${info.name}${r.prize ? ` y se llevó ${r.prize} 🪙` : ''}`
          : r.result === 'draw'
            ? `🤝 ${r.user.displayName} empató en ${info.name}`
            : `${info.emoji} ${r.user.displayName} perdió una partida de ${info.name}`;
      return { ...state, messages: pushMessage(state, system(roomId, text, 'pk')) };
    }

    case 'room_style': {
      if (!state.room) return state;
      const room = {
        ...state.room,
        ...(event.backgroundUrl !== undefined ? { backgroundUrl: event.backgroundUrl } : {}),
        ...(event.allowPhotos !== undefined ? { allowPhotos: event.allowPhotos } : {}),
      };
      const note =
        event.allowPhotos !== undefined
          ? event.allowPhotos
            ? `📷 ${event.by.displayName} activó las fotos en el chat`
            : `🚫 ${event.by.displayName} desactivó las fotos en el chat`
          : event.backgroundUrl
            ? `🖼️ ${event.by.displayName} cambió el fondo de la sala`
            : `🖼️ ${event.by.displayName} quitó el fondo de la sala`;
      return { ...state, room, messages: pushMessage(state, system(roomId, note)) };
    }

    case 'dice':
      return { ...state, lastDice: { id: event.id, seatIndex: event.seatIndex, userName: event.userName, values: event.values } };

    case 'local_note':
      return { ...state, messages: pushMessage(state, system(roomId, event.text, event.fun ? 'fun' : 'system')) };

    case 'roulette':
      return { ...state, lastRoulette: { id: event.id, seatIndex: event.seatIndex, userName: event.userName, number: event.number } };

    case 'gift_counter': {
      if (!state.room) return state;
      return {
        ...state,
        room: { ...state.room, giftCounter: event.on },
        // Al encenderlo empieza de cero.
        giftTotals: event.on ? {} : state.giftTotals,
        messages: pushMessage(state, system(roomId, `${event.by.displayName} ${event.on ? '🎁 encendió el contador de regalos' : 'apagó el contador de regalos'}`)),
      };
    }

    case 'fun_mode': {
      if (!state.room) return state;
      const label = event.mode === 'dice' ? '🎲 activó los dados' : event.mode === 'roulette' ? '🎰 activó la ruleta 000–999' : 'apagó los dados y la ruleta';
      return { ...state, room: { ...state.room, funMode: event.mode }, messages: pushMessage(state, system(roomId, `${event.by.displayName} ${label}`)) };
    }

    case 'announcement':
      return {
        ...state,
        room: state.room ? { ...state.room, announcement: event.text } : state.room,
        messages: pushMessage(state, system(roomId, `📢 ${event.text}`)),
      };

    default:
      return state;
  }
};

export const roomReducer = (state: RoomViewState, action: RoomAction): RoomViewState => {
  switch (action.type) {
    case 'gift_totals':
      return { ...state, giftTotals: action.totals };

    case 'loaded':
      return {
        ...state,
        status: 'ready',
        room: action.room,
        seats: action.seats,
        messages: [
          ...action.messages,
          system(action.room.id, `📢 ${action.room.announcement}`),
          ...(action.room.kind === 'reports' ? [system(action.room.id, REPORTS_WELCOME)] : []),
        ].slice(-MAX_MESSAGES),
        donors: Object.fromEntries(action.donors.map((d) => [d.user.id, d])),
        pk: action.room.isPkActive ? state.pk : initialPk,
      };
    case 'status':
      return { ...state, status: action.status, error: action.error ?? null };
    case 'presence':
      return { ...state, members: action.members };
    case 'event':
      return applyEvent(state, action.event, action.meId);
    case 'gift_done':
      return { ...state, giftQueue: state.giftQueue.filter((g) => g.id !== action.id) };
    case 'dismiss_invite':
      return { ...state, invites: state.invites.filter((i) => i.id !== action.id) };
    case 'dismiss_entrance':
      return { ...state, entrance: null };
    case 'translated':
      return {
        ...state,
        messages: state.messages.map((m) => (m.id === action.messageId ? { ...m, translatedText: action.text } : m)),
      };
    case 'video_mode': {
      if (!state.room) return state;
      const seatCount = action.seatCount;
      const same = state.room.seatCount === seatCount && state.seats.length === seatCount;
      return {
        ...state,
        room: same ? state.room : { ...state.room, seatCount },
        seats: same ? state.seats : resizeSeats(state.seats, seatCount),
        messages: action.text ? pushMessage(state, system(state.room.id, action.text)) : state.messages,
      };
    }
    case 'dj_progress':
      return { ...state, dj: { ...state.dj, positionSec: action.positionSec } };
    case 'sweep': {
      const now = action.now;
      let changed = false;
      const seats = state.seats.map((s) => {
        const stickerExpired = s.stickerExpiresAt !== null && s.stickerExpiresAt <= now;
        const reactionExpired = s.reactionExpiresAt !== null && s.reactionExpiresAt <= now;
        if (!stickerExpired && !reactionExpired) return s;
        changed = true;
        return {
          ...s,
          ...(stickerExpired ? { stickerId: null, stickerExpiresAt: null } : {}),
          ...(reactionExpired ? { reaction: null, reactionExpiresAt: null } : {}),
        };
      });
      const interactions = state.interactions.filter((i) => i.expiresAt > now);
      if (!changed && interactions.length === state.interactions.length) return state;
      return { ...state, seats, interactions };
    }
    default:
      return state;
  }
};
