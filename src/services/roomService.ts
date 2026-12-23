import { VERTICAL_SEATS } from '@/constants/cameraLayouts';
import { NO_GAME } from '@/constants/games';
import { HOUSE_HOST, resolveCover } from '@/constants/reports';
import { DEFAULT_SEAT_THEME } from '@/constants/seatImages';
import type { ChatMessage, GameId, RoomKind, PublicUser, Room, RoomGameState, RoomMode, RoomSummary, Seat, SeatThemeId, SeatThemeState, TopDonor } from '@/types';
import { coverFor, uid } from '@/utils';

import { MOCK_ROOMS, MOCK_USERS } from './mockData';
import { supabase } from './supabase';

interface RoomRow {
  id: string;
  title: string;
  cover_url: string;
  mode: RoomMode;
  host_id: string | null;
  host_name: string | null;
  kind: RoomKind | null;
  is_house: boolean | null;
  country: string;
  tags: string[];
  viewer_count: number;
  is_locked: boolean;
  pk_streak?: number;
  is_pk_active: boolean;
  announcement: string;
  seat_count: number;
  is_closed: boolean;
  allow_screen_share: boolean;
  active_game: GameId | null;
  game_entries: number[] | null;
  game_state: RoomGameState | null;
  seat_theme: SeatThemeId | null;
  seat_theme_expires_at: string | null;
  background_url?: string | null;
  allow_photos?: boolean | null;
  pk_punishments?: string[] | null;
  fun_mode?: string | null;
  gift_counter?: boolean | null;
  seat_layout?: string | null;
  seat_shape?: string | null;
  camera_layout?: string | null;
  created_at: string;
  host?: {
    id: string;
    display_name: string;
    avatar_url: string;
    level: number;
    vip_tier: PublicUser['vipTier'];
    frame_id: PublicUser['frameId'];
    country: string;
    camera_frame_id?: string | null;
  } | null;
}

const ROOM_SELECT = '*, host:profiles!rooms_host_id_fkey(id, display_name, avatar_url, level, vip_tier, frame_id, country)';

const mapHost = (row: RoomRow): PublicUser => {
  // Salas de la casa: no tienen anfitrión con cuenta.
  if (!row.host_id) return { ...HOUSE_HOST, displayName: row.host_name ?? HOUSE_HOST.displayName };
  return mapAccountHost(row, row.host_id);
};

const mapAccountHost = (row: RoomRow, hostId: string): PublicUser => ({
  id: row.host?.id ?? hostId,
  displayName: row.host?.display_name ?? 'Anfitrión',
  avatarUrl: row.host?.avatar_url ?? '',
  level: row.host?.level ?? 1,
  vipTier: row.host?.vip_tier ?? 'none',
  frameId: row.host?.frame_id ?? 'none',
  country: row.host?.country ?? row.country,
});

const roomFromRow = (row: RoomRow, moderatorIds: string[] = [], bannedUserIds: string[] = []): Room => ({
  id: row.id,
  title: row.title,
  // La foto del cuadro de la sala es la misma que su fondo (si tiene uno puesto).
  coverUrl: row.background_url ? row.background_url : resolveCover(row.cover_url),
  mode: row.mode,
  host: mapHost(row),
  kind: row.kind ?? 'normal',
  isHouse: !!row.is_house,
  country: row.country,
  tags: row.tags ?? [],
  viewerCount: row.viewer_count,
  pkStreak: row.pk_streak ?? 0,
  isLocked: row.is_locked,
  isPkActive: row.is_pk_active,
  createdAt: row.created_at,
  announcement: row.announcement,
  seatCount: row.seat_count,
  moderatorIds,
  bannedUserIds,
  isClosed: row.is_closed,
  allowScreenShare: row.allow_screen_share,
  game: row.active_game
    ? { ...(row.game_state ?? NO_GAME), gameId: row.active_game, entries: row.game_entries ?? NO_GAME.entries }
    : NO_GAME,
  seatTheme: row.seat_theme
    ? { id: row.seat_theme, expiresAt: row.seat_theme_expires_at ? new Date(row.seat_theme_expires_at).getTime() : null }
    : DEFAULT_SEAT_THEME,
  backgroundUrl: row.background_url ?? null,
  allowPhotos: !!row.allow_photos,
  pkPunishments: Array.isArray(row.pk_punishments) ? row.pk_punishments.filter((x) => typeof x === 'string') : null,
  giftCounter: row.gift_counter !== false,
  funMode: row.fun_mode === 'dice' || row.fun_mode === 'roulette' ? row.fun_mode : 'none',
  seatLayout: (['grid', 'circle', 'pyramid', 'stage', 'arc'] as const).find((l) => l === row.seat_layout) ?? 'grid',
  seatShape: row.seat_shape === 'heart' ? 'heart' : 'circle',
  cameraLayout: row.camera_layout === 'spotlight' || row.camera_layout === 'mosaic' ? row.camera_layout : 'grid',
});

