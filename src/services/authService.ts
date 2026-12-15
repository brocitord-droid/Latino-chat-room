import { appStore, setUser } from '@/store/appStore';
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
});

export const toPublicUser = (p: UserProfile): PublicUser => ({
  id: p.id,
  displayName: p.displayName,
  avatarUrl: p.avatarUrl,
  level: p.level,
  vipTier: p.vipTier,
  frameId: p.frameId,
  country: p.country,
});

/**
 * Garantiza que existe una sesión y un perfil.
 * - Supabase: inicio de sesión anónimo (actívalo en Auth > Providers) + fila en `profiles`.
 * - Mock: perfil invitado persistido en AsyncStorage.
 */
export const ensureSession = async (): Promise<UserProfile> => {
  const existing = appStore.getState().user;

  if (!supabase) {
    const profile = existing ?? createGuestProfile(uid('me'));
    setUser(profile);
    return profile;
  }

  let { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    sessionData = (await supabase.auth.getSession()).data;
  }
  const authId = sessionData.session?.user.id;
  if (!authId) throw new Error('No se pudo iniciar sesión');

  const { data: row, error } = await supabase.from('profiles').select('*').eq('id', authId).maybeSingle<ProfileRow>();
  if (error) throw error;

  if (row) {
    const profile = profileFromRow(row);
    setUser(profile);
    return profile;
  }

  const fresh = createGuestProfile(authId);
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
