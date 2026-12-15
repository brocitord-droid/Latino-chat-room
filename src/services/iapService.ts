import { Platform } from 'react-native';

import type { RechargePackage } from '@/types';

import { supabase } from './supabase';

/**
 * Compras reales de monedas con Google Play Billing (y App Store cuando haya cuenta de Apple).
 * Flujo: la tienda cobra → la app manda el token a la Edge Function `verify-purchase` → el servidor
 * lo verifica con Google y acredita las monedas una sola vez → la app "consume" la compra.
 */

type Iap = typeof import('expo-iap');
type Purchase = import('expo-iap').Purchase;

let iapMod: Iap | null = null;
const iap = (): Iap | null => {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  if (!iapMod) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      iapMod = require('expo-iap') as Iap;
    } catch {
      iapMod = null;
    }
  }
  return iapMod;
};

let connected = false;
const prices: Record<string, string> = {};
type Waiter = { resolve: (p: Purchase) => void; reject: (e: Error) => void };
const waiters = new Map<string, Waiter>();
let listenersOn = false;

export type PurchaseOutcome = { ok: true; coins: number; already?: boolean } | { ok: false; error: string; cancelled?: boolean };

const verifyAndFinish = async (purchase: Purchase): Promise<PurchaseOutcome> => {
  const m = iap();
  if (!supabase || !m) return { ok: false, error: 'Compras no disponibles.' };
  const token = (purchase as { purchaseToken?: string | null }).purchaseToken ?? null;
  if (!token) return { ok: false, error: 'La tienda no devolvió el comprobante de la compra.' };
  const { data, error } = await supabase.functions.invoke('verify-purchase', {
    body: { platform: Platform.OS, productId: purchase.productId, purchaseToken: token },
  });
  const body = (data ?? {}) as { ok?: boolean; coins?: number; already?: boolean; error?: string };
  if (error || !body.ok) {
    let code = body.error ?? '';
    if (!code && error && 'context' in error) {
      try {
        code = ((await (error as { context: Response }).context.json()) as { error?: string }).error ?? '';
      } catch {
        code = '';
      }
    }
    if (code === 'pending') return { ok: false, error: 'El pago está pendiente. Las monedas llegan cuando Google lo confirme.' };
    if (code === 'not_configured') return { ok: false, error: 'Los pagos aún no están configurados en el servidor.' };
    return { ok: false, error: 'No se pudo verificar la compra. Si te cobraron, las monedas llegarán al reabrir la app.' };
  }
  // Solo después de acreditar se consume la compra (si no, Google la devuelve sola a los 3 días).
  try {
    await m.finishTransaction({ purchase, isConsumable: true });
  } catch {
    // se volverá a intentar en restorePending()
  }
  return { ok: true, coins: body.coins ?? 0, already: body.already };
};

const ensureListeners = (m: Iap) => {
  if (listenersOn) return;
  listenersOn = true;
  m.purchaseUpdatedListener((p) => {
    const w = waiters.get(p.productId);
    if (w) {
      waiters.delete(p.productId);
      w.resolve(p);
    } else {
      // Compra que terminó fuera de la pantalla (p. ej. pago pendiente aprobado después).
      void verifyAndFinish(p);
    }
  });
  m.purchaseErrorListener((e) => {
    const err = e as { code?: string; message?: string; productId?: string | null };
    const cancelled = String(err.code ?? '').toLowerCase().includes('cancel');
    const keys = err.productId ? [err.productId] : [...waiters.keys()];
    keys.forEach((k) => {
      const w = waiters.get(k);
      if (!w) return;
      waiters.delete(k);
      const error = new Error(cancelled ? 'cancelled' : err.message ?? 'purchase_error');
      w.reject(error);
    });
  });
};

/** Conecta con la tienda, carga los precios locales y recupera compras pagadas sin acreditar. */
export const initStore = async (packages: RechargePackage[]): Promise<boolean> => {
  const m = iap();
  if (!m) return false;
  try {
    if (!connected) {
      connected = await m.initConnection();
      ensureListeners(m);
    }
    const products = await m.fetchProducts({ skus: packages.map((p) => p.productId), type: 'in-app' });
    (products ?? []).forEach((p) => {
      const item = p as { id: string; displayPrice: string };
      prices[item.id] = item.displayPrice;
    });
    void restorePending();
    return connected;
  } catch {
    return false;
  }
};

/** Precio en la moneda del usuario según la tienda (o null si aún no cargó). */
export const storePrice = (productId: string): string | null => prices[productId] ?? null;

export const storeAvailable = () => iap() !== null && connected;

/** Reintenta acreditar compras que quedaron pagadas pero sin consumir (app cerrada, sin internet…). */
export const restorePending = async (): Promise<number> => {
  const m = iap();
  if (!m || !connected) return 0;
  let credited = 0;
  try {
    const list = await m.getAvailablePurchases();
    for (const p of list ?? []) {
      if ((p as { purchaseState?: string }).purchaseState !== 'purchased') continue;
      const r = await verifyAndFinish(p);
      if (r.ok && !r.already) credited += r.coins;
    }
  } catch {
    // sin conexión con la tienda
  }
  return credited;
};

/** Abre el pago de Google Play / App Store y espera a que el servidor acredite las monedas. */
export const buyWithStore = async (pkg: RechargePackage, userId: string): Promise<PurchaseOutcome> => {
  const m = iap();
  if (!m) return { ok: false, error: 'Las compras solo están disponibles en la app de Android o iPhone.' };
  if (!connected) {
    const ok = await initStore([pkg]);
    if (!ok) return { ok: false, error: 'No se pudo conectar con la tienda. Revisa tu conexión.' };
  }
  const purchase = new Promise<Purchase>((resolve, reject) => {
    waiters.set(pkg.productId, { resolve, reject });
    setTimeout(() => {
      if (waiters.get(pkg.productId)?.resolve === resolve) {
        waiters.delete(pkg.productId);
        reject(new Error('timeout'));
      }
    }, 10 * 60 * 1000);
  });
  try {
    await m.requestPurchase({
      type: 'in-app',
      request: {
        google: { skus: [pkg.productId], obfuscatedAccountId: userId },
        apple: { sku: pkg.productId, appAccountToken: userId },
      },
    });
    const p = await purchase;
    if ((p as { purchaseState?: string }).purchaseState === 'pending') {
      return { ok: false, error: 'El pago está pendiente. Las monedas llegan cuando Google lo confirme.' };
    }
    return await verifyAndFinish(p);
  } catch (e) {
    waiters.delete(pkg.productId);
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'cancelled') return { ok: false, error: 'Compra cancelada.', cancelled: true };
    return { ok: false, error: 'No se pudo completar la compra.' };
  }
};
