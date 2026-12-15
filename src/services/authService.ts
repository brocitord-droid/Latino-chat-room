import * as Linking from 'expo-linking';
import { syncWalletFromServer } from './economyService';
import * as WebBrowser from 'expo-web-browser';
import { appStore, setUser, spendCoins } from '@/store/appStore';
import { displayIdPrice, isValidDisplayId } from '@/constants/profileId';
import type { PublicUser, UserProfile } from '@/types';
import { uid } from '@/utils';

import { createGuestProfile } from './mockData';
import { supabase } from './supabase';

interface ProfileRow {
  id: string;
  display_name: string;
  handle: string;
  avatar_url: string;
  bio: string;
  country: string;
  language: string;
  gender: UserProfile['gender'];
  level: number;
  vip_tier: UserProfile['vipTier'];
  frame_id: UserProfile['frameId'];
  entrance_effect_id: UserProfile['entranceEffectId'];
  followers_count: number;
  following_count: number;
  couple_user_id: string | null;
  family_id: string | null;
  agency_id: string | null;
  created_at: string;
  team_role?: UserProfile['teamRole'];
  bubble_id?: string | null;
  badge?: UserProfile['officialBadge'];
  agency_name?: string | null;
  cover_urls?: string[] | null;
  display_id?: string | null;
  camera_frame_id?: string | null;
  support_badge?: boolean;
}

export const profileFromRow = (row: ProfileRow): UserProfile => ({
  id: row.id,
  displayName: row.display_name,
  handle: row.handle,
  avatarUrl: row.avatar_url,
  bio: row.bio,
  country: row.country,
  language: row.language,
  gender: row.gender,
  level: row.level,
  vipTier: row.vip_tier,
  frameId: row.frame_id,
  entranceEffectId: row.entrance_effect_id,
  followers: row.followers_count,
  following: row.following_count,
  coupleUserId: row.couple_user_id,
  familyId: row.family_id,
  agencyId: row.agency_id,
  isOnline: true,
  createdAt: row.created_at,
  teamRole: row.team_role ?? null,
  supportBadge: row.support_badge ?? false,
  bubbleId: row.bubble_id ?? null,
  officialBadge: row.badge ?? null,
  agencyName: row.agency_name ?? null,
  coverUrls: row.cover_urls ?? [],
  displayId: row.display_id ?? null,
  cameraFrameId: row.camera_frame_id ?? null,
});

const profileToRow = (p: UserProfile): Partial<ProfileRow> => ({
  id: p.id,
  display_name: p.displayName,
  handle: p.handle,
  avatar_url: p.avatarUrl,
  bio: p.bio,
  country: p.country,
  language: p.language,
  gender: p.gender,
  frame_id: p.frameId,
  entrance_effect_id: p.entranceEffectId,
  cover_urls: p.coverUrls ?? [],
});

export const toPublicUser = (p: UserProfile): PublicUser => ({
  id: p.id,
  displayName: p.displayName,
  avatarUrl: p.avatarUrl,
  level: p.level,
  vipTier: p.vipTier,
  frameId: p.frameId,
  country: p.country,
  cameraFrameId: p.cameraFrameId ?? null,
});

/**
 * Recupera la sesión guardada (si la hay) y carga el perfil.
 * Devuelve null si hay que mostrar la pantalla de registro / inicio de sesión.
 * - Supabase: correo y contraseña, Google o teléfono (sin cuentas anónimas).
 * - Mock: el perfil queda guardado en el dispositivo tras "entrar".
 */
export const ensureSession = async (): Promise<UserProfile | null> => {
  const existing = appStore.getState().user;
  if (!supabase) return existing ?? null;

  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return null;
  // Las cuentas anónimas antiguas ya no valen: hay que registrarse.
  if (session.user.is_anonymous) {
    await supabase.auth.signOut();
    return null;
  }
  return loadOrCreateProfile(session.user.id, session.user.user_metadata?.display_name ?? session.user.user_metadata?.full_name);
};

