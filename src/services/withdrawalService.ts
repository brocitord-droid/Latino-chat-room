import { supabase } from './supabase';

/** 1000 diamantes = US$ 5.00 · mínimo 2000 diamantes (lo mismo que valida el servidor). */
export const WITHDRAW_MIN = 2000;
export const usdForDiamonds = (d: number) => Math.round(((d * 5) / 1000) * 100) / 100;

export type WithdrawMethod = 'paypal' | 'binance' | 'bank';
export const WITHDRAW_METHODS: { id: WithdrawMethod; label: string; placeholder: string }[] = [
  { id: 'paypal', label: 'PayPal', placeholder: 'Correo de PayPal' },
  { id: 'binance', label: 'Binance Pay', placeholder: 'ID o correo de Binance Pay' },
  { id: 'bank', label: 'Transferencia', placeholder: 'Banco, titular y número de cuenta' },
];

export interface WithdrawalRequest {
  id: string;
  diamonds: number;
  usd: number;
  method: WithdrawMethod;
  status: 'pending' | 'paid' | 'rejected';
  note: string;
  createdAt: number;
}

export const myWithdrawals = async (): Promise<WithdrawalRequest[]> => {
  if (!supabase) return [];
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data } = await supabase
    .from('withdrawal_requests')
    .select('id, diamonds, usd, method, status, note, created_at')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(20);
  return ((data ?? []) as { id: string; diamonds: number; usd: number; method: WithdrawMethod; status: WithdrawalRequest['status']; note: string; created_at: string }[]).map((r) => ({
    id: r.id,
    diamonds: Number(r.diamonds),
    usd: Number(r.usd),
    method: r.method,
    status: r.status,
    note: r.note,
    createdAt: new Date(r.created_at).getTime(),
  }));
};

export const requestWithdrawal = async (diamonds: number, method: WithdrawMethod, account: string): Promise<{ ok: true; usd: number } | { ok: false; error: string }> => {
  if (!supabase) return { ok: false, error: 'Los retiros solo funcionan con la cuenta conectada al servidor.' };
  if (!Number.isInteger(diamonds) || diamonds < WITHDRAW_MIN) return { ok: false, error: `El mínimo es ${WITHDRAW_MIN.toLocaleString()} diamantes.` };
  if (account.trim().length < 4) return { ok: false, error: 'Escribe tu cuenta para recibir el pago.' };
  const { data, error } = await supabase.rpc('request_withdrawal', { p_diamonds: diamonds, p_method: method, p_account: account.trim() });
  if (error) {
    const m = error.message;
    if (m.includes('insufficient_diamonds')) return { ok: false, error: 'No tienes suficientes diamantes.' };
    if (m.includes('pending_exists')) return { ok: false, error: 'Ya tienes un retiro pendiente. Espera a que el equipo lo revise.' };
    if (m.includes('min_2000')) return { ok: false, error: `El mínimo es ${WITHDRAW_MIN.toLocaleString()} diamantes.` };
    return { ok: false, error: 'No se pudo enviar la solicitud.' };
  }
  return { ok: true, usd: Number((data as { usd: number }).usd) };
};
