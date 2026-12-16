import { potPrize } from '@/constants/games';
import { creditCoins, spendCoins } from '@/store/appStore';
import type { GameId } from '@/types';
import { uid } from '@/utils';

import { syncWalletFromServer } from './economyService';
import { supabase } from './supabase';

/**
 * Mesas de juego multijugador.
 * - Supabase: todo el dinero lo mueve el servidor (RPC game_session_*), y el bote solo se paga
 *   cuando la mayoría de los jugadores reporta el mismo ganador.
 * - Demo: se cobra y se paga en el monedero local.
 */
export type TableResult = { ok: true; sessionId?: string; seed?: number } | { ok: false; error: string };

const ERR: Record<string, string> = {
  not_seated: 'Sube a un asiento para unirte al juego.',
  table_full: 'La mesa ya está llena.',
  insufficient_coins: 'No tienes monedas suficientes para la entrada.',
  not_in_lobby: 'La partida ya empezó o se cerró.',
  need_two_players: 'Hacen falta al menos 2 jugadores.',
  only_staff: 'Solo el anfitrión o un administrador puede hacerlo.',
  already_joined: 'Ya estás en la mesa.',
};
const fail = (message: string): TableResult => {
  const key = Object.keys(ERR).find((k) => message.includes(k));
  return { ok: false, error: key ? ERR[key] : 'No se pudo completar. Inténtalo otra vez.' };
};

export const openTable = async (roomId: string, gameId: GameId, maxPlayers: number, entry: number): Promise<TableResult> => {
  if (!supabase) return { ok: true, sessionId: uid('mesa') };
  const { data, error } = await supabase.rpc('game_session_open', { p_room_id: roomId, p_game: gameId, p_max_players: maxPlayers, p_entry: entry });
  if (error) return fail(error.message);
  return { ok: true, sessionId: data as string };
};

export const joinTable = async (sessionId: string, entry: number, gameName: string): Promise<TableResult> => {
  if (!supabase) {
    if (entry > 0 && !spendCoins(entry, 'store', `Entrada de ${gameName}`)) return fail('insufficient_coins');
    return { ok: true };
  }
  const { error } = await supabase.rpc('game_session_join', { p_session_id: sessionId });
  if (error) return fail(error.message);
  void syncWalletFromServer();
  return { ok: true };
};

export const leaveTable = async (sessionId: string, entry: number, gameName: string): Promise<TableResult> => {
  if (!supabase) {
    if (entry > 0) creditCoins(entry, 'mission', `Devolución de entrada de ${gameName}`);
    return { ok: true };
  }
  const { error } = await supabase.rpc('game_session_leave', { p_session_id: sessionId });
  if (error) return fail(error.message);
  void syncWalletFromServer();
  return { ok: true };
};

/** Orden oficial de los jugadores (el del servidor): todos los teléfonos usan el mismo. */
export const fetchTablePlayerOrder = async (sessionId: string): Promise<string[] | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase.from('game_sessions').select('players').eq('id', sessionId).maybeSingle();
  if (error || !data) return null;
  return (data.players as string[] | null) ?? null;
};

export const startTable = async (sessionId: string): Promise<TableResult> => {
  if (!supabase) return { ok: true, seed: (Math.random() * 2147483647) | 0 };
  const { data, error } = await supabase.rpc('game_session_start', { p_session_id: sessionId });
  if (error) return fail(error.message);
  return { ok: true, seed: data as number };
};

/** Cierra la mesa y devuelve las entradas (anfitrión/administrador). */
export const cancelTable = async (sessionId: string, entry: number, iWasPlayer: boolean, gameName: string): Promise<TableResult> => {
  if (!supabase) {
    if (iWasPlayer && entry > 0) creditCoins(entry, 'mission', `Devolución de entrada de ${gameName}`);
    return { ok: true };
  }
  const { error } = await supabase.rpc('game_session_cancel', { p_session_id: sessionId });
  if (error) return fail(error.message);
  void syncWalletFromServer();
  return { ok: true };
};

/** Cada jugador reporta quién ganó (null = empate). Devuelve lo que este jugador cobra. */
export const reportTableResult = async (params: {
  sessionId: string;
  winnerId: string | null;
  meId: string;
  playerCount: number;
  entry: number;
  gameName: string;
}): Promise<number> => {
  const { sessionId, winnerId, meId, playerCount, entry, gameName } = params;
  if (!supabase) {
    if (!entry) return 0;
    if (winnerId === meId) {
      const prize = potPrize(entry, playerCount);
      creditCoins(prize, 'mission', `Premio de ${gameName}`);
      return prize;
    }
    if (winnerId === null) {
      creditCoins(entry, 'mission', `Empate en ${gameName}: devolución`);
      return entry;
    }
    return 0;
  }
  await supabase.rpc('game_session_report', { p_session_id: sessionId, p_winner: winnerId });
  await syncWalletFromServer();
  return 0;
};