const cleanName = (name?: string | null): string | null => {
  const n = (name ?? '').trim().slice(0, 24);
  return n.length >= 2 ? n : null;
};

const loadOrCreateProfile = async (authId: string, displayName?: string | null): Promise<UserProfile> => {
  if (!supabase) throw new Error('Sin backend');
  const { data: row, error } = await supabase.from('profiles').select('*').eq('id', authId).maybeSingle<ProfileRow>();
  if (error) throw error;
  void syncWalletFromServer();
  if (row) {
    const profile = profileFromRow(row);
    setUser(profile);
    return profile;
  }
  const fresh = createGuestProfile(authId);
  const name = cleanName(displayName);
  if (name) fresh.displayName = name;
  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert(profileToRow(fresh))
    .select('*')
    .single<ProfileRow>();
  if (insertError) throw insertError;
  const profile = profileFromRow(inserted);
  setUser(profile);
  return profile;
};

export type AuthResult = { ok: true; profile: UserProfile } | { ok: false; error: string; info?: boolean };

const authError = (message: string): string => {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Ese correo ya tiene cuenta: inicia sesión.';
  if (m.includes('email not confirmed')) return 'Confirma tu correo: te enviamos un enlace.';
  if (m.includes('password')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (m.includes('provider is not enabled') || m.includes('unsupported provider')) return 'Este método aún no está activado en el servidor.';
  if (m.includes('phone') && m.includes('provider')) return 'El envío de SMS aún no está activado en el servidor.';
  if (m.includes('token has expired') || m.includes('invalid otp') || m.includes('otp')) return 'El código no es válido o ya caducó.';
  if (m.includes('rate limit')) return 'Demasiados intentos. Espera un momento.';
  return 'No se pudo completar. Revisa tu conexión e inténtalo otra vez.';
};

/** Modo demo: cualquier dato entra y crea un perfil local. */
const mockLogin = (name?: string | null): AuthResult => {
  const profile = createGuestProfile(uid('me'));
  const n = cleanName(name);
  if (n) profile.displayName = n;
  setUser(profile);
  return { ok: true, profile };
};

const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export const signUpWithEmail = async (name: string, email: string, password: string): Promise<AuthResult> => {
  if (!cleanName(name)) return { ok: false, error: 'Escribe tu nombre (2 a 24 letras).' };
  if (!isEmail(email)) return { ok: false, error: 'Escribe un correo válido.' };
  if (password.length < 6) return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
  if (!supabase) return mockLogin(name);
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { display_name: cleanName(name) } },
  });
  if (error) return { ok: false, error: authError(error.message) };
  if (!data.session) return { ok: false, info: true, error: 'Te enviamos un correo: confirma tu cuenta y luego inicia sesión.' };
  return { ok: true, profile: await loadOrCreateProfile(data.session.user.id, name) };
};

export const signInWithEmail = async (email: string, password: string): Promise<AuthResult> => {
  if (!isEmail(email)) return { ok: false, error: 'Escribe un correo válido.' };
  if (!password) return { ok: false, error: 'Escribe tu contraseña.' };
  if (!supabase) return mockLogin(email.split('@')[0]);
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.session) return { ok: false, error: authError(error?.message ?? '') };
  return { ok: true, profile: await loadOrCreateProfile(data.session.user.id, data.session.user.user_metadata?.display_name) };
};

export const resetPassword = async (email: string): Promise<AuthResult> => {
  if (!isEmail(email)) return { ok: false, error: 'Escribe tu correo para recuperar la contraseña.' };
  if (!supabase) return { ok: false, info: true, error: 'En la demo no se envían correos.' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) return { ok: false, error: authError(error.message) };
  return { ok: false, info: true, error: 'Te enviamos un correo para cambiar la contraseña.' };
};

/** Teléfono en formato internacional: +52 55 1234 5678 → +525512345678. */
export const normalizePhone = (raw: string): string | null => {
  const digits = raw.replace(/[^\d+]/g, '');
  const p = digits.startsWith('+') ? digits : `+${digits}`;
  return /^\+\d{8,15}$/.test(p) ? p : null;
};

