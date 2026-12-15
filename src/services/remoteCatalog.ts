import { ENTRANCES, FRAMES, GIFTS, STORE_ITEMS } from '@/constants/catalog';
import { GIFT_IMAGES } from '@/constants/giftImages';
import { SEAT_THEMES } from '@/constants/seatImages';
import type { EntranceEffectId, FrameId, Gift, SeatThemeId, StoreItem } from '@/types';

import { supabase } from './supabase';

/**
 * Catálogo que el equipo agrega desde el panel web (regalos, marcos, entradas, burbujas,
 * temas de asiento e insignias). Se descarga al entrar y se suma al catálogo de la app.
 */
export const BUBBLE_COLORS: Record<string, string> = {};
export const BADGES: Record<string, { name: string; imageUrl: string }> = {};
let loaded = false;

type GiftRow = { id: string; name: string; emoji: string; price: number; category: Gift['category']; animation: Gift['animation']; image_url: string | null; is_active: boolean };
type ItemRow = { id: string; name: string; kind: StoreItem['kind']; ref_id: string; price_coins: number; duration_days: number; emoji: string; image_url: string | null; image2_url: string | null; color: string | null };

export const loadRemoteCatalog = async (): Promise<void> => {
  if (!supabase || loaded) return;
  const [gifts, items, badges] = await Promise.all([
    supabase.from('gifts').select('id,name,emoji,price,category,animation,image_url,is_active').eq('is_active', true),
    supabase.from('store_items').select('id,name,kind,ref_id,price_coins,duration_days,emoji,image_url,image2_url,color'),
    supabase.from('badges').select('id,name,image_url'),
  ]);
  loaded = true;

  for (const g of (gifts.data ?? []) as GiftRow[]) {
    if (GIFTS.some((x) => x.id === g.id)) continue;
    if (g.image_url) GIFT_IMAGES[g.id] = { uri: g.image_url };
    GIFTS.push({ id: g.id, name: g.name, emoji: g.emoji || '🎁', price: g.price, category: g.category, animation: g.animation, hasImage: !!g.image_url });
  }

  for (const it of (items.data ?? []) as ItemRow[]) {
    if (!STORE_ITEMS.some((x) => x.id === it.id)) {
      STORE_ITEMS.push({
        id: it.id,
        name: it.name,
        kind: it.kind,
        refId: it.ref_id,
        priceCoins: it.price_coins,
        durationDays: it.duration_days,
        emoji: it.emoji || (it.kind === 'bubble' ? '💬' : it.kind === 'entrance' ? '✨' : '🖼️'),
        imageUrl: it.image_url ?? undefined,
        color: it.color ?? undefined,
      });
    }
    if (it.kind === 'frame' && it.image_url && !FRAMES.some((f) => f.id === it.ref_id)) {
      FRAMES.push({ id: it.ref_id as FrameId, name: it.name, colors: ['transparent', 'transparent'], crown: false, imageUrl: it.image_url });
    }
    if (it.kind === 'entrance' && !ENTRANCES.some((e) => e.id === it.ref_id)) {
      ENTRANCES.push({ id: it.ref_id as EntranceEffectId, name: it.name, emoji: '✨', text: `llegó con ${it.name}`, imageUrl: it.image_url ?? undefined });
    }
    if (it.kind === 'bubble' && it.color) BUBBLE_COLORS[it.ref_id] = it.color;
    if (it.kind === 'seat_theme' && it.image_url && !SEAT_THEMES.some((t) => t.id === it.ref_id)) {
      SEAT_THEMES.push({
        id: it.ref_id as SeatThemeId,
        name: it.name,
        description: 'Tema nuevo de la tienda.',
        open: { uri: it.image_url },
        locked: { uri: it.image2_url ?? it.image_url },
        priceCoins: it.price_coins,
        durationDays: it.duration_days,
        storeItemId: it.id,
      });
    }
  }

  for (const b of (badges.data ?? []) as { id: string; name: string; image_url: string }[]) BADGES[b.id] = { name: b.name, imageUrl: b.image_url };
};

/** Insignias especiales de una persona (las da el equipo desde el panel). */
export const fetchUserBadges = async (userId: string): Promise<{ id: string; name: string; imageUrl: string }[]> => {
  if (!supabase) return [];
  const { data } = await supabase.from('user_badges').select('badge_id').eq('user_id', userId);
  return (data ?? []).map((r: { badge_id: string }) => ({ id: r.badge_id, ...(BADGES[r.badge_id] ?? { name: r.badge_id, imageUrl: '' }) }));
};
