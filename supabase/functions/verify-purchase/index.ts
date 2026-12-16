// Supabase Edge Function (Deno): verifica una compra de monedas con Google Play y la acredita UNA sola vez.
// Secretos necesarios (Supabase → Edge Functions → Secrets):
//   GOOGLE_SERVICE_ACCOUNT_JSON  → JSON completo de una cuenta de servicio con acceso a la API de Google Play Developer
//   ANDROID_PACKAGE_NAME         → opcional, por defecto com.latinolivechatroom.app
// La app envía: { platform: 'android', productId, purchaseToken }
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Token de acceso OAuth de Google a partir de la cuenta de servicio (JWT RS256). */
const googleAccessToken = async (sa: { client_email: string; private_key: string }): Promise<string> => {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claim}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${b64url(sig)}` }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error('google_auth_failed');
  return data.access_token as string;
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: auth } = await userClient.auth.getUser();
    if (!auth.user) return json({ error: 'not_authenticated' }, 401);

    const body = (await req.json().catch(() => ({}))) as { platform?: string; productId?: string; purchaseToken?: string };
    const productId = String(body.productId ?? '');
    const token = String(body.purchaseToken ?? '');
    if (!productId || !token) return json({ error: 'missing_fields' }, 400);

    if (body.platform !== 'android') return json({ error: 'ios_not_configured' }, 400);

    const saRaw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
    if (!saRaw) return json({ error: 'not_configured' }, 503);
    const pkg = Deno.env.get('ANDROID_PACKAGE_NAME') || 'com.latinolivechatroom.app';

    const access = await googleAccessToken(JSON.parse(saRaw));
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
    if (!res.ok) return json({ error: 'invalid_purchase' }, 400);
    const p = (await res.json()) as { purchaseState?: number; orderId?: string; obfuscatedExternalAccountId?: string };
    // 0 = comprada, 1 = cancelada, 2 = pendiente.
    if (p.purchaseState === 2) return json({ error: 'pending' }, 409);
    if (p.purchaseState !== 0) return json({ error: 'not_purchased' }, 400);
    // Si la app indicó la cuenta al comprar, debe coincidir con quien reclama.
    if (p.obfuscatedExternalAccountId && p.obfuscatedExternalAccountId !== auth.user.id) return json({ error: 'wrong_account' }, 403);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await admin.rpc('iap_credit', {
      p_user: auth.user.id,
      p_platform: 'android',
      p_product: productId,
      p_token: token,
      p_order: p.orderId ?? null,
    });
    if (error) return json({ error: error.message.includes('unknown_product') ? 'unknown_product' : 'credit_failed' }, 400);
    return json({ ok: true, ...(data as object) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'error' }, 500);
  }
});
