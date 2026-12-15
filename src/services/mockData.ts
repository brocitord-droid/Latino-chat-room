import type {
  Agency,
  AppNotification,
  Conversation,
  DirectMessage,
  Family,
  Moment,
  PublicUser,
  Room,
  RoomMode,
  UserProfile,
} from '@/types';
import { NO_GAME } from '@/constants/games';
import { APP_LOGO_URI, HOUSE_HOST, REPORTS_ANNOUNCEMENT, REPORTS_ROOM_ID, REPORTS_ROOM_SEATS, REPORTS_ROOM_TAG, REPORTS_ROOM_TITLE } from '@/constants/reports';
import { DEFAULT_SEAT_THEME, HOUSE_SEAT_THEME } from '@/constants/seatImages';
import { avatarFor, coverFor } from '@/utils';

const NAMES = [
  ['Valentina', 'MX'], ['Santiago', 'CO'], ['Camila', 'AR'], ['Mateo', 'PE'], ['Isabella', 'VE'],
  ['Sebastián', 'CL'], ['Lucía', 'ES'], ['Diego', 'DO'], ['Mariana', 'PR'], ['Alejandro', 'EC'],
  ['Sofía', 'US'], ['Nicolás', 'UY'], ['Gabriela', 'CR'], ['Emiliano', 'GT'], ['Daniela', 'HN'],
  ['Andrés', 'PA'], ['Paula', 'BO'], ['Javier', 'PY'], ['Renata', 'SV'], ['Tomás', 'CU'],
] as const;

export const MOCK_USERS: PublicUser[] = NAMES.map(([name, country], i) => ({
  id: `mock-user-${i + 1}`,
  displayName: name,
  avatarUrl: avatarFor(name),
  level: 5 + ((i * 7) % 45),
  vipTier: (['none', 'vip1', 'none', 'svip1', 'vip2', 'none', 'vip3', 'none', 'svip2', 'none'] as const)[i % 10],
  frameId: (['none', 'gold', 'purple', 'crown', 'none', 'diamond', 'flame', 'none'] as const)[i % 8],
  country,
}));

export const userById = (id: string): PublicUser | undefined => MOCK_USERS.find((u) => u.id === id);

export const createGuestProfile = (id: string): UserProfile => ({
  id,
  displayName: `Latino${id.slice(-4).toUpperCase()}`,
  handle: `@latino${id.slice(-4).toLowerCase()}`,
  avatarUrl: avatarFor(id),
  bio: '¡Hola! Soy nuevo en LATINO CHAT ROOM ✨',
  country: 'MX',
  language: 'es',
  gender: 'other',
  level: 1,
  vipTier: 'none',
  frameId: 'gold',
  entranceEffectId: 'none',
  followers: 0,
  following: 0,
  coupleUserId: null,
  familyId: null,
  agencyId: null,
  isOnline: true,
  createdAt: new Date().toISOString(),
});

const TITLES: [string, RoomMode, string[]][] = [
  ['🎤 Karaoke Latino', 'multi_audio', ['Karaoke', 'Música']],
  ['💜 Charla y Amistad', 'multi_audio', ['Charla', 'Amistad']],
  ['🔥 PK Night', 'vertical_live', ['PK', 'Fiesta']],
  ['📸 Cámaras Abiertas', 'multi_camera', ['Charla']],
  ['👑 Sala Real Dorada', 'multi_audio', ['Fiesta', 'Música']],
  ['🎮 Gamers LATAM', 'multi_camera', ['Gaming']],
  ['💃 Bachata en Vivo', 'vertical_live', ['Música']],
  ['❤️ Buscando CP', 'multi_audio', ['Citas', 'Amistad']],
];

