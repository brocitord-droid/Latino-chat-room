import { supabase } from './supabase';

/** Demo: contraseñas en memoria. */
const demoCodes = new Map<string, string>();
const demoAccess = new Set<string>();

/** ¿Puedo entrar a esta sala? (privadas: anfitrión, moderadores, equipo o quien ya puso la contraseña). */
export const canEnterRoom = async (roomId: string): Promise<boolean> => {
  if (!supabase) return !demoCodes.has(roomId) || demoAccess.has(roomId);
  const { data, error } = await supabase.rpc('room_can_enter', { p_room_id: roomId });
  if (error) return true; // si falla la comprobación, no bloqueamos (el servidor sigue protegiendo los cambios)
  return data !== false;
};

export const enterRoomPassword = async (roomId: string, code: string): Promise<{ ok: boolean; error?: string }> => {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Escribe los 6 dígitos.' };
  if (!supabase) {
    const ok = demoCodes.get(roomId) === code;
    if (ok) demoAccess.add(roomId);
    return ok ? { ok } : { ok, error: 'Contraseña incorrecta.' };
  }
  const { data, error } = await supabase.rpc('room_enter_password', { p_room_id: roomId, p_code: code });
  if (error) {
    if (error.message.includes('too_many_attempts')) return { ok: false, error: 'Demasiados intentos. Espera 5 minutos.' };
    return { ok: false, error: 'No se pudo comprobar. Inténtalo otra vez.' };
  }
  return data ? { ok: true } : { ok: false, error: 'Contraseña incorrecta.' };
};

/** El anfitrión pone (6 dígitos) o quita (null) la contraseña de la sala. */
export const setRoomPassword = async (roomId: string, code: string | null): Promise<{ ok: boolean; error?: string }> => {
  if (code !== null && !/^\d{6}$/.test(code)) return { ok: false, error: 'La contraseña debe tener 6 dígitos.' };
  if (!supabase) {
    if (code) demoCodes.set(roomId, code);
    else demoCodes.delete(roomId);
    return { ok: true };
  }
  const { error } = await supabase.rpc('room_set_password', { p_room_id: roomId, p_code: code ?? '' });
  if (error) return { ok: false, error: error.message.includes('only_host') ? 'Solo el anfitrión puede cambiar la contraseña.' : 'No se pudo guardar. Inténtalo otra vez.' };
  return { ok: true };
};
