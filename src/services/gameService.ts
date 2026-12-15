import { DAILY_GAME_PRIZE_CAP, gameInfo } from '@/constants/games';
import { appStore, creditCoins, spendCoins } from '@/store/appStore';
import type { GameId } from '@/types';
import { todayKey } from '@/utils';

import { supabase } from './supabase';

/** Mensaje que envía un juego (ver games/LEEME-INTEGRACION.md). */
export interface GameMessage {
  source?: string;
  type: 'wallet:get' | 'wallet:debit' | 'wallet:credit' | 'partida:inicio' | 'partida:fin' | 'mp:commit' | 'mp:intent' | 'mp:result';
  game?: string;
  id?: string;
  amount?: number;
  reason?: string;
  entrada?: number;
  resultado?: 'win' | 'lose' | 'draw';
  premio?: number;
  // Multijugador
  seq?: number;
  action?: unknown;
  winnerSeat?: number | null;
  winnerId?: string | null;
}

export interface WalletReplyPayload {
  id?: string;
  ok?: boolean;
  balance: number;
}

export interface MatchFinished {
  result: 'win' | 'lose' | 'draw';
  entry: number;
  prize: number;
}

// Premios ganados hoy (límite diario), compartido entre partidas.
const prizeLedger = { day: todayKey(), total: 0 };
const addToLedger = (amount: number): boolean => {
  const today = todayKey();
  if (prizeLedger.day !== today) {
    prizeLedger.day = today;
    prizeLedger.total = 0;
  }
  if (prizeLedger.total + amount > DAILY_GAME_PRIZE_CAP) return false;
  prizeLedger.total += amount;
  return true;
};

/**
 * Puente entre un juego (WebView) y el monedero de la app.
 *
 * El juego corre en el teléfono y podría manipularse, así que aquí NO se confía en él:
 * - solo se cobran entradas de la lista que puso el anfitrión;
 * - el premio se calcula aquí (entrada × multiplicador del catálogo), ignorando el `premio` que manda el juego;
 * - se paga como máximo un premio por entrada cobrada;
 * - los `id` repetidos (reintentos) devuelven la misma respuesta sin mover monedas dos veces;
 * - hay un límite diario de premios.
 * Con Supabase, las mismas reglas se aplican en el servidor con las RPC game_* (supabase/schema.sql).
 */
export class GameWalletBridge {
  private processed = new Map<string, WalletReplyPayload>();
  private openEntry = 0; // entrada cobrada de la partida en curso
  private payoutDue = 0; // premio validado pendiente de pagar
  private matchOpen = false;
  private matchStartedAt = 0;

  constructor(
    private readonly gameId: GameId,
    private readonly roomId: string,
    private readonly allowedEntries: number[],
    private readonly onFinished: (m: MatchFinished) => void,
  ) {}

  balance(): number {
    return appStore.getState().wallet.coins;
  }

  /** Procesa un mensaje del juego y devuelve la respuesta para WalletReply (o null si no hay que responder). */
  async handle(msg: GameMessage): Promise<WalletReplyPayload | null> {
    switch (msg.type) {
      case 'wallet:get':
        return { balance: this.balance() };

      case 'wallet:debit':
        return this.idempotent(msg.id, () => this.debit(msg.amount ?? 0, msg.id ?? ''));

      case 'wallet:credit':
        return this.idempotent(msg.id, () => this.credit(msg.amount ?? 0, msg.id ?? ''));

      case 'partida:inicio': {
        const entry = msg.entrada ?? 0;
        // Si la entrada declarada no coincide con la cobrada, la partida no paga premio.
        if (entry !== this.openEntry) this.openEntry = 0;
        this.matchOpen = true;
        this.matchStartedAt = Date.now();
        this.payoutDue = 0;
        return null;
      }

      case 'partida:fin': {
        if (!this.matchOpen) return null;
        this.matchOpen = false;
        const result = msg.resultado ?? 'lose';
        const info = gameInfo(this.gameId);
        const entry = this.openEntry;
        // Una partida real dura al menos 30 s: una "victoria" más rápida no paga (misma regla que el servidor).
        const longEnough = Date.now() - this.matchStartedAt >= 30_000;
        const due =
          entry <= 0 ? 0 : result === 'win' && longEnough ? Math.floor(entry * info.multiplier) : result === 'draw' && info.drawRefunds ? entry : 0;
        this.payoutDue = due;
        this.openEntry = 0;
        if (supabase) {
          const { data, error } = await supabase.rpc('game_finish', { p_room_id: this.roomId, p_game: this.gameId, p_result: result });
          if (!error && typeof data === 'number') this.payoutDue = data;
        }
        this.onFinished({ result, entry, prize: this.payoutDue });
        return null;
      }

      default:
        return null;
    }
  }

  /**
   * Si el anfitrión cierra el juego (o la sala) con una partida pagada en curso, se devuelve la entrada.
   * Si es el propio jugador quien sale, pierde la entrada (misma regla que dentro del juego).
   */
  async refundOpenEntry(): Promise<number> {
    const amount = this.openEntry;
    if (amount <= 0 || !this.matchOpen) return 0;
    this.openEntry = 0;
    this.matchOpen = false;
    if (supabase) {
      const { error } = await supabase.rpc('game_refund_open', { p_room_id: this.roomId });
      if (error) return 0;
    }
    creditCoins(amount, 'mission', `Devolución de entrada (${gameInfo(this.gameId).name} cerrado)`);
    return amount;
  }

  private async debit(amount: number, opId: string): Promise<WalletReplyPayload> {
    const fail = { ok: false, balance: this.balance() };
    if (!Number.isFinite(amount) || amount <= 0 || !this.allowedEntries.includes(amount)) return fail;
    if (supabase) {
      const { error } = await supabase.rpc('game_debit', { p_op_id: opId, p_room_id: this.roomId, p_game: this.gameId, p_amount: amount });
      if (error) return fail;
    }
    if (!spendCoins(amount, 'store', `Entrada de ${gameInfo(this.gameId).name}`)) return fail;
    this.openEntry = amount; // empezar otra partida pagada hace perder la anterior
    this.payoutDue = 0;
    return { ok: true, balance: this.balance() };
  }

  private async credit(amount: number, opId: string): Promise<WalletReplyPayload> {
    const fail = { ok: false, balance: this.balance() };
    if (!Number.isFinite(amount) || amount <= 0 || amount > this.payoutDue) return fail;
    if (!addToLedger(amount)) return fail;
    if (supabase) {
      const { error } = await supabase.rpc('game_credit', { p_op_id: opId, p_room_id: this.roomId, p_amount: amount });
      if (error) return fail;
    }
    this.payoutDue = 0;
    creditCoins(amount, 'mission', `Premio de ${gameInfo(this.gameId).name}`);
    return { ok: true, balance: this.balance() };
  }

  private async idempotent(opId: string | undefined, run: () => Promise<WalletReplyPayload>): Promise<WalletReplyPayload> {
    if (!opId) return { ok: false, balance: this.balance() };
    const previous = this.processed.get(opId);
    if (previous) return { ...previous, id: opId, balance: this.balance() };
    const result = await run();
    this.processed.set(opId, result);
    return { ...result, id: opId };
  }
}

/** Parámetros que el juego lee como si fueran la query string. */
export const buildGameQuery = (entries: number[], gameId: GameId, balance: number): string =>
  new URLSearchParams({
    wallet: 'app',
    balance: String(balance),
    entradas: entries.join(','),
    premio: String(gameInfo(gameId).multiplier),
  }).toString();