// Salas creadas localmente en modo mock.
const localRooms: Room[] = [];

export const emptySeat = (index: number): Seat => ({
  index,
  user: null,
  isLocked: false,
  isMuted: false,
  micOn: false,
  cameraOn: false,
  volume: 0,
  stickerId: null,
  stickerExpiresAt: null,
  reaction: null,
  reactionExpiresAt: null,
});

/** "ID 000111" o "000111" → sufijo de ID de sala (como se muestra en la cabecera de la sala). */
const roomIdQuery = (q?: string): string | null => {
  const t = (q ?? '').trim().replace(/^id\s*/i, '').toLowerCase();
  return /^[0-9a-f]{6}$/.test(t) ? t : null;
};

export const listRooms = async (filter?: { mode?: RoomMode; query?: string }): Promise<RoomSummary[]> => {
  const idQ = roomIdQuery(filter?.query);
  if (!supabase) {
    const all = [...localRooms, ...MOCK_ROOMS].filter((r) => !r.isClosed).sort((a, b) => Number(!!b.isHouse) - Number(!!a.isHouse));
    return all.filter(
      (r) =>
        (!filter?.mode || r.mode === filter.mode) &&
        (!filter?.query || r.title.toLowerCase().includes(filter.query.toLowerCase()) || (!!idQ && r.id.toLowerCase().endsWith(idQ))),
    );
  }
  let query = supabase
    .from('rooms')
    .select(ROOM_SELECT)
    .eq('is_closed', false)
    .order('is_house', { ascending: false })
    .order('viewer_count', { ascending: false })
    .limit(50);
  if (filter?.mode) query = query.eq('mode', filter.mode);
  if (filter?.query && !idQ) query = query.ilike('title', `%${filter.query}%`);
  if (idQ) query = query.limit(500);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data as RoomRow[];
  if (idQ) {
    const q = filter!.query!.toLowerCase();
    return rows.filter((r) => r.id.toLowerCase().endsWith(idQ) || String(r.title ?? '').toLowerCase().includes(q)).map((row) => roomFromRow(row));
  }
  return rows.map((row) => roomFromRow(row));
};

export const getRoom = async (roomId: string): Promise<Room | null> => {
  if (!supabase) {
    // Copia: el estado de la sala solo debe cambiar por eventos en tiempo real, no por mutación.
    const found = [...localRooms, ...MOCK_ROOMS].find((r) => r.id === roomId);
    return found ? { ...found, game: { ...found.game }, seatTheme: { ...found.seatTheme } } : null;
  }
  const { data, error } = await supabase.from('rooms').select(ROOM_SELECT).eq('id', roomId).maybeSingle<RoomRow>();
  if (error) throw error;
  if (!data) return null;
  const [{ data: mods }, { data: bans }] = await Promise.all([
    supabase.from('room_members').select('user_id').eq('room_id', roomId).eq('role', 'moderator'),
    supabase.from('room_bans').select('user_id').eq('room_id', roomId),
  ]);
  return roomFromRow(
    data,
    (mods ?? []).map((m: { user_id: string }) => m.user_id),
    (bans ?? []).map((b: { user_id: string }) => b.user_id),
  );
};