export const sendPhoneCode = async (rawPhone: string): Promise<AuthResult | { ok: true; sent: true }> => {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, error: 'Escribe tu número con el código de país, por ejemplo +52 55 1234 5678.' };
  if (!supabase) return { ok: true, sent: true };
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) return { ok: false, error: authError(error.message) };
  return { ok: true, sent: true };
};

export const verifyPhoneCode = async (rawPhone: string, code: string): Promise<AuthResult> => {
  const phone = normalizePhone(rawPhone);
  if (!phone || !/^\d{6}$/.test(code.trim())) return { ok: false, error: 'Escribe el código de 6 dígitos.' };
  if (!supabase) return mockLogin(null);
  const { data, error } = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: 'sms' });
  if (error || !data.session) return { ok: false, error: authError(error?.message ?? 'otp') };
  return { ok: true, profile: await loadOrCreateProfile(data.session.user.id) };
};

const handledOAuth = new Set<string>();
let oauthInFlight: Promise<AuthResult> | null = null;

/** ¿Es el enlace de vuelta del inicio con Google? */
export const isOAuthCallbackUrl = (url: string | null | undefined): url is string =>
  !!url && url.includes('auth-callback') && /[?#&](code|access_token)=/.test(url);

/**
 * Termina el inicio con Google a partir del enlace latinochatroom://auth-callback?code=…
 * Sirve tanto si vuelve por openAuthSessionAsync como si Android abre la app con el enlace.
 */
export const completeOAuthFromUrl = async (rawUrl: string): Promise<AuthResult> => {
  if (!supabase) return { ok: false, error: 'Sin conexión con el servidor.' };
  const q = rawUrl.slice(rawUrl.search(/[?#]/) + 1).replace('#', '&');
  const params = new URLSearchParams(q);
  const code = params.get('code');
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const key = code ?? accessToken ?? '';
  if (!key) return { ok: false, error: 'No se pudo iniciar sesión con Google.' };
  if (handledOAuth.has(key)) {
    if (oauthInFlight) return oauthInFlight;
    const { data } = await supabase.auth.getSession();
    if (data.session) return { ok: true, profile: await loadOrCreateProfile(data.session.user.id) };
    return { ok: false, info: true, error: 'Inicio con Google en curso…' };
  }
  handledOAuth.add(key);
  oauthInFlight = (async (): Promise<AuthResult> => {
    let sessionUserId: string | undefined;
    let fullName: string | undefined;
    if (code) {
      const ex = await supabase!.auth.exchangeCodeForSession(code);
      if (ex.error) return { ok: false, error: authError(ex.error.message) };
      sessionUserId = ex.data.session?.user.id;
      fullName = ex.data.session?.user.user_metadata?.full_name;
    } else if (accessToken && refreshToken) {
      const st = await supabase!.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (st.error) return { ok: false, error: authError(st.error.message) };
      sessionUserId = st.data.session?.user.id;
      fullName = st.data.session?.user.user_metadata?.full_name;
    }
    if (!sessionUserId) return { ok: false, error: 'No se pudo iniciar sesión con Google.' };
    return { ok: true, profile: await loadOrCreateProfile(sessionUserId, fullName) };
  })();
  try {
    return await oauthInFlight;
  } finally {
    oauthInFlight = null;
  }
};

/** Google: abre el navegador del sistema y vuelve a la app con latinochatroom://auth-callback. */
export const signInWithGoogle = async (): Promise<AuthResult> => {
  if (!supabase) return mockLogin(null);
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) return { ok: false, error: authError(error?.message ?? '') };
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') {
    // En Android el enlace de vuelta puede llegar por fuera (lo atiende el layout raíz): esperamos un momento.
    await new Promise((r) => setTimeout(r, 1500));
    if (oauthInFlight) return oauthInFlight;
    const { data: s } = await supabase.auth.getSession();
    if (s.session) return { ok: true, profile: await loadOrCreateProfile(s.session.user.id) };
    return { ok: false, info: true, error: 'Inicio con Google cancelado.' };
  }
  return completeOAuthFromUrl(result.url);
};


export const saveProfile = async (patch: Partial<UserProfile>): Promise<void> => {
  const current = appStore.getState().user;
  if (!current) return;
  const next = { ...current, ...patch };
  setUser(next);
  if (supabase) {
    const row = profileToRow(next);
    delete row.id; // la columna id no es actualizable (ver grants en schema.sql)
    const { error } = await supabase.from('profiles').update(row).eq('id', next.id);
    if (error) throw error;
  }
};

export const fetchProfile = async (userId: string): Promise<UserProfile | null> => {
  if (!supabase) return null;
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle<ProfileRow>();
  return data ? profileFromRow(data) : null;
};

export const signOut = async (): Promise<void> => {
  await supabase?.auth.signOut();
};

/** Portadas e ID visible de otra persona (con Supabase). */
export const fetchProfileExtras = async (userId: string): Promise<{ coverUrls: string[]; displayId: string | null }> => {
  if (!supabase) return { coverUrls: [], displayId: null };
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle<ProfileRow>();
  return { coverUrls: data?.cover_urls ?? [], displayId: data?.display_id ?? null };
};

/** Cambia el ID visible de la cuenta pagando con monedas. Devuelve lo cobrado. */
export const changeDisplayId = async (raw: string): Promise<{ ok: true; cost: number } | { ok: false; error: string }> => {
  const next = raw.trim().toUpperCase();
  if (!isValidDisplayId(next)) return { ok: false, error: 'El ID debe tener de 4 a 10 letras o números, sin espacios.' };
  const current = appStore.getState().user;
  if (!current) return { ok: false, error: 'Inicia sesión.' };
  if (current.displayId?.toUpperCase() === next) return { ok: false, error: 'Ese ya es tu ID.' };
  if (!supabase) {
    const cost = current.teamRole === 'owner' || current.teamRole === 'admin' ? 0 : displayIdPrice(next.length);
    if (cost > 0 && !spendCoins(cost, 'store', `Cambio de ID a ${next}`)) return { ok: false, error: 'No tienes monedas suficientes.' };
    setUser({ ...current, displayId: next });
    return { ok: true, cost };
  }
  const { data, error } = await supabase.rpc('change_display_id', { p_new: next });
  if (error) {
    const m = error.message;
    if (m.includes('id_taken')) return { ok: false, error: 'Ese ID ya lo tiene otra persona.' };
    if (m.includes('reserved_id')) return { ok: false, error: 'Ese ID está reservado. Elige otro.' };
    if (m.includes('insufficient_coins')) return { ok: false, error: 'No tienes monedas suficientes.' };
    if (m.includes('invalid_id')) return { ok: false, error: 'El ID debe tener de 4 a 10 letras o números, sin espacios.' };
    return { ok: false, error: 'No se pudo cambiar el ID. Inténtalo más tarde.' };
  }
  setUser({ ...current, displayId: next });
  void syncWalletFromServer();
  return { ok: true, cost: Number(data ?? 0) };
};

/** Elimina la cuenta del usuario actual (el servidor borra perfil y datos en cascada). */
export const deleteMyAccount = async (confirm: string): Promise<{ ok: true } | { ok: false; error: string }> => {
  if (!supabase) return { ok: true };
  const { error } = await supabase.rpc('delete_my_account', { p_confirm: confirm });
  if (error) {
    const m = error.message;
    if (m.includes('owner_cannot_delete')) return { ok: false, error: 'La cuenta del dueño no se puede eliminar desde la app.' };
    if (m.includes('not_authenticated')) return { ok: false, error: 'Vuelve a iniciar sesión e inténtalo otra vez.' };
    return { ok: false, error: 'No se pudo eliminar la cuenta. Inténtalo más tarde.' };
  }
  await supabase.auth.signOut().catch(() => undefined);
  return { ok: true };
};
