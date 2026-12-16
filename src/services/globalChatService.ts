import { censor } from '@/services/chatFilter';
import { isMockBackend, supabase } from '@/services/supabase';
import { appStore, spendCoins } from '@/store/appStore';
import type { ChatMessage, PublicUser } from '@/types';

export const GLOBAL_MAX_CHARS = 116;
export const GLOBAL_DEFAULT_PRICE = 10;

type Row = {
  id: string;
  text: string;
  created_at: string;
  user: { id: string; display_name: string; avatar_url: string; level: number; vip_tier: PublicUser['vipTier']; frame_id: PublicUser['frameId']; country: string } | null;
};
const SELECT = 'id, text, created_at, user:profiles(id, display_name, avatar_url, level, vip_tier, frame_id, country)';

const toMessage = (r: Row): ChatMessage => ({
  id: `g-${r.id}`,
  roomId: 'global',
  kind: 'text',
  user: r.user ? { id: r.user.id, displayName: r.user.display_name, avatarUrl: r.user.avatar_url, level: r.user.level, vipTier: r.user.vip_tier, frameId: r.user.frame_id, country: r.user.country } : null,
  text: r.text,
  language: 'es',
  createdAt: new Date(r.created_at).getTime(),
});

export const fetchGlobalPrice = async (): Promise<number> => {
  if (!supabase || isMockBackend) return GLOBAL_DEFAULT_PRICE;
  const { data } = await supabase.from('global_chat_settings').select('price').maybeSingle();
  return data ? Number(data.price) : GLOBAL_DEFAULT_PRICE;
};

export const fetchGlobalMessages = async (): Promise<ChatMessage[]> => {
  if (!supabase || isMockBackend) return demo;
  const { data, error } = await supabase.from('global_messages').select(SELECT).order('created_at', { ascending: false }).limit(40);
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toMessage).reverse();
};

/** Escucha los mensajes globales nuevos (llegan a todas las salas). Devuelve la función para dejar de escuchar. */
export const subscribeGlobal = (onMessage: (m: ChatMessage) => void): (() => void) => {
  if (!supabase || isMockBackend) {
    demoListeners.add(onMessage);
    return () => demoListeners.delete(onMessage);
  }
  const client = supabase;
  const ch = client
    .channel('global-chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'global_messages' }, async (p) => {
      const id = (p.new as { id: string }).id;
      const { data } = await client.from('global_messages').select(SELECT).eq('id', id).maybeSingle();
      if (data) onMessage(toMessage(data as unknown as Row));
    })
    .subscribe();
  return () => {
    void client.removeChannel(ch);
  };
};

// Modo demo (sin servidor).
let demo: ChatMessage[] = [];
const demoListeners = new Set<(m: ChatMessage) => void>();

export const sendGlobalMessage = async (raw: string, price: number): Promise<{ ok: boolean; error: string | null }> => {
  const text = censor(raw.trim()).slice(0, GLOBAL_MAX_CHARS);
  if (!text) return { ok: false, error: null };
  if (!supabase || isMockBackend) {
    if (!spendCoins(price, 'global_chat', 'Mensaje global')) return { ok: false, error: `Necesitas ${price} monedas para enviar un mensaje global.` };
    const me = appStore.getState().user;
    const m: ChatMessage = { id: `g-demo-${Date.now()}`, roomId: 'global', kind: 'text', user: me ? { id: me.id, displayName: me.displayName, avatarUrl: me.avatarUrl, level: me.level, vipTier: me.vipTier, frameId: me.frameId, country: me.country } : null, text, language: 'es', createdAt: Date.now() };
    demo = [...demo, m].slice(-40);
    demoListeners.forEach((l) => l(m));
    return { ok: true, error: null };
  }
  const { data, error } = await supabase.rpc('send_global_message', { p_text: text });
  if (error) {
    const msg = error.message;
    if (msg.includes('insufficient_coins')) return { ok: false, error: `Necesitas ${price} monedas para enviar un mensaje global.` };
    if (msg.includes('too_fast')) return { ok: false, error: 'Espera unos segundos antes de enviar otro mensaje global.' };
    if (msg.includes('too_long')) return { ok: false, error: `Máximo ${GLOBAL_MAX_CHARS} caracteres.` };
    return { ok: false, error: 'No se pudo enviar el mensaje global.' };
  }
  const balance = Number((data as { balance?: number } | null)?.balance);
  if (Number.isFinite(balance)) {
    appStore.setState((s) => ({ wallet: { ...s.wallet, coins: balance } }));
  }
  return { ok: true, error: null };
};