export const createRoom = async (params: {
  title: string;
  mode: RoomMode;
  seatCount: number;
  tags: string[];
  host: PublicUser;
  announcement: string;
  seatLayout?: Room['seatLayout'];
  seatShape?: Room['seatShape'];
  cameraLayout?: Room['cameraLayout'];
}): Promise<Room> => {
  if (!supabase) {
    const room: Room = {
      id: uid('room'),
      title: params.title,
      coverUrl: coverFor(params.title),
      mode: params.mode,
      host: params.host,
      country: params.host.country,
      tags: params.tags,
      viewerCount: 1,
      isLocked: false,
      isPkActive: false,
      createdAt: new Date().toISOString(),
      announcement: params.announcement,
      seatCount: params.seatCount,
      moderatorIds: [],
      bannedUserIds: [],
      isClosed: false,
      allowScreenShare: true,
      game: NO_GAME,
      seatTheme: DEFAULT_SEAT_THEME,
      seatLayout: params.seatLayout ?? 'grid',
      seatShape: params.seatShape ?? 'circle',
      cameraLayout: params.cameraLayout ?? 'grid',
    };
    localRooms.unshift(room);
    return room;
  }
  const { data, error } = await supabase
    .from('rooms')
    .insert({
      title: params.title,
      cover_url: coverFor(params.title),
      mode: params.mode,
      host_id: params.host.id,
      country: params.host.country,
      tags: params.tags,
      announcement: params.announcement,
      seat_count: params.seatCount,
      ...(params.mode === 'multi_audio' ? { seat_layout: params.seatLayout ?? 'grid', seat_shape: params.seatShape ?? 'circle' } : {}),
      ...(params.mode === 'multi_camera' ? { camera_layout: params.cameraLayout ?? 'grid' } : {}),
    })
    .select(ROOM_SELECT)
    .single<RoomRow>();
  if (error) throw error;
  return roomFromRow(data);
};

export const updateRoomConfig = async (
  roomId: string,
  patch: {
    seatCount?: number;
    mode?: RoomMode;
    announcement?: string;
    isPkActive?: boolean;
    game?: RoomGameState;
    seatTheme?: SeatThemeState;
    backgroundUrl?: string | null;
    coverUrl?: string;
    allowPhotos?: boolean;
    pkPunishments?: string[] | null;
  },
): Promise<void> => {
  if (!supabase) {
    const room = [...localRooms, ...MOCK_ROOMS].find((r) => r.id === roomId);
    if (room) Object.assign(room, patch);
    return;
  }
  const { error } = await supabase
    .from('rooms')
    .update({
      ...(patch.seatCount !== undefined ? { seat_count: patch.seatCount } : {}),
      ...(patch.mode ? { mode: patch.mode } : {}),
      ...(patch.announcement !== undefined ? { announcement: patch.announcement } : {}),
      ...(patch.isPkActive !== undefined ? { is_pk_active: patch.isPkActive } : {}),
      ...(patch.backgroundUrl !== undefined ? { background_url: patch.backgroundUrl } : {}),
      // Fondo nuevo = portada nueva (quedan sincronizadas en la lista de salas).
      ...(patch.backgroundUrl ? { cover_url: patch.backgroundUrl } : {}),
      ...(patch.coverUrl ? { cover_url: patch.coverUrl } : {}),
      ...(patch.allowPhotos !== undefined ? { allow_photos: patch.allowPhotos } : {}),
      ...(patch.pkPunishments !== undefined ? { pk_punishments: patch.pkPunishments } : {}),
      ...(patch.seatTheme
        ? { seat_theme: patch.seatTheme.id, seat_theme_expires_at: patch.seatTheme.expiresAt ? new Date(patch.seatTheme.expiresAt).toISOString() : null }
        : {}),
      ...(patch.game ? { active_game: patch.game.gameId, game_entries: patch.game.entries, game_state: patch.game } : {}),
    })
    .eq('id', roomId);
  if (error) throw error;
};

export const closeRoom = async (roomId: string): Promise<void> => {
  if (!supabase) {
    const room = [...localRooms, ...MOCK_ROOMS].find((r) => r.id === roomId);
    if (room && !room.isHouse) room.isClosed = true;
    return;
  }
  const { error } = await supabase.from('rooms').update({ is_closed: true }).eq('id', roomId);
  if (error) throw error;
};