export const MOCK_ROOMS: Room[] = TITLES.map(([title, mode, tags], i) => {
  const host = MOCK_USERS[i];
  const seatCount = mode === 'multi_audio' ? ([10, 15, 5, 20] as const)[i % 4] : mode === 'multi_camera' ? (i === 3 ? 15 : 8) : 1;
  return {
    id: `room-${i + 1}`,
    title,
    coverUrl: coverFor(`room-${i + 1}`),
    mode,
    host,
    country: host.country,
    tags,
    viewerCount: 40 + ((i * 137) % 900),
    isLocked: false,
    isPkActive: i === 2,
    createdAt: new Date(Date.now() - i * 3_600_000).toISOString(),
    announcement: 'Bienvenidos 💛 Respeta a todos. Prohibido el spam y pedir dinero.',
    seatCount,
    moderatorIds: [MOCK_USERS[(i + 1) % MOCK_USERS.length].id],
    bannedUserIds: [],
    isClosed: false,
    allowScreenShare: true,
    // Demo: la sala "Charla y Amistad" empieza con Parchís activado por su anfitrión.
    // Demo: "Sala Real Dorada" ya tiene el tema Corazón Real comprado por su anfitrión.
    seatTheme: i === 4 ? { id: 'corazon-real', expiresAt: Date.now() + 15 * 86_400_000 } : DEFAULT_SEAT_THEME,
    // Demo: en "Charla y Amistad" el anfitrión ya abrió una mesa de Parchís para 4 (falta gente).
    game:
      i === 1
        ? {
            gameId: 'parchis',
            entries: [100],
            openedBy: host,
            openedAt: Date.now(),
            table: { sessionId: 'mesa-demo', maxPlayers: 4, entry: 100, players: [MOCK_USERS[3], MOCK_USERS[4]], status: 'lobby', seed: 0, startedAt: null },
          }
        : NO_GAME,
  };
});

/** Sala fija de la casa "Reportes y ayuda" (en producción la crea la migración 0111). */
export const MOCK_REPORTS_ROOM: Room = {
  id: REPORTS_ROOM_ID,
  title: REPORTS_ROOM_TITLE,
  coverUrl: APP_LOGO_URI,
  mode: 'multi_audio',
  host: HOUSE_HOST,
  country: 'MX',
  tags: [REPORTS_ROOM_TAG],
  viewerCount: 23,
  isLocked: false,
  isPkActive: false,
  createdAt: new Date('2026-01-01T00:00:00Z').toISOString(),
  kind: 'reports',
  isHouse: true,
  announcement: REPORTS_ANNOUNCEMENT,
  seatCount: REPORTS_ROOM_SEATS,
  moderatorIds: [],
  bannedUserIds: [],
  isClosed: false,
  allowScreenShare: false,
  seatTheme: HOUSE_SEAT_THEME,
  game: NO_GAME,
};
MOCK_ROOMS.push(MOCK_REPORTS_ROOM);

export const MOCK_MOMENTS: Moment[] = MOCK_USERS.slice(0, 8).map((author, i) => ({
  id: `moment-${i + 1}`,
  author,
  text: [
    '¡Qué noche tan increíble en la sala Karaoke Latino! 🎤✨',
    'Buscando amigos para charlar por las noches 💜',
    'Gracias a todos por los regalos en mi PK 🏆',
    'Nuevo marco dorado desbloqueado 👑',
    'Domingo de bachata, ¿quién se apunta? 💃',
    'Mi familia subió a nivel 5 🎉',
    'Atardecer desde mi ventana 🌅',
    'Hoy transmito a las 9 pm, ¡los espero!',
  ][i],
  imageUrl: i % 2 === 0 ? coverFor(`moment-${i}`) : null,
  likes: 12 + i * 9,
  likedByMe: false,
  comments: [
    { id: `c-${i}-1`, author: MOCK_USERS[(i + 3) % MOCK_USERS.length], text: '¡Me encanta! 😍', createdAt: new Date(Date.now() - 600_000).toISOString() },
  ],
  createdAt: new Date(Date.now() - i * 5_400_000).toISOString(),
}));

export const MOCK_CONVERSATIONS: Conversation[] = MOCK_USERS.slice(1, 7).map((peer, i) => ({
  id: `conv-${peer.id}`,
  peer,
  lastMessage: ['¡Hola! ¿Cómo estás?', 'Gracias por el regalo 💖', '¿Vienes a mi sala?', 'Jajaja 😂', 'Buenas noches 🌙', '¿Hacemos PK mañana?'][i],
  lastMessageAt: new Date(Date.now() - i * 1_800_000).toISOString(),
  unread: i % 3 === 0 ? 2 : 0,
}));

