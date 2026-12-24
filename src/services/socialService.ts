import { FAMILY_CREATE_COST, FAMILY_FREE_RENAMES, FAMILY_RENAME_COST } from '@/constants/catalog';
import { appStore, spendCoins, trackMission } from '@/store/appStore';
import type {
  Agency,
  Conversation,
  DirectMessage,
  Family,
  Moment,
  MomentComment,
  PublicUser,
  RoomSummary,
} from '@/types';
import { uid } from '@/utils';

import {
  MOCK_AGENCIES,
  MOCK_CONVERSATIONS,
  MOCK_FAMILIES,
  MOCK_MOMENTS,
  MOCK_USERS,
  mockMessagesFor,
} from './mockData';
import { listRooms } from './roomService';
import { supabase } from './supabase';

type ProfileLite = { id: string; display_name: string; avatar_url: string; level: number; vip_tier: PublicUser['vipTier']; frame_id: PublicUser['frameId']; country: string };
const PROFILE_FIELDS = 'id, display_name, avatar_url, level, vip_tier, frame_id, country';

const toPublic = (p: ProfileLite | ProfileLite[] | null): PublicUser => {
  const row = Array.isArray(p) ? p[0] : p;
  return {
    id: row?.id ?? 'unknown',
    displayName: row?.display_name ?? 'Usuario',
    avatarUrl: row?.avatar_url ?? '',
    level: row?.level ?? 1,
    vipTier: row?.vip_tier ?? 'none',
    frameId: row?.frame_id ?? 'none',
    country: row?.country ?? '',
  };
};

// ======================== Momentos ========================

let mockMoments = [...MOCK_MOMENTS];

export const fetchMoments = async (authorId?: string): Promise<Moment[]> => {
  const { hiddenIds, blockedIds } = appStore.getState();
  const visible = (m: Moment) => !hiddenIds.includes(m.author.id) && !blockedIds.includes(m.author.id);
  if (!supabase) return mockMoments.filter((m) => visible(m) && (!authorId || m.author.id === authorId));

  const { data: auth } = await supabase.auth.getUser();
  let query = supabase
    .from('moments')
    .select(`id, text, image_url, likes_count, created_at, author:profiles(${PROFILE_FIELDS}), moment_likes(user_id), moment_comments(id, text, created_at, author:profiles(${PROFILE_FIELDS}))`);
  if (authorId) query = query.eq('author_id', authorId);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  type Row = {
    id: string; text: string; image_url: string | null; likes_count: number; created_at: string;
    author: ProfileLite | ProfileLite[];
    moment_likes: { user_id: string }[];
    moment_comments: { id: string; text: string; created_at: string; author: ProfileLite | ProfileLite[] }[];
  };
  return (data as unknown as Row[])
    .map((r) => ({
      id: r.id,
      author: toPublic(r.author),
      text: r.text,
      imageUrl: r.image_url,
      likes: r.likes_count,
      likedByMe: r.moment_likes.some((l) => l.user_id === auth.user?.id),
      comments: r.moment_comments.map((c) => ({ id: c.id, text: c.text, createdAt: c.created_at, author: toPublic(c.author) })),
      createdAt: r.created_at,
    }))
    .filter(visible);
};

export const publishMoment = async (params: { author: PublicUser; text: string; localImageUri: string | null }): Promise<Moment> => {
  let imageUrl = params.localImageUri;
  if (supabase && params.localImageUri) {
    const path = `${params.author.id}/${Date.now()}.jpg`;
    const file = await fetch(params.localImageUri).then((r) => r.arrayBuffer());
    const { error: uploadError } = await supabase.storage.from('moments').upload(path, file, { contentType: 'image/jpeg' });
    if (uploadError) throw uploadError;
    imageUrl = supabase.storage.from('moments').getPublicUrl(path).data.publicUrl;
  }
  const moment: Moment = {
    id: uid('moment'),
    author: params.author,
    text: params.text,
    imageUrl,
    likes: 0,
    likedByMe: false,
    comments: [],
    createdAt: new Date().toISOString(),
  };
  if (supabase) {
    const { data, error } = await supabase
      .from('moments')
      .insert({ author_id: params.author.id, text: params.text, image_url: imageUrl })
      .select('id')
      .single<{ id: string }>();
    if (error) throw error;
    moment.id = data.id;
  } else {
    mockMoments = [moment, ...mockMoments];
  }
  trackMission('m-moment');
  return moment;
};