/** Carga los asientos actuales. En mock, rellena algunos con usuarios simulados. */
export const fetchSeats = async (room: Room): Promise<Seat[]> => {
  const count = room.mode === 'vertical_live' ? VERTICAL_SEATS : room.seatCount;
  const seats = Array.from({ length: count }, (_, i) => emptySeat(i));

  if (!supabase && room.isHouse) {
    // Sala de la casa: sin anfitrión sentado; algunas personas esperando ayuda.
    [11, 16].forEach((u, i) => {
      seats[i + 1] = { ...seats[i + 1], user: MOCK_USERS[u], micOn: false };
    });
    return seats;
  }
  if (!supabase) {
    const hostIsBot = MOCK_USERS.some((u) => u.id === room.host.id);
    seats[0] = { ...seats[0], user: room.host, micOn: hostIsBot, cameraOn: hostIsBot && room.mode !== 'multi_audio' };
    const others = MOCK_USERS.filter((u) => u.id !== room.host.id);
    const fill = room.mode === 'vertical_live' ? 0 : Math.min(count - 1, Math.ceil(count * 0.5));
    for (let i = 1; i <= fill; i += 1) {
      seats[i] = { ...seats[i], user: others[i - 1], micOn: true, cameraOn: room.mode === 'multi_camera' };
    }
    if (count > 4) seats[count - 1] = { ...seats[count - 1], user: null, isLocked: true };
    return seats;
  }

  const { data, error } = await supabase
    .from('room_seats')
    .select('seat_index, is_locked, is_muted, mic_on, camera_on, user:profiles(id, display_name, avatar_url, level, vip_tier, frame_id, country, camera_frame_id)')
    .eq('room_id', room.id);
  if (error) throw error;
  type SeatRow = {
    seat_index: number;
    is_locked: boolean;
    is_muted: boolean;
    mic_on: boolean;
    camera_on: boolean;
    user: NonNullable<RoomRow['host']> | NonNullable<RoomRow['host']>[] | null;
  };
  (data as unknown as SeatRow[]).forEach((row) => {
    if (row.seat_index >= count) return;
    const u = Array.isArray(row.user) ? row.user[0] : row.user;
    seats[row.seat_index] = {
      ...seats[row.seat_index],
      isLocked: row.is_locked,
      isMuted: row.is_muted,
      micOn: row.mic_on,
      cameraOn: row.camera_on,
      user: u
        ? { id: u.id, displayName: u.display_name, avatarUrl: u.avatar_url, level: u.level, vipTier: u.vip_tier, frameId: u.frame_id, country: u.country, cameraFrameId: u.camera_frame_id ?? null }
        : null,
    };
  });
  return seats;
};

/** Persiste un asiento (fuente de verdad para quien entra tarde a la sala). */
/** Guarda si el micrófono y la cámara de un asiento están encendidos (lo ven la sala rival en el PK y quien entra después). */
/** El anfitrión avisa que sigue en la sala y cuántas personas hay. */
export const sendRoomHeartbeat = async (roomId: string, viewers: number): Promise<void> => {
  if (!supabase) return;
  await supabase.rpc('room_heartbeat', { p_room: roomId, p_viewers: viewers }).then(
    () => undefined,
    () => undefined,
  );
};

export const persistSeatMedia = async (roomId: string, seatIndex: number, userId: string, micOn: boolean, cameraOn: boolean): Promise<void> => {
  if (!supabase) return;
  await supabase.from('room_seats').update({ mic_on: micOn, camera_on: cameraOn, updated_at: new Date().toISOString() }).eq('room_id', roomId).eq('seat_index', seatIndex).eq('user_id', userId);
};

export const persistSeat = async (roomId: string, seat: Seat): Promise<void> => {
  if (!supabase) return;
  // Una persona solo puede estar en un asiento: al cambiarse (o si quedó un asiento viejo guardado), se libera el anterior primero.
  if (seat.user) {
    await supabase
      .from('room_seats')
      .update({ user_id: null, mic_on: false, camera_on: false, updated_at: new Date().toISOString() })
      .eq('room_id', roomId)
      .eq('user_id', seat.user.id)
      .neq('seat_index', seat.index);
  }
  const { error } = await supabase.from('room_seats').upsert(
    {
      room_id: roomId,
      seat_index: seat.index,
      user_id: seat.user?.id ?? null,
      is_locked: seat.isLocked,
      is_muted: seat.isMuted,
      mic_on: seat.micOn,
      camera_on: seat.cameraOn,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'room_id,seat_index' },
  );
  if (error) console.warn('[rooms] no se pudo guardar el asiento', error.message);
};

