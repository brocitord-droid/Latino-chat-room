import type { RoomVideo, VideoItem } from '@/types';

import { supabase } from './supabase';

export type VideoFilter = 'all' | 'live' | 'music';

/** Transmisiones sugeridas fijas (se muestran al instante; el servidor actualiza miniatura e ID si cambió). */
export const SUGGESTED_VIDEOS: VideoItem[] = [
  { videoId: 'jfKfPfyJRdk', title: 'lofi hip hop radio 📚 beats to relax/study to', channel: 'Lofi Girl', thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg', durationText: 'EN VIVO', durationSec: 0, isLive: true },
  { videoId: '4xDzrJKXOOY', title: 'synthwave radio 🌌 beats to chill/game to', channel: 'Lofi Girl', thumbnail: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg', durationText: 'EN VIVO', durationSec: 0, isLive: true },
  { videoId: '', title: 'Jazz cálido en vivo ☕', channel: 'Radio de jazz', thumbnail: '', durationText: 'EN VIVO', durationSec: 0, isLive: true },
  { videoId: '', title: 'La Tierra desde la Estación Espacial 🌍', channel: 'NASA', thumbnail: '', durationText: 'EN VIVO', durationSec: 0, isLive: true },
];

// ---------------- Demo (sin backend) ----------------
const DEMO_RESULTS: VideoItem[] = [
  ...SUGGESTED_VIDEOS.slice(0, 2),
  { videoId: 'kJQP7kiw5Fk', title: 'Luis Fonsi - Despacito ft. Daddy Yankee', channel: 'Luis Fonsi', thumbnail: 'https://i.ytimg.com/vi/kJQP7kiw5Fk/hqdefault.jpg', durationText: '4:42', durationSec: 282, isLive: false },
  { videoId: 'JGwWNGJdvx8', title: 'Ed Sheeran - Shape of You', channel: 'Ed Sheeran', thumbnail: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg', durationText: '4:24', durationSec: 264, isLive: false },
];
const demoVideos = new Map<string, RoomVideo | null>();
/** Oyentes locales: quien pone o controla el video lo ve al instante, sin esperar al tiempo real. */
const localListeners = new Map<string, Set<(v: RoomVideo | null) => void>>();
const emitLocal = (roomId: string, v: RoomVideo | null) => localListeners.get(roomId)?.forEach((l) => l(v));
const demoEmit = (roomId: string) => emitLocal(roomId, demoVideos.get(roomId) ?? null);
const refreshLocal = async (roomId: string) => emitLocal(roomId, await fetchRoomVideo(roomId));

// ---------------- Búsqueda ----------------
export const searchVideos = async (q: string, filter: VideoFilter): Promise<VideoItem[]> => {
  const query = q.trim();
  if (!query) return [];
  if (!supabase) {
    const all = DEMO_RESULTS.filter((v) => (filter === 'live' ? v.isLive : true));
    return all.filter((v) => `${v.title} ${v.channel}`.toLowerCase().includes(query.toLowerCase())).concat(all).slice(0, 20);
  }
  const { data, error } = await supabase.functions.invoke('youtube-search', { body: { q: query, filter } });
  if (error) throw error;
  return ((data as { items?: VideoItem[] })?.items ?? []).slice(0, 20);
};

export const fetchSuggestedVideos = async (): Promise<VideoItem[]> => {
  if (!supabase) return SUGGESTED_VIDEOS.filter((v) => v.videoId);
  try {
    const { data, error } = await supabase.functions.invoke('youtube-search', { body: { suggested: true } });
    if (error) throw error;
    const items = (data as { items?: VideoItem[] })?.items ?? [];
    return items.length ? items.slice(0, 4) : SUGGESTED_VIDEOS.filter((v) => v.videoId);
  } catch {
    return SUGGESTED_VIDEOS.filter((v) => v.videoId);
  }
};

// ---------------- Reloj del servidor ----------------
let clockOffset = 0;
let clockAt = 0;
/** Diferencia (ms) entre el reloj del servidor y el del teléfono, para que todos vean el mismo segundo. */
export const syncServerClock = async (): Promise<number> => {
  if (!supabase || Date.now() - clockAt < 60_000) return clockOffset;
  try {
    const t0 = Date.now();
    const { data, error } = await supabase.rpc('server_now_ms');
    const t1 = Date.now();
    if (!error && typeof data === 'number') {
      clockOffset = data - (t0 + t1) / 2;
      clockAt = t1;
    }
  } catch {
    // seguimos con el reloj local
  }
  return clockOffset;
};
export const serverNow = (): number => Date.now() + clockOffset;

/** Segundo en el que debería ir el video ahora mismo. */
export const expectedPosition = (v: RoomVideo): number =>
  v.playing ? v.positionSec + Math.max(0, serverNow() - v.updatedAt) / 1000 : v.positionSec;

// ---------------- Estado de la sala ----------------
type Row = {
  room_id: string;
  video_id: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration_sec: number;
  is_live: boolean;
  playing: boolean;
  position_sec: number;
  seat_count: number;
  prev_seat_count: number;
  set_by: string | null;
  updated_at: string;
  rgb_on?: boolean | null;
};
const fromRow = (r: Row): RoomVideo => ({
  videoId: r.video_id,
  title: r.title,
  channel: r.channel,
  thumbnail: r.thumbnail || `https://i.ytimg.com/vi/${r.video_id}/hqdefault.jpg`,
  durationText: '',
  durationSec: r.duration_sec,
  isLive: r.is_live,
  playing: r.playing,
  positionSec: Number(r.position_sec) || 0,
  updatedAt: new Date(r.updated_at).getTime(),
  seatCount: r.seat_count,
  prevSeatCount: r.prev_seat_count,
  setBy: r.set_by,
  rgbOn: r.rgb_on ?? true,
});

export const fetchRoomVideo = async (roomId: string): Promise<RoomVideo | null> => {
  if (!supabase) return demoVideos.get(roomId) ?? null;
  const { data, error } = await supabase.from('room_video').select('*').eq('room_id', roomId).maybeSingle<Row>();
  if (error) return null;
  return data ? fromRow(data) : null;
};

/** Escucha los cambios del video (los escribe solo el servidor, tras comprobar anfitrión o moderador). */
export const subscribeRoomVideo = (roomId: string, onChange: (v: RoomVideo | null) => void): (() => void) => {
  const set = localListeners.get(roomId) ?? new Set();
  set.add(onChange);
  localListeners.set(roomId, set);
  if (!supabase) return () => set.delete(onChange);
  const client = supabase;
  // Respaldo por si el tiempo real se corta: revisamos cada 15 s.
  const poll = setInterval(() => void fetchRoomVideo(roomId).then(onChange), 15000);
  const channel = client
    .channel(`room-video:${roomId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_video', filter: `room_id=eq.${roomId}` }, (payload) => {
      if (payload.eventType === 'DELETE') onChange(null);
      else onChange(fromRow(payload.new as Row));
    })
    .subscribe((status) => {
      // Al (re)conectar, recargamos por si nos perdimos un cambio.
      if (status === 'SUBSCRIBED') void fetchRoomVideo(roomId).then(onChange);
    });
  return () => {
    set.delete(onChange);
    clearInterval(poll);
    void client.removeChannel(channel);
  };
};

const rpcError = (m: string): string => {
  if (m.includes('only_staff')) return 'Solo el anfitrión o un moderador puede controlar el video.';
  if (m.includes('only_multi_audio')) return 'El video solo está disponible en salas de multi-audio.';
  if (m.includes('no_video')) return 'No hay video puesto.';
  if (m.includes('invalid_seats')) return 'Elige 4, 6, 8 o 10 asientos.';
  return `No se pudo cambiar el video (${m.slice(0, 80)}). Inténtalo otra vez.`;
};

export const setRoomVideo = async (roomId: string, item: VideoItem, seatCount: number, prevSeatCount: number, me: string): Promise<string | null> => {
  if (!supabase) {
    const prev = demoVideos.get(roomId);
    demoVideos.set(roomId, { ...item, playing: true, positionSec: 0, updatedAt: serverNow(), seatCount, prevSeatCount: prev?.prevSeatCount ?? prevSeatCount, setBy: me, rgbOn: prev?.rgbOn ?? true });
    demoEmit(roomId);
    return null;
  }
  const { error } = await supabase.rpc('room_video_set', {
    p_room_id: roomId,
    p_video_id: item.videoId,
    p_title: item.title,
    p_channel: item.channel,
    p_thumbnail: item.thumbnail,
    p_duration_sec: item.durationSec,
    p_is_live: item.isLive,
    p_seat_count: seatCount,
  });
  if (error) return rpcError(error.message);
  await refreshLocal(roomId);
  return null;
};

export const controlRoomVideo = async (roomId: string, playing: boolean, positionSec: number): Promise<string | null> => {
  if (!supabase) {
    const v = demoVideos.get(roomId);
    if (!v) return 'No hay video puesto.';
    demoVideos.set(roomId, { ...v, playing, positionSec: Math.max(0, positionSec), updatedAt: serverNow() });
    demoEmit(roomId);
    return null;
  }
  const { error } = await supabase.rpc('room_video_control', { p_room_id: roomId, p_playing: playing, p_position_sec: Math.max(0, positionSec) });
  if (error) return rpcError(error.message);
  await refreshLocal(roomId);
  return null;
};

export const clearRoomVideo = async (roomId: string): Promise<{ error: string | null; prevSeatCount: number | null }> => {
  if (!supabase) {
    const v = demoVideos.get(roomId);
    demoVideos.set(roomId, null);
    demoEmit(roomId);
    return { error: null, prevSeatCount: v?.prevSeatCount ?? null };
  }
  const { data, error } = await supabase.rpc('room_video_clear', { p_room_id: roomId });
  if (error) return { error: rpcError(error.message), prevSeatCount: null };
  emitLocal(roomId, null);
  return { error: null, prevSeatCount: typeof data === 'number' ? data : null };
};

export const formatClock = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec % 60);
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

/** Enciende o apaga la luz RGB de la pantalla (solo anfitrión o moderador; lo comprueba el servidor). */
export const setRoomVideoRgb = async (roomId: string, on: boolean): Promise<string | null> => {
  if (!supabase) {
    const v = demoVideos.get(roomId);
    if (!v) return 'No hay video puesto.';
    demoVideos.set(roomId, { ...v, rgbOn: on });
    demoEmit(roomId);
    return null;
  }
  const { error } = await supabase.rpc('room_video_rgb', { p_room_id: roomId, p_on: on });
  if (error) return rpcError(error.message);
  await refreshLocal(roomId);
  return null;
};
