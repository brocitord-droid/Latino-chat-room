import { exchangeDiamonds as exchangeDiamondsLocal } from '@/store/appStore';
import { meetsVip, RECHARGE_PACKAGES, STORE_ITEMS, VIP_PLANS } from '@/constants/catalog';
import { seatThemeInfo } from '@/constants/seatImages';
import {
  appStore,
  creditCoins,
  setVip,
  spendCoins,
  trackMission,
  updateUser,
} from '@/store/appStore';
import type { Gift, GiftEvent, PublicUser, RechargePackage, SeatThemeId, StoreItem, VipTier } from '@/types';
import { todayKey, daysBetween, uid } from '@/utils';

import { buyWithStore } from './iapService';
import { supabase } from './supabase';

export type EconomyResult = { ok: true } | { ok: false; error: string };

/**
 * Envía un regalo: valida VIP y saldo, descuenta monedas y registra la transacción.
 * En producción usa la RPC atómica `send_gift` (ver supabase/schema.sql), que descuenta
 * monedas del emisor, acredita diamantes al receptor y guarda el historial en una transacción SQL.
 */
export const sendGift = async (params: {
  roomId: string;
  gift: Gift;
  count: number;
  sender: PublicUser;
  receiver: PublicUser;
}): Promise<{ ok: true; event: GiftEvent } | { ok: false; error: string }> => {
  const { gift, count, sender, receiver, roomId } = params;
  const user = appStore.getState().user;
  if (!meetsVip(user?.vipTier ?? 'none', gift.vipOnly)) {
    return { ok: false, error: 'Este regalo es exclusivo para miembros VIP/SVIP.' };
  }
  const total = gift.price * count;
  if (receiver.id === sender.id) return { ok: false, error: 'No puedes enviarte regalos a ti mismo.' };

  if (supabase) {
    const { error } = await supabase.rpc('send_gift', {
      p_room_id: roomId,
      p_receiver_id: receiver.id,
      p_gift_id: gift.id,
      p_count: count,
    });
    if (error) {
      const m = error.message;
      if (m.includes('insufficient')) return { ok: false, error: 'Saldo insuficiente. Recarga monedas en tu billetera.' };
      if (m.includes('cannot_gift_self')) return { ok: false, error: 'No puedes enviarte regalos a ti mismo.' };
      if (m.includes('vip_required')) return { ok: false, error: 'Este regalo es exclusivo para miembros VIP/SVIP.' };
      if (m.includes('gift_not_found')) return { ok: false, error: 'Este regalo ya no está disponible.' };
      return { ok: false, error: 'No se pudo enviar el regalo. Inténtalo otra vez.' };
    }
    spendCoins(total, 'gift_sent', `${gift.emoji} ${gift.name} x${count} para ${receiver.displayName}`);
  } else if (!spendCoins(total, 'gift_sent', `${gift.emoji} ${gift.name} x${count} para ${receiver.displayName}`)) {
    return { ok: false, error: 'Saldo insuficiente. Recarga monedas en tu billetera.' };
  }

  trackMission('m-gift');
  return {
    ok: true,
    event: {
      id: uid('gift'),
      roomId,
      gift,
      count,
      sender,
      receiverId: receiver.id,
      receiverName: receiver.displayName,
      createdAt: Date.now(),
    },
  };
};

/**
 * Recarga de monedas.
 * Con servidor: pago real con Google Play / App Store; la Edge Function `verify-purchase` verifica
 * la compra con la tienda y es la única que acredita las monedas. Sin servidor (modo demo) se acredita local.
 */
export const purchaseCoins = async (pkg: RechargePackage): Promise<EconomyResult> => {
  if (supabase) {
    const me = appStore.getState().user;
    if (!me) return { ok: false, error: 'Inicia sesión para recargar.' };
    const r = await buyWithStore(pkg, me.id);
    if (!r.ok) return { ok: false, error: r.error };
    await syncWalletFromServer();
    return { ok: true };
  }
  creditCoins(pkg.coins + pkg.bonus, 'recharge', `Recarga ${pkg.coins} + ${pkg.bonus} bonus`);
  return { ok: true };
};

export const rechargePackages = (): RechargePackage[] => RECHARGE_PACKAGES;

/** ¿El usuario ya hizo su primera recarga? (la primera da monedas x2). */
export const hasRecharged = async (): Promise<boolean> => {
  if (!supabase) return appStore.getState().wallet.totalRecharged > 0;
  const { data, error } = await supabase.rpc('has_recharged');
  return error ? true : !!data;
};

/** Cambia diamantes por monedas (90%) en el servidor. */
export const exchangeDiamondsServer = async (amount: number): Promise<{ ok: true; got: number } | { ok: false; error: string }> => {
  if (!supabase) {
    const before = appStore.getState().wallet.coins;
    if (!exchangeDiamondsLocal(amount)) return { ok: false, error: 'Cantidad inválida o diamantes insuficientes' };
    return { ok: true, got: appStore.getState().wallet.coins - before };
  }
  const { data, error } = await supabase.rpc('exchange_diamonds', { p_amount: amount });
  if (error) {
    const m = error.message;
    return { ok: false, error: m.includes('insufficient') ? 'No tienes suficientes diamantes' : m.includes('invalid_amount') ? 'Mínimo 10 diamantes' : 'No se pudo hacer el cambio' };
  }
  await syncWalletFromServer();
  return { ok: true, got: Number((data as { got?: number } | null)?.got ?? 0) };
};

