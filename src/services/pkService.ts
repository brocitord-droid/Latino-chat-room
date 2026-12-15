import type { RoomSummary } from '@/types';

import { listRooms } from './roomService';
import { supabase } from './supabase';

/** PK real entre dos salas (con Supabase). Lo controla el servidor: invitación, puntos, voz y silencio. */
export interface PkMatch {
  id: string;
  roomA: string;
  roomB: string;
  hostA: string;
  hostB: string;
  status: 'pending' | 'active' | 'rejected' | 'cancelled' | 'ended';
  durationSec: number;
  startedAt: number | null;
  endsAt: number | null;
  voice: 'off' | 'requested_a' | 'requested_b' | 'on';
  muteA: boolean;
  muteB: boolean;
  scoreA: number;
  scoreB: number;
  /** Hora del servidor menos hora del teléfono (ms). */
  clockOffset: number;
}

type Row = {
  id: string;
  room_a: string;
  room_b: string;
  host_a: string;
  host_b: string;
  status: PkMatch['status'];
  duration_sec: number;
  started_at: string | null;
  ends_at: string | null;
  voice: PkMatch['voice'];
  mute_a: boolean;
  mute_b: boolean;
  score_a: number;
  score_b: number;
  now_ms: number;
};

export const fetchPkMatch = async (roomId: string): Promise<PkMatch | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('pk_current', { p_room: roomId });
  if (error) return null;
  const r = ((data ?? []) as Row[])[0];
  if (!r) return null;
  return {
    id: r.id,
    roomA: r.room_a,
    roomB: r.room_b,
    hostA: r.host_a,
    hostB: r.host_b,
    status: r.status,
    durationSec: r.duration_sec,
    startedAt: r.started_at ? new Date(r.started_at).getTime() : null,
    endsAt: r.ends_at ? new Date(r.ends_at).getTime() : null,
    voice: r.voice,
    muteA: r.mute_a,
    muteB: r.mute_b,
    scoreA: Number(r.score_a) || 0,
    scoreB: Number(r.score_b) || 0,
    clockOffset: Number(r.now_ms) - Date.now(),
  };
};

const errText = (m: string): string => {
  if (m.includes('busy')) return 'Esa sala (o la tuya) ya está en un PK.';
  if (m.includes('room_closed')) return 'Esa sala no está abierta ahora.';
  if (m.includes('house_room')) return 'Las salas oficiales no hacen PK.';
  if (m.includes('only_host')) return 'Solo el anfitrión puede hacer esto.';
  if (m.includes('not_pending')) return 'La invitación ya no está disponible.';
  if (m.includes('not_active')) return 'El PK ya terminó.';
  return 'No se pudo completar. Inténtalo otra vez.';
};

const call = async (fn: string, args: Record<string, unknown>): Promise<string | null> => {
  if (!supabase) return 'Necesitas conexión con el servidor.';
  const { error } = await supabase.rpc(fn, args);
  return error ? errText(error.message) : null;
};

export const invitePk = (fromRoom: string, toRoom: string, durationSec: number) => call('pk_invite', { p_from_room: fromRoom, p_to_room: toRoom, p_duration: durationSec });
export const respondPk = (id: string, accept: boolean) => call('pk_respond', { p_id: id, p_accept: accept });
export const stopPkMatch = (id: string) => call('pk_stop', { p_id: id });
export const pkVoice = (id: string, action: 'request' | 'accept' | 'reject' | 'stop') => call('pk_voice', { p_id: id, p_action: action });
export const pkMute = (id: string, muted: boolean) => call('pk_mute', { p_id: id, p_muted: muted });

/** Salas abiertas a las que se puede retar (no oficiales, no la mía). */
export const listPkRooms = async (myRoomId: string): Promise<RoomSummary[]> => {
  const rooms = await listRooms();
  return rooms.filter((r) => r.id !== myRoomId && !r.isHouse);
};

/** Racha de PK ganados seguidos de cada sala. */
export const fetchPkStreaks = async (roomA: string, roomB: string): Promise<Record<string, number>> => {
  if (!supabase) return {};
  const { data, error } = await supabase.rpc('pk_streaks', { p_a: roomA, p_b: roomB });
  if (error) return {};
  const out: Record<string, number> = {};
  ((data ?? []) as { room_id: string; streak: number }[]).forEach((r) => {
    out[r.room_id] = r.streak;
  });
  return out;
};