export const toggleMomentLike = async (moment: Moment, userId: string): Promise<void> => {
  if (!supabase) {
    mockMoments = mockMoments.map((m) =>
      m.id === moment.id ? { ...m, likedByMe: !m.likedByMe, likes: m.likes + (m.likedByMe ? -1 : 1) } : m,
    );
    return;
  }
  if (moment.likedByMe) {
    await supabase.from('moment_likes').delete().eq('moment_id', moment.id).eq('user_id', userId);
  } else {
    await supabase.from('moment_likes').insert({ moment_id: moment.id, user_id: userId });
  }
};

export const commentMoment = async (momentId: string, author: PublicUser, text: string): Promise<MomentComment> => {
  const comment: MomentComment = { id: uid('cmt'), author, text, createdAt: new Date().toISOString() };
  if (!supabase) {
    mockMoments = mockMoments.map((m) => (m.id === momentId ? { ...m, comments: [...m.comments, comment] } : m));
    return comment;
  }
  const { error } = await supabase.from('moment_comments').insert({ moment_id: momentId, author_id: author.id, text });
  if (error) throw error;
  return comment;
};

// ======================== Mensajes directos ========================

const mockThreads = new Map<string, DirectMessage[]>();

export const fetchConversations = async (): Promise<Conversation[]> => {
  const { hiddenIds, blockedIds } = appStore.getState();
  const visible = (c: Conversation) => !hiddenIds.includes(c.peer.id) && !blockedIds.includes(c.peer.id);
  if (!supabase) return MOCK_CONVERSATIONS.filter(visible);
  const { data, error } = await supabase.rpc('my_conversations');
  if (error) throw error;
  type Row = { id: string; peer: ProfileLite; last_message: string; last_message_at: string; unread: number };
  return (data as Row[])
    .map((r) => ({ id: r.id, peer: toPublic(r.peer), lastMessage: r.last_message, lastMessageAt: r.last_message_at, unread: r.unread }))
    .filter(visible);
};

export const fetchMessages = async (conversationId: string, peerId: string, meId: string): Promise<DirectMessage[]> => {
  if (!supabase) {
    if (!mockThreads.has(conversationId)) mockThreads.set(conversationId, mockMessagesFor(conversationId, peerId, meId));
    return mockThreads.get(conversationId) ?? [];
  }
  const { data, error } = await supabase
    .from('direct_messages')
    .select('id, conversation_id, sender_id, text, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data as { id: string; conversation_id: string; sender_id: string; text: string; created_at: string }[]).map((r) => ({
    id: r.id,
    conversationId: r.conversation_id,
    senderId: r.sender_id,
    text: r.text,
    createdAt: r.created_at,
  }));
};

export const sendDirectMessage = async (conversationId: string, senderId: string, text: string): Promise<DirectMessage> => {
  const message: DirectMessage = { id: uid('dm'), conversationId, senderId, text, createdAt: new Date().toISOString() };
  if (!supabase) {
    mockThreads.set(conversationId, [...(mockThreads.get(conversationId) ?? []), message]);
    return message;
  }
  const { error } = await supabase.from('direct_messages').insert({ conversation_id: conversationId, sender_id: senderId, text });
  if (error) throw error;
  return message;
};