export const purchaseVip = async (tier: VipTier): Promise<EconomyResult> => {
  const plan = VIP_PLANS.find((p) => p.tier === tier);
  if (!plan) return { ok: false, error: 'Plan no encontrado' };
  if (supabase) {
    const { error } = await supabase.rpc('purchase_vip', { p_tier: tier });
    if (error) return { ok: false, error: error.message };
  }
  if (!spendCoins(plan.priceCoins, 'vip', `${plan.name} (${plan.durationDays} días)`)) {
    return { ok: false, error: 'Saldo insuficiente.' };
  }
  setVip(tier, plan.durationDays);
  return { ok: true };
};

export const purchaseStoreItem = async (item: StoreItem): Promise<EconomyResult> => {
  const state = appStore.getState();
  const owned =
    item.kind === 'frame' && item.refId.startsWith('cam-')
      ? state.user?.cameraFrameId === item.refId
      : item.kind === 'frame'
      ? state.ownedFrames.includes(item.refId as never)
      : item.kind === 'bubble'
        ? state.user?.bubbleId === item.refId
        : state.ownedEntrances.includes(item.refId as never);
  if (owned) return { ok: false, error: 'Ya tienes este artículo.' };
  if (supabase) {
    const { error } = await supabase.rpc('purchase_store_item', { p_item_id: item.id });
    if (error) return { ok: false, error: error.message };
  }
  if (!spendCoins(item.priceCoins, 'store', `Tienda: ${item.name}`)) return { ok: false, error: 'Saldo insuficiente.' };
  if (item.kind === 'frame' && item.refId.startsWith('cam-')) {
    updateUser({ cameraFrameId: item.refId });
  } else if (item.kind === 'frame') {
    appStore.setState((s) => ({ ownedFrames: [...s.ownedFrames, item.refId as (typeof s.ownedFrames)[number]] }));
    updateUser({ frameId: item.refId as never });
  } else if (item.kind === 'bubble') {
    updateUser({ bubbleId: item.refId });
  } else {
    appStore.setState((s) => ({ ownedEntrances: [...s.ownedEntrances, item.refId as (typeof s.ownedEntrances)[number]] }));
    updateUser({ entranceEffectId: item.refId as never });
  }
  return { ok: true };
};

export const storeItems = (): StoreItem[] => STORE_ITEMS;

/** Arcón diario: 7 días de racha; si se salta un día, la racha vuelve a 1. */
export const canClaimDailyChest = (): boolean => appStore.getState().dailyChest.lastClaimDate !== todayKey();

export const claimDailyChest = (): number => {
  const { dailyChest } = appStore.getState();
  const today = todayKey();
  if (dailyChest.lastClaimDate === today) return 0;
  const consecutive = dailyChest.lastClaimDate !== null && daysBetween(dailyChest.lastClaimDate, today) === 1;
  const streak = consecutive ? (dailyChest.streak % 7) + 1 : 1;
  const reward = dailyChest.rewards[streak - 1] ?? dailyChest.rewards[0];
  appStore.setState({ dailyChest: { ...dailyChest, streak, lastClaimDate: today } });
  creditCoins(reward, 'mission', `Arcón diario (día ${streak})`);
  if (supabase) {
    void supabase.rpc('claim_daily_chest').then(({ error }) => {
      if (error) console.warn('[economy] claim_daily_chest', error.message);
    });
  }
  return reward;
};

// ======================== Temas de asiento (anfitrión, 15 días) ========================

/** Fecha de caducidad (ms) del tema si el usuario lo tiene vigente; null si no. */
export const seatThemeExpiry = (themeId: SeatThemeId): number | null => {
  if (seatThemeInfo(themeId).priceCoins === 0) return null;
  const iso = appStore.getState().ownedSeatThemes[themeId];
  const ts = iso ? new Date(iso).getTime() : 0;
  return ts > Date.now() ? ts : null;
};

/**
 * Compra (o renueva) un tema de asientos por 15 días.
 * Si ya lo tenías vigente, los 15 días se suman a la fecha de caducidad actual.
 */
export const purchaseSeatTheme = async (themeId: SeatThemeId): Promise<{ ok: true; expiresAt: number } | { ok: false; error: string }> => {
  const theme = seatThemeInfo(themeId);
  if (theme.priceCoins <= 0 || !theme.storeItemId) return { ok: false, error: 'Este tema es gratuito.' };
  if (supabase) {
    const { error } = await supabase.rpc('purchase_store_item', { p_item_id: theme.storeItemId });
    if (error) return { ok: false, error: error.message.includes('insufficient') ? 'Saldo insuficiente.' : error.message };
  }
  if (!spendCoins(theme.priceCoins, 'store', `Tema de asientos ${theme.name} (${theme.durationDays} días)`)) {
    return { ok: false, error: `Necesitas ${theme.priceCoins.toLocaleString()} monedas.` };
  }
  const base = Math.max(Date.now(), seatThemeExpiry(themeId) ?? 0);
  const expiresAt = base + theme.durationDays * 86_400_000;
  appStore.setState((s) => ({ ownedSeatThemes: { ...s.ownedSeatThemes, [themeId]: new Date(expiresAt).toISOString() } }));
  return { ok: true, expiresAt };
};

/** Con Supabase, el saldo real está en el servidor: lo copia al dispositivo. */
export const syncWalletFromServer = async (): Promise<void> => {
  if (!supabase) return;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const { data } = await supabase.from('wallets').select('coins, diamonds, total_recharged').eq('user_id', auth.user.id).maybeSingle();
  if (!data) return;
  appStore.setState({
    wallet: { coins: Number(data.coins), diamonds: Number(data.diamonds), totalRecharged: Number(data.total_recharged) },
  });
};