export const persistChatMessage = async (message: ChatMessage): Promise<void> => {
  if (!supabase || (message.kind !== 'text' && message.kind !== 'image' && message.kind !== 'sticker') || !message.user) return;
  const { error } = await supabase.from('chat_messages').insert({
    room_id: message.roomId,
    user_id: message.user.id,
    kind: message.kind === 'sticker' ? 'image' : message.kind,
    is_sticker: message.kind === 'sticker',
    text: message.text,
    language: message.language,
    image_url: message.imageUrl ?? null,
    reply_to_id: message.replyTo?.id ?? null,
    reply_user_name: message.replyTo?.userName ?? null,
    reply_text: message.replyTo?.text ?? null,
  });
  if (error) console.warn('[rooms] no se pudo guardar el mensaje', error.message);
};

export const fetchRecentChat = async (roomId: string): Promise<ChatMessage[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, room_id, kind, text, language, created_at, image_url, is_sticker, reply_to_id, reply_user_name, reply_text, user:profiles(id, display_name, avatar_url, level, vip_tier, frame_id, country)')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) return [];
  type Row = { id: string; room_id: string; kind: ChatMessage['kind']; text: string; language: string; created_at: string; image_url: string | null; is_sticker?: boolean | null; reply_to_id: string | null; reply_user_name: string | null; reply_text: string | null; user: NonNullable<RoomRow['host']> | NonNullable<RoomRow['host']>[] | null };
  return (data as unknown as Row[])
    .map((row) => {
      const u = Array.isArray(row.user) ? row.user[0] : row.user;
      return {
        id: row.id,
        roomId: row.room_id,
        kind: row.is_sticker ? 'sticker' : row.kind,
        text: row.text,
        language: row.language,
        createdAt: new Date(row.created_at).getTime(),
        ...(row.image_url ? { imageUrl: row.image_url } : {}),
        ...(row.reply_to_id ? { replyTo: { id: row.reply_to_id, userId: null, userName: row.reply_user_name ?? '', text: row.reply_text ?? '' } } : {}),
        user: u ? { id: u.id, displayName: u.display_name, avatarUrl: u.avatar_url, level: u.level, vipTier: u.vip_tier, frameId: u.frame_id, country: u.country } : null,
      };
    })
    .reverse();
};

export const setModerator = async (roomId: string, userId: string, isModerator: boolean): Promise<void> => {
  if (!supabase) return;
  const { error } = await supabase
    .from('room_members')
    .upsert({ room_id: roomId, user_id: userId, role: isModerator ? 'moderator' : 'member' }, { onConflict: 'room_id,user_id' });
  if (error) throw error;
};

export const banFromRoom = async (roomId: string, userId: string, bannedBy: string): Promise<void> => {
  if (!supabase) return;
  const { error } = await supabase.from('room_bans').upsert({ room_id: roomId, user_id: userId, banned_by: bannedBy }, { onConflict: 'room_id,user_id' });
  if (error) throw error;
};

/** Total de regalos (en monedas) recibido por cada usuario en la sala desde que se encendió el contador. */
export const fetchGiftTotals = async (roomId: string): Promise<Record<string, number>> => {
  if (!supabase) return {};
  const { data, error } = await supabase.rpc('room_gift_totals', { p_room: roomId });
  if (error || !data) return {};
  const out: Record<string, number> = {};
  for (const r of data as { user_id: string; total: number }[]) out[r.user_id] = Number(r.total) || 0;
  return out;
};

export const fetchTopDonors = async (roomId: string): Promise<TopDonor[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('room_top_donors', { p_room_id: roomId, p_limit: 20 });
  if (error) return [];
  type Row = { user_id: string; display_name: string; avatar_url: string; level: number; vip_tier: PublicUser['vipTier']; frame_id: PublicUser['frameId']; country: string; total_coins: number };
  return (data as Row[]).map((r) => ({
    user: { id: r.user_id, displayName: r.display_name, avatarUrl: r.avatar_url, level: r.level, vipTier: r.vip_tier, frameId: r.frame_id, country: r.country },
    totalCoins: r.total_coins,
  }));
};

/** Elige una sala rival para PK (otra sala activa en modo live/multi). */
export const findPkOpponent = async (roomId: string): Promise<Room | null> => {
  const rooms = await listRooms();
  const candidates = rooms.filter((r) => r.id !== roomId);
  if (candidates.length === 0) return null;
  const pickRoom = candidates[Math.floor(Math.random() * candidates.length)];
  return getRoom(pickRoom.id);
};
