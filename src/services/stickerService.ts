import { uploadImage } from '@/services/socialService';
import { isMockBackend, supabase } from '@/services/supabase';

export const MAX_STICKERS = 15;
export interface UserSticker {
  id: string;
  url: string;
}

// Modo demo (sin servidor): se guardan en memoria.
let demo: UserSticker[] = [];

export const listMyStickers = async (userId: string): Promise<UserSticker[]> => {
  if (!supabase || isMockBackend) return demo;
  const { data, error } = await supabase.from('user_stickers').select('id, url').eq('user_id', userId).order('created_at', { ascending: true }).limit(MAX_STICKERS);
  if (error) throw error;
  return (data ?? []) as UserSticker[];
};

export const addSticker = async (userId: string, localUri: string): Promise<{ sticker: UserSticker | null; error: string | null }> => {
  if (!supabase || isMockBackend) {
    if (demo.length >= MAX_STICKERS) return { sticker: null, error: `Máximo ${MAX_STICKERS} stickers. Borra uno para agregar otro.` };
    const s = { id: `demo-${Date.now()}`, url: localUri };
    demo = [...demo, s];
    return { sticker: s, error: null };
  }
  let url: string;
  try {
    url = await uploadImage('chat', localUri, userId);
  } catch {
    return { sticker: null, error: 'No se pudo subir la imagen. Inténtalo otra vez.' };
  }
  const { data, error } = await supabase.from('user_stickers').insert({ user_id: userId, url }).select('id, url').single();
  if (error) {
    return { sticker: null, error: error.message.includes('sticker_limit') ? `Máximo ${MAX_STICKERS} stickers. Borra uno para agregar otro.` : 'No se pudo guardar el sticker.' };
  }
  return { sticker: data as UserSticker, error: null };
};

export const removeSticker = async (id: string): Promise<boolean> => {
  if (!supabase || isMockBackend) {
    demo = demo.filter((s) => s.id !== id);
    return true;
  }
  const { error } = await supabase.from('user_stickers').delete().eq('id', id);
  return !error;
};
