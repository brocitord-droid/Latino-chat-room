import { isMockBackend, supabase } from '@/services/supabase';
import { syncWalletFromServer } from '@/services/economyService';

/** Videollamadas privadas de pago: quien llama paga monedas por minuto y quien recibe gana diamantes. */
export type CallStatus = 'ringing' | 'active' | 'declined' | 'cancelled' | 'missed' | 'ended';

export interface VideoCall {
  id: string;
  callerId: string;
  calleeId: string;
  status: CallStatus;
  pricePerMin: number;
  calleeShare: number;
  minutesBilled: number;
  startedAt: number | null;
}

type Row = {
  id: string; caller_id: string; callee_id: string; status: CallStatus;
  price_per_min: number; callee_share: number | string; minutes_billed: number; started_at: string | null;
};

export const toCall = (r: Row): VideoCall => ({
  id: r.id,
  callerId: r.caller_id,
  calleeId: r.callee_id,
  status: r.status,
  pricePerMin: Number(r.price_per_min),
  calleeShare: Number(r.callee_share),
  minutesBilled: Number(r.minutes_billed),
  startedAt: r.started_at ? new Date(r.started_at).getTime() : null,
});

export const callChannel = (callId: string) => `call-${callId}`;
export const DEFAULT_CALL_PRICE = 60;

const ERRORS: Record<string, string> = {
  insufficient_coins: 'No tienes monedas suficientes para llamar.',
  busy: 'Esa persona está en otra llamada.',
  invalid_callee: 'No se puede llamar a este usuario.',
  not_authenticated: 'Inicia sesión para llamar.',
  not_found: 'La llamada ya no existe.',
};
const friendly = (msg: string) => {
  const key = Object.keys(ERRORS).find((k) => msg.includes(k));
  return key ? ERRORS[key] : 'No se pudo completar la llamada.';
};

const rpc = async (fn: string, args: Record<string, unknown>): Promise<VideoCall> => {
  if (!supabase || isMockBackend) throw new Error('Las videollamadas necesitan conexión con el servidor.');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(friendly(error.message));
  const row = (Array.isArray(data) ? data[0] : data) as Row | null;
  if (!row) throw new Error('No se pudo completar la llamada.');
  return toCall(row);
};

export const fetchCallPrice = async (): Promise<number> => {
  if (!supabase || isMockBackend) return DEFAULT_CALL_PRICE;
  const { data } = await supabase.from('video_call_settings').select('price_per_min').maybeSingle();
  return data ? Number(data.price_per_min) : DEFAULT_CALL_PRICE;
};

export const startCall = (calleeId: string) => rpc('call_start', { p_callee: calleeId });
export const answerCall = async (callId: string, accept: boolean) => {
  const c = await rpc('call_answer', { p_call: callId, p_accept: accept });
  return c;
};
/** Cobra el minuto siguiente cuando toca; devuelve el estado actual de la llamada. */
export const tickCall = async (callId: string) => {
  const c = await rpc('call_tick', { p_call: callId });
  void syncWalletFromServer();
  return c;
};
export const endCall = async (callId: string) => {
  try {
    const c = await rpc('call_end', { p_call: callId });
    void syncWalletFromServer();
    return c;
  } catch {
    return null;
  }
};

export const fetchCall = async (callId: string): Promise<VideoCall | null> => {
  if (!supabase || isMockBackend) return null;
  const { data } = await supabase.from('video_calls').select('*').eq('id', callId).maybeSingle();
  return data ? toCall(data as Row) : null;
};

/** Escucha los cambios de una llamada concreta. */
export const subscribeCall = (callId: string, onChange: (c: VideoCall) => void): (() => void) => {
  if (!supabase || isMockBackend) return () => undefined;
  const client = supabase;
  const ch = client
    .channel(`video-call-${callId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'video_calls', filter: `id=eq.${callId}` }, (p) => onChange(toCall(p.new as Row)))
    .subscribe();
  return () => void client.removeChannel(ch);
};

/** Escucha llamadas entrantes para el usuario actual. */
export const subscribeIncomingCalls = (userId: string, onIncoming: (c: VideoCall) => void): (() => void) => {
  if (!supabase || isMockBackend) return () => undefined;
  const client = supabase;
  const ch = client
    .channel(`video-calls-in-${userId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'video_calls', filter: `callee_id=eq.${userId}` }, (p) => {
      const c = toCall(p.new as Row);
      if (c.status === 'ringing') onIncoming(c);
    })
    .subscribe();
  return () => void client.removeChannel(ch);
};