/** Suscripción en tiempo real a nuevos mensajes de una conversación. */
export const subscribeToConversation = (conversationId: string, onMessage: (m: DirectMessage) => void): (() => void) => {
  if (!supabase) return () => undefined;
  const client = supabase;
  const channel = client
    .channel(`dm:${conversationId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => {
      const r = payload.new as { id: string; conversation_id: string; sender_id: string; text: string; created_at: string };
      onMessage({ id: r.id, conversationId: r.conversation_id, senderId: r.sender_id, text: r.text, createdAt: r.created_at });
    })
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
};

export const getOrCreateConversation = async (peer: PublicUser): Promise<string> => {
  if (!supabase) return `conv-${peer.id}`;
  const { data, error } = await supabase.rpc('get_or_create_conversation', { p_peer_id: peer.id });
  if (error) throw error;
  return data as string;
};

// ======================== Familias y agencias ========================

let mockFamilies = [...MOCK_FAMILIES];

export const fetchFamilies = async (): Promise<Family[]> => {
  if (!supabase) return mockFamilies;
  const { data, error } = await supabase
    .from('families')
    .select(`id, name, badge, description, photo_url, name_changes, member_count, max_members, level, weekly_contribution, leader:profiles(${PROFILE_FIELDS})`)
    .order('weekly_contribution', { ascending: false });
  if (error) throw error;
  type Row = {
    id: string; name: string; badge: string; description: string; photo_url: string | null; name_changes: number;
    member_count: number; max_members: number; level: number; weekly_contribution: number; leader: ProfileLite;
  };
  return (data as unknown as Row[]).map((r) => ({
    id: r.id, name: r.name, badge: r.badge, description: r.description, leader: toPublic(r.leader),
    memberCount: r.member_count, maxMembers: r.max_members, level: r.level, weeklyContribution: r.weekly_contribution,
    photoUrl: r.photo_url, nameChanges: r.name_changes,
  }));
};

/** Sube una imagen local a Storage y devuelve su URL pública (en mock devuelve la URI local). */
export const uploadImage = async (bucket: 'avatars' | 'moments' | 'families' | 'rooms' | 'chat', localUri: string, ownerId: string): Promise<string> => {
  if (!supabase) return localUri;
  const path = `${ownerId}/${Date.now()}.jpg`;
  const file = await fetch(localUri).then((r) => r.arrayBuffer());
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
};

export const joinFamily = async (familyId: string, userId: string): Promise<void> => {
  if (supabase) {
    const { error } = await supabase.from('family_members').insert({ family_id: familyId, user_id: userId, role: 'member' });
    if (error) throw error;
  } else {
    mockFamilies = mockFamilies.map((f) => (f.id === familyId ? { ...f, memberCount: f.memberCount + 1 } : f));
  }
  appStore.setState({ familyId });
};

export const leaveFamily = async (familyId: string, userId: string): Promise<void> => {
  if (supabase) {
    await supabase.from('family_members').delete().eq('family_id', familyId).eq('user_id', userId);
  } else {
    mockFamilies = mockFamilies.map((f) => (f.id === familyId ? { ...f, memberCount: Math.max(0, f.memberCount - 1) } : f));
  }
  appStore.setState({ familyId: null });
};

export type FamilyResult = { ok: true; family: Family } | { ok: false; error: string };

const familyError = (message: string): string =>
  message.includes('insufficient') ? 'Saldo insuficiente.' : message.includes('duplicate') || message.includes('unique') ? 'Ya existe una familia con ese nombre.' : message;

/**
 * Crea una familia. El creador PAGA FAMILY_CREATE_COST monedas.
 * Con Supabase, la RPC `create_family` cobra y crea todo en una sola transacción.
 */
export const createFamily = async (params: {
  name: string;
  badge: string;
  description: string;
  leader: PublicUser;
  localPhotoUri: string | null;
}): Promise<FamilyResult> => {
  const name = params.name.trim();
  if (name.length < 3 || name.length > 20) return { ok: false, error: 'El nombre debe tener entre 3 y 20 caracteres.' };
  if (appStore.getState().wallet.coins < FAMILY_CREATE_COST) return { ok: false, error: `Necesitas ${FAMILY_CREATE_COST.toLocaleString()} monedas para crear una familia.` };

  let photoUrl: string | null = null;
  try {
    if (params.localPhotoUri) photoUrl = await uploadImage('families', params.localPhotoUri, params.leader.id);
  } catch {
    return { ok: false, error: 'No se pudo subir la foto. Inténtalo de nuevo.' };
  }

  const family: Family = {
    id: uid('fam'), name, badge: params.badge, description: params.description.trim(), leader: params.leader,
    memberCount: 1, maxMembers: 50, level: 1, weeklyContribution: 0, photoUrl, nameChanges: 0,
  };

  if (supabase) {
    const { data, error } = await supabase.rpc('create_family', {
      p_name: name, p_badge: params.badge, p_description: family.description, p_photo_url: photoUrl,
    });
    if (error) return { ok: false, error: familyError(error.message) };
    family.id = data as string;
  } else if (mockFamilies.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: 'Ya existe una familia con ese nombre.' };
  }

  if (!spendCoins(FAMILY_CREATE_COST, 'store', `Crear familia ${name}`)) return { ok: false, error: 'Saldo insuficiente.' };
  if (!supabase) mockFamilies = [family, ...mockFamilies];
  appStore.setState({ familyId: family.id });
  return { ok: true, family };
};

/** Coste del próximo cambio de nombre (0 si aún le queda el cambio gratis). */
export const renameCost = (family: Family): number => (family.nameChanges < FAMILY_FREE_RENAMES ? 0 : FAMILY_RENAME_COST);

/**
 * Edita la familia (solo el líder). La foto y la descripción se cambian gratis;
 * el nombre: el primer cambio es gratis y los siguientes cuestan FAMILY_RENAME_COST.
 */
export const updateFamily = async (
  family: Family,
  changes: { name?: string; description?: string; badge?: string; localPhotoUri?: string | null },
  leaderId: string,
): Promise<FamilyResult> => {
  if (family.leader.id !== leaderId) return { ok: false, error: 'Solo el líder puede editar la familia.' };
  const newName = changes.name?.trim();
  const renaming = !!newName && newName !== family.name;
  if (renaming && (newName.length < 3 || newName.length > 20)) return { ok: false, error: 'El nombre debe tener entre 3 y 20 caracteres.' };
  const cost = renaming ? renameCost(family) : 0;
  if (cost > 0 && appStore.getState().wallet.coins < cost) return { ok: false, error: `Cambiar el nombre cuesta ${cost.toLocaleString()} monedas.` };

  let photoUrl = family.photoUrl;
  try {
    if (changes.localPhotoUri) photoUrl = await uploadImage('families', changes.localPhotoUri, leaderId);
  } catch {
    return { ok: false, error: 'No se pudo subir la foto. Inténtalo de nuevo.' };
  }
  const updated: Family = {
    ...family,
    name: renaming ? newName : family.name,
    description: changes.description?.trim() ?? family.description,
    badge: changes.badge ?? family.badge,
    photoUrl,
    nameChanges: family.nameChanges + (renaming ? 1 : 0),
  };

  if (supabase) {
    if (renaming) {
      const { error } = await supabase.rpc('rename_family', { p_family_id: family.id, p_name: newName });
      if (error) return { ok: false, error: familyError(error.message) };
    }
    const { error } = await supabase
      .from('families')
      .update({ description: updated.description, badge: updated.badge, photo_url: updated.photoUrl })
      .eq('id', family.id);
    if (error) return { ok: false, error: error.message };
  } else if (renaming && mockFamilies.some((f) => f.id !== family.id && f.name.toLowerCase() === newName.toLowerCase())) {
    return { ok: false, error: 'Ya existe una familia con ese nombre.' };
  }

  if (cost > 0 && !spendCoins(cost, 'store', `Cambio de nombre de familia a ${newName}`)) return { ok: false, error: 'Saldo insuficiente.' };
  if (!supabase) mockFamilies = mockFamilies.map((f) => (f.id === family.id ? updated : f));
  return { ok: true, family: updated };
};

export const fetchAgencies = async (): Promise<Agency[]> => {
  if (!supabase) return MOCK_AGENCIES;
  const { data, error } = await supabase.from('agencies').select('*').order('host_count', { ascending: false });
  if (error) throw error;
  type Row = { id: string; name: string; logo: string; country: string; host_count: number; commission_rate: number; description: string };
  return (data as Row[]).map((r) => ({
    id: r.id, name: r.name, logo: r.logo, country: r.country, hostCount: r.host_count, commissionRate: r.commission_rate, description: r.description,
  }));
};

export const applyToAgency = async (agencyId: string, userId: string, message: string): Promise<void> => {
  if (supabase) {
    const { error } = await supabase.from('agency_applications').insert({ agency_id: agencyId, user_id: userId, message });
    if (error) throw error;
  }
  appStore.setState({ agencyApplication: { agencyId, status: 'pending' } });
};

// ======================== Búsqueda ========================

export const searchAll = async (query: string): Promise<{ users: PublicUser[]; rooms: RoomSummary[] }> => {
  const q = query.trim().toLowerCase();
  if (!q) return { users: [], rooms: [] };
  const { hiddenIds, blockedIds } = appStore.getState();
  const visible = (u: PublicUser) => !hiddenIds.includes(u.id) && !blockedIds.includes(u.id);
  const rooms = await listRooms({ query: q });
  if (!supabase) {
    return { users: MOCK_USERS.filter((u) => u.displayName.toLowerCase().includes(q)).filter(visible), rooms };
  }
  const { data } = await supabase.from('profiles').select(PROFILE_FIELDS).or(`display_name.ilike.%${q}%,handle.ilike.%${q}%`).limit(30);
  // Búsqueda por ID personalizado (exacto).
  if (/^[a-z0-9]{4,10}$/i.test(q)) {
    const byId = await supabase.from('profiles').select(PROFILE_FIELDS).ilike('display_id', q).limit(1);
    if (!byId.error && byId.data?.length && !(data ?? []).some((d) => (d as ProfileLite).id === (byId.data[0] as ProfileLite).id)) {
      return { users: [...((byId.data ?? []) as ProfileLite[]), ...((data ?? []) as ProfileLite[])].map((p) => toPublic(p)).filter(visible), rooms };
    }
  }
  return { users: ((data ?? []) as ProfileLite[]).map((p) => toPublic(p)).filter(visible), rooms };
};

export const fetchPublicUser = async (userId: string): Promise<PublicUser | null> => {
  const me = appStore.getState().user;
  if (me && me.id === userId) {
    return { id: me.id, displayName: me.displayName, avatarUrl: me.avatarUrl, level: me.level, vipTier: me.vipTier, frameId: me.frameId, country: me.country };
  }
  if (!supabase) return MOCK_USERS.find((u) => u.id === userId) ?? null;
  const { data } = await supabase.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle<ProfileLite>();
  return data ? toPublic(data) : null;
};

export const followUser = async (targetId: string, follow: boolean): Promise<void> => {
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  if (follow) await supabase.from('follows').insert({ follower_id: data.user.id, following_id: targetId });
  else await supabase.from('follows').delete().eq('follower_id', data.user.id).eq('following_id', targetId);
};

export const sendCoupleRequest = async (targetId: string): Promise<void> => {
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  const { error } = await supabase.from('couple_requests').insert({ from_id: data.user.id, to_id: targetId });
  if (error) throw error;
};

export interface ProfileCardData {
  displayId: string | null;
  cardBgUrl: string | null;
  gender: 'male' | 'female' | 'other';
  followers: number;
  following: number;
  received: number;
  sent: number;
  badges: { name: string; imageUrl: string }[];
}

/** Datos de la tarjeta de perfil (fondo puesto por el equipo, seguidores y regalos). */
export const fetchProfileCard = async (userId: string): Promise<ProfileCardData> => {
  const empty: ProfileCardData = { displayId: null, cardBgUrl: null, gender: 'other', followers: 0, following: 0, received: 0, sent: 0, badges: [] };
  if (!supabase) {
    const n = userId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return { ...empty, gender: (['female', 'male', 'other'] as const)[n % 3], followers: (n * 37) % 2400, following: (n * 13) % 300, received: (n * 991) % 1500000, sent: (n * 577) % 400000 };
  }
  const { data } = await supabase.rpc('profile_card', { p_user: userId });
  if (!data) return empty;
  const d = data as { display_id: string | null; card_bg_url: string | null; gender: ProfileCardData['gender']; followers: number; following: number; received: number; sent: number; badges: { name: string; image_url: string }[] };
  return {
    displayId: d.display_id,
    cardBgUrl: d.card_bg_url,
    gender: d.gender ?? 'other',
    followers: Number(d.followers),
    following: Number(d.following),
    received: Number(d.received),
    sent: Number(d.sent),
    badges: (d.badges ?? []).map((b) => ({ name: b.name, imageUrl: b.image_url })),
  };
};

/** Seguidores y seguidos reales de un usuario (con servidor). En modo demo devuelve usuarios simulados. */
export const fetchConnections = async (userId: string): Promise<{ followers: PublicUser[]; following: PublicUser[] }> => {
  if (!supabase) {
    const followingIds = new Set(appStore.getState().followingIds);
    return { followers: MOCK_USERS.slice(2, 9), following: MOCK_USERS.filter((u) => followingIds.has(u.id)) };
  }
  const [a, b] = await Promise.all([
    supabase.from('follows').select(`user:profiles!follows_follower_id_fkey(${PROFILE_FIELDS})`).eq('following_id', userId).limit(500),
    supabase.from('follows').select(`user:profiles!follows_following_id_fkey(${PROFILE_FIELDS})`).eq('follower_id', userId).limit(500),
  ]);
  const map = (rows: unknown) => ((rows ?? []) as { user: ProfileLite | ProfileLite[] | null }[]).filter((r) => r.user).map((r) => toPublic(r.user));
  return { followers: map(a.data), following: map(b.data) };
};

// ======================== Estadísticas del perfil ========================

export interface ProfileStats {
  followers: number;
  following: number;
  likes: number;
  visits: number;
  xp: number;
  level: number;
  roomId: string | null;
}

export const fetchProfileStats = async (userId: string): Promise<ProfileStats | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('profile_stats', { p_user: userId });
  if (error || !data) return null;
  const d = data as { followers: number; following: number; likes: number; visits: number; xp: number; level: number; room_id: string | null };
  return {
    followers: Number(d.followers),
    following: Number(d.following),
    likes: Number(d.likes),
    visits: Number(d.visits),
    xp: Number(d.xp),
    level: Number(d.level),
    roomId: d.room_id,
  };
};

/** Cuenta una visita al perfil de otra persona (una por día y visitante). */
export const recordProfileVisit = async (ownerId: string): Promise<void> => {
  if (!supabase) return;
  await supabase.rpc('record_profile_visit', { p_owner: ownerId });
};