export const mockMessagesFor = (conversationId: string, peerId: string, meId: string): DirectMessage[] => [
  { id: `${conversationId}-1`, conversationId, senderId: peerId, text: '¡Hola! Te vi en la sala de karaoke 🎤', createdAt: new Date(Date.now() - 3_600_000).toISOString() },
  { id: `${conversationId}-2`, conversationId, senderId: meId, text: '¡Hola! Sí, estuvo genial 😄', createdAt: new Date(Date.now() - 3_500_000).toISOString() },
  { id: `${conversationId}-3`, conversationId, senderId: peerId, text: '¿Vienes esta noche?', createdAt: new Date(Date.now() - 3_400_000).toISOString() },
];

export const MOCK_FAMILIES: Family[] = [
  { id: 'fam-1', name: 'Los Dorados', badge: '🦁', description: 'Familia top de LATAM. Respeto y diversión.', leader: MOCK_USERS[3], memberCount: 87, maxMembers: 100, level: 7, weeklyContribution: 1_250_000, photoUrl: coverFor('familia-dorados'), nameChanges: 2 },
  { id: 'fam-2', name: 'Morado Imperial', badge: '🦄', description: 'Amantes de la música y los PK.', leader: MOCK_USERS[8], memberCount: 54, maxMembers: 80, level: 5, weeklyContribution: 640_000, photoUrl: null, nameChanges: 0 },
  { id: 'fam-3', name: 'Sabor Latino', badge: '🌶️', description: 'Charla, risas y mucha cumbia.', leader: MOCK_USERS[1], memberCount: 31, maxMembers: 50, level: 3, weeklyContribution: 210_000, photoUrl: coverFor('familia-sabor'), nameChanges: 1 },
];

export const MOCK_AGENCIES: Agency[] = [
  { id: 'ag-1', name: 'Estrella Latina Agency', logo: '⭐', country: 'MX', hostCount: 240, commissionRate: 0.1, description: 'Agencia oficial para anfitriones de México y Centroamérica.' },
  { id: 'ag-2', name: 'Golden Voice', logo: '🎙️', country: 'CO', hostCount: 120, commissionRate: 0.08, description: 'Especialistas en salas de voz y karaoke.' },
  { id: 'ag-3', name: 'Purple Stars', logo: '💜', country: 'US', hostCount: 95, commissionRate: 0.12, description: 'Anfitriones bilingües para EE. UU. y España.' },
];

export const MOCK_NOTIFICATIONS: AppNotification[] = [
  { id: 'n1', kind: 'gift', title: 'Regalo recibido', body: 'Camila te envió 💎 Diamante x1', read: false, createdAt: new Date(Date.now() - 300_000).toISOString(), actor: MOCK_USERS[2] },
  { id: 'n2', kind: 'follow', title: 'Nuevo seguidor', body: 'Mateo empezó a seguirte', read: false, createdAt: new Date(Date.now() - 3_600_000).toISOString(), actor: MOCK_USERS[3] },
  { id: 'n3', kind: 'like', title: 'Me gusta', body: 'A Lucía le gustó tu Momento', read: true, createdAt: new Date(Date.now() - 7_200_000).toISOString(), actor: MOCK_USERS[6] },
  { id: 'n4', kind: 'system', title: 'Arcón diario', body: 'Tu arcón diario está listo para abrir 🎁', read: true, createdAt: new Date(Date.now() - 86_400_000).toISOString() },
  { id: 'n5', kind: 'invite', title: 'Invitación a sala', body: 'Valentina te invitó a 🎤 Karaoke Latino', read: true, createdAt: new Date(Date.now() - 90_000_000).toISOString(), actor: MOCK_USERS[0], link: '/room/room-1' },
];

export const BOT_CHAT_LINES = [
  '¡Hola a todos! 👋',
  'Qué buena música 🎶',
  '¿De dónde son?',
  'Saludos desde México 🇲🇽',
  'Saludos desde Colombia 🇨🇴',
  'Jajaja 😂',
  '¡Vamos con el PK! 🔥',
  'Hello everyone!',
  'Olá pessoal!',
  'Me encanta esta sala 💜',
  '¿Alguien quiere ser mi CP? 😅',
  '¡Gracias por el regalo! 🙏',
];
