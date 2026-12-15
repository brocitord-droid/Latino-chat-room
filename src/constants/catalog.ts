import type {
  DjTrack,
  EntranceEffectId,
  FrameId,
  Gift,
  Mission,
  RechargePackage,
  ReportReason,
  StoreItem,
  VipPlan,
  VipTier,
} from '@/types';

export const GIFTS: Gift[] = [
  // ---- Regalos con imagen 3D (assets/gifts) ----
  { id: 'rabano', name: 'Rábano', emoji: '🥬', price: 2, category: 'comida', animation: 'rain', hasImage: true },
  { id: 'tomatazo', name: 'Tomatazo', emoji: '🍅', price: 3, category: 'popular', animation: 'rain', hasImage: true },
  { id: 'dona-arcoiris', name: 'Dona Arcoíris', emoji: '🍩', price: 8, category: 'comida', animation: 'rain', hasImage: true },
  { id: 'berenjena', name: 'Berenjena', emoji: '🍆', price: 9, category: 'comida', animation: 'bounce', hasImage: true },
  { id: 'desayuno', name: 'Desayuno', emoji: '🍳', price: 12, category: 'comida', animation: 'bounce', hasImage: true },
  { id: 'pizza', name: 'Pizza', emoji: '🍕', price: 15, category: 'comida', animation: 'bounce', hasImage: true },
  { id: 'elote', name: 'Elote', emoji: '🌽', price: 20, category: 'comida', animation: 'bounce', hasImage: true },
  { id: 'taco-supremo', name: 'Taco Supremo', emoji: '🌮', price: 25, category: 'comida', animation: 'bounce', hasImage: true },
  { id: 'sushi', name: 'Sushi', emoji: '🍣', price: 30, category: 'comida', animation: 'bounce', hasImage: true },
  { id: 'wok-fideos', name: 'Wok de Fideos', emoji: '🍜', price: 99, category: 'comida', animation: 'spin', hasImage: true },
  { id: 'audifonos-gatito', name: 'Audífonos Gatito', emoji: '🎧', price: 199, category: 'popular', animation: 'spin', hasImage: true },
  { id: 'parrillada', name: 'Parrillada', emoji: '🥩', price: 299, category: 'comida', animation: 'spin', hasImage: true },
  { id: 'flechazo', name: 'Flechazo', emoji: '💘', price: 520, category: 'popular', animation: 'heartbeat', hasImage: true },
  { id: 'trineo-navidad', name: 'Trineo de Navidad', emoji: '🦌', price: 4999, category: 'navidad', animation: 'sleigh', hasImage: true },
  // ---- Regalos emoji ----
  { id: 'rose', name: 'Rosa', emoji: '🌹', price: 1, category: 'popular', animation: 'float' },
  { id: 'heart', name: 'Corazón', emoji: '💖', price: 5, category: 'popular', animation: 'float' },
  { id: 'coffee', name: 'Cafecito', emoji: '☕', price: 10, category: 'popular', animation: 'float' },
  { id: 'taco', name: 'Taco', emoji: '🌮', price: 20, category: 'pais', animation: 'burst' },
  { id: 'maracas', name: 'Maracas', emoji: '🪇', price: 30, category: 'pais', animation: 'burst' },
  { id: 'mate', name: 'Mate', emoji: '🧉', price: 30, category: 'pais', animation: 'burst' },
  { id: 'kiss', name: 'Beso', emoji: '💋', price: 50, category: 'popular', animation: 'burst' },
  { id: 'crown', name: 'Corona', emoji: '👑', price: 199, category: 'lujo', animation: 'burst' },
  { id: 'diamond', name: 'Diamante', emoji: '💎', price: 499, category: 'lujo', animation: 'fullscreen' },
  { id: 'rocket', name: 'Cohete', emoji: '🚀', price: 999, category: 'lujo', animation: 'fullscreen' },
  { id: 'castle', name: 'Castillo', emoji: '🏰', price: 2999, category: 'lujo', animation: 'fullscreen' },
  { id: 'dragon', name: 'Dragón Dorado', emoji: '🐉', price: 9999, category: 'vip', animation: 'fullscreen', vipOnly: 'vip1' },
  { id: 'phoenix', name: 'Fénix Morado', emoji: '🦅', price: 19999, category: 'vip', animation: 'fullscreen', vipOnly: 'svip1' },
  { id: 'pk-bolt', name: 'Rayo PK', emoji: '⚡', price: 99, category: 'pk', animation: 'burst' },
  { id: 'pk-fire', name: 'Fuego PK', emoji: '🔥', price: 299, category: 'pk', animation: 'fullscreen' },
];

export const GIFT_COUNTS = [1, 10, 66, 99, 188, 520] as const;

export interface Sticker {
  id: string;
  emoji: string;
  label: string;
  vipOnly?: VipTier;
  /** Pegatina animada con fondo transparente (WebP animado). */
  animation?: number;
  /** Sonido que suena al enviarla. */
  sound?: number;
  /** Imagen fija para el selector. */
  poster?: number;
}

/** Pegatinas de asiento: dragones animados con sonido. Solo usuarios sentados pueden enviarlas sobre su asiento. */
export const SEAT_STICKERS: Sticker[] = [
  { id: 'dragon-hola', emoji: '👋', label: 'Hola', animation: require('../../assets/stickers/hola.webp'), sound: require('../../assets/stickers/hola.m4a'), poster: require('../../assets/stickers/hola-poster.webp') },
  { id: 'dragon-saludo', emoji: '🙌', label: 'Saludo', animation: require('../../assets/stickers/saludo.webp'), sound: require('../../assets/stickers/saludo.m4a'), poster: require('../../assets/stickers/saludo-poster.webp') },
  { id: 'dragon-genial', emoji: '👍', label: 'Genial', animation: require('../../assets/stickers/genial.webp'), sound: require('../../assets/stickers/genial.m4a'), poster: require('../../assets/stickers/genial-poster.webp') },
  { id: 'dragon-beso', emoji: '😘', label: 'Beso', animation: require('../../assets/stickers/beso.webp'), sound: require('../../assets/stickers/beso.m4a'), poster: require('../../assets/stickers/beso-poster.webp') },
  { id: 'dragon-amor', emoji: '❤️', label: 'Amor', animation: require('../../assets/stickers/amor.webp'), sound: require('../../assets/stickers/amor.m4a'), poster: require('../../assets/stickers/amor-poster.webp') },
  { id: 'dragon-enojado', emoji: '😤', label: 'Enojado', animation: require('../../assets/stickers/enojado.webp'), sound: require('../../assets/stickers/enojado.m4a'), poster: require('../../assets/stickers/enojado-poster.webp') },
  { id: 'dragon-enojada', emoji: '😠', label: 'Enojada', animation: require('../../assets/stickers/enojada.webp'), sound: require('../../assets/stickers/enojada.m4a'), poster: require('../../assets/stickers/enojada-poster.webp') },
  { id: 'dragon-pensando', emoji: '🤔', label: 'Pensando', animation: require('../../assets/stickers/pensando.webp'), sound: require('../../assets/stickers/pensando.m4a'), poster: require('../../assets/stickers/pensando-poster.webp') },
  { id: 'dragon-pensativa', emoji: '🤨', label: 'Pensativa', animation: require('../../assets/stickers/pensativa.webp'), sound: require('../../assets/stickers/pensativa.m4a'), poster: require('../../assets/stickers/pensativa-poster.webp') },
  { id: 'dragon-sorpresa', emoji: '😮', label: 'Sorpresa', animation: require('../../assets/stickers/sorpresa.webp'), sound: require('../../assets/stickers/sorpresa.m4a'), poster: require('../../assets/stickers/sorpresa-poster.webp') },
  { id: 'dragon-fiesta', emoji: '🎉', label: 'Fiesta', animation: require('../../assets/stickers/fiesta.webp'), sound: require('../../assets/stickers/fiesta.m4a'), poster: require('../../assets/stickers/fiesta-poster.webp') },
  { id: 'dragon-guino', emoji: '😉', label: 'Guiño', animation: require('../../assets/stickers/guino.webp'), sound: require('../../assets/stickers/guino.m4a'), poster: require('../../assets/stickers/guino-poster.webp') },
  { id: 'dragon-dormido', emoji: '😴', label: 'Dormido', animation: require('../../assets/stickers/dormido.webp'), sound: require('../../assets/stickers/dormido.m4a'), poster: require('../../assets/stickers/dormido-poster.webp') },
];

export const REACTIONS = ['❤️', '😂', '👏', '🔥', '😮', '🎉', '💯', '🙌'] as const;

export const SEAT_INTERACTIONS = [
  { emoji: '🌹', label: 'Lanzar rosa' },
  { emoji: '🍅', label: 'Lanzar tomate' },
  { emoji: '💋', label: 'Mandar beso' },
  { emoji: '🤜', label: 'Chocar puño' },
  { emoji: '🎯', label: 'Diana' },
] as const;

export const REPORT_REASONS: { id: ReportReason; label: string; description: string }[] = [
  { id: 'adult_content', label: 'Contenido para adultos', description: 'Desnudos, contenido sexual o insinuaciones explícitas.' },
  { id: 'harassment', label: 'Acoso o insultos', description: 'Amenazas, insultos, discurso de odio o acoso.' },
  { id: 'spam', label: 'Spam o publicidad', description: 'Promociones, enlaces masivos o mensajes repetidos.' },
  { id: 'impersonation', label: 'Se hace pasar por otra persona', description: 'Se hace pasar por otra persona o por la plataforma.' },
  { id: 'scam', label: 'Estafa o pedir dinero', description: 'Pide dinero, monedas, datos bancarios o regalos a cambio.' },
  { id: 'other', label: 'Otro', description: 'Describe el problema con detalle.' },
];

export const VIP_PLANS: VipPlan[] = [
  { tier: 'vip1', name: 'VIP 1', priceCoins: 3000, durationDays: 30, color: '#C4B5FD', perks: ['Insignia VIP', 'Marco morado', 'Regalo Dragón Dorado'] },
  { tier: 'vip2', name: 'VIP 2', priceCoins: 8000, durationDays: 30, color: '#A78BFA', perks: ['Todo lo de VIP 1', 'Entrada Alfombra Real', 'Burbuja de chat VIP'] },
  { tier: 'vip3', name: 'VIP 3', priceCoins: 15000, durationDays: 30, color: '#8B5CF6', perks: ['Todo lo de VIP 2', 'Anti-expulsión de moderadores', 'Prioridad en asientos'] },
  { tier: 'svip1', name: 'SVIP 1', priceCoins: 30000, durationDays: 30, color: '#FFE08A', perks: ['Marco dorado animado', 'Regalo Fénix Morado', 'Entrada Auto Dorado'] },
  { tier: 'svip2', name: 'SVIP 2', priceCoins: 60000, durationDays: 30, color: '#F5C542', perks: ['Todo lo de SVIP 1', 'Invisible en la lista de usuarios', 'Pegatinas diamante'] },
  { tier: 'svip3', name: 'SVIP 3', priceCoins: 120000, durationDays: 30, color: '#B8860B', perks: ['Todo lo de SVIP 2', 'Anti-veto', 'Corona de rey en asiento', 'Soporte prioritario 24/7'] },
];

export const VIP_ORDER: VipTier[] = ['none', 'vip1', 'vip2', 'vip3', 'svip1', 'svip2', 'svip3'];

export const vipRank = (tier: VipTier): number => VIP_ORDER.indexOf(tier);

export const meetsVip = (tier: VipTier, required?: VipTier): boolean =>
  !required || vipRank(tier) >= vipRank(required);

export const RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'p1', coins: 70, bonus: 0, priceUsd: 0.99, productId: 'lcr.coins.70' },
  { id: 'p2', coins: 350, bonus: 20, priceUsd: 4.99, productId: 'lcr.coins.350' },
  { id: 'p3', coins: 700, bonus: 50, priceUsd: 9.99, productId: 'lcr.coins.700', popular: true },
  { id: 'p4', coins: 2100, bonus: 200, priceUsd: 29.99, productId: 'lcr.coins.2100' },
  { id: 'p5', coins: 7000, bonus: 900, priceUsd: 99.99, productId: 'lcr.coins.7000' },
];

export const FRAMES: { id: FrameId; name: string; colors: readonly [string, string, ...string[]]; crown: boolean; imageUrl?: string }[] = [
  { id: 'none', name: 'Sin marco', colors: ['transparent', 'transparent'], crown: false },
  { id: 'gold', name: 'Dorado', colors: ['#FFE08A', '#F5C542', '#B8860B'], crown: false },
  { id: 'purple', name: 'Morado', colors: ['#C084FC', '#8B5CF6', '#5B21B6'], crown: false },
  { id: 'crown', name: 'Corona Real', colors: ['#FFE08A', '#D946EF', '#8B5CF6'], crown: true },
  { id: 'diamond', name: 'Diamante', colors: ['#E0F2FE', '#38BDF8', '#8B5CF6'], crown: false },
  { id: 'flame', name: 'Llama', colors: ['#FDE047', '#F97316', '#DC2626'], crown: false },
];

export const ENTRANCES: { id: EntranceEffectId; name: string; emoji: string; text: string; imageUrl?: string }[] = [
  { id: 'none', name: 'Normal', emoji: '👋', text: 'entró a la sala' },
  { id: 'golden-car', name: 'Auto Dorado', emoji: '🏎️', text: 'llegó en su auto dorado' },
  { id: 'purple-dragon', name: 'Dragón Morado', emoji: '🐲', text: 'aterrizó montado en un dragón' },
  { id: 'royal-carpet', name: 'Alfombra Real', emoji: '🧞', text: 'entró por la alfombra real' },
  { id: 'fireworks', name: 'Fuegos Artificiales', emoji: '🎆', text: 'entró entre fuegos artificiales' },
];

export const STORE_ITEMS: StoreItem[] = [
  { id: 's-frame-gold', name: 'Marco Dorado', kind: 'frame', refId: 'gold', priceCoins: 1500, durationDays: 30, emoji: '🟡' },
  { id: 's-frame-purple', name: 'Marco Morado', kind: 'frame', refId: 'purple', priceCoins: 1200, durationDays: 30, emoji: '🟣' },
  { id: 's-frame-crown', name: 'Marco Corona Real', kind: 'frame', refId: 'crown', priceCoins: 5000, durationDays: 30, emoji: '👑' },
  { id: 's-frame-diamond', name: 'Marco Diamante', kind: 'frame', refId: 'diamond', priceCoins: 4000, durationDays: 30, emoji: '💎' },
  { id: 's-frame-flame', name: 'Marco Llama', kind: 'frame', refId: 'flame', priceCoins: 2500, durationDays: 30, emoji: '🔥' },
  { id: 's-camframe-celestial', name: 'Cámara Celestial', kind: 'frame', refId: 'cam-celestial', priceCoins: 6000, durationDays: 30, emoji: '🔮' },
  { id: 's-camframe-royal', name: 'Cámara Real Latino', kind: 'frame', refId: 'cam-royal', priceCoins: 12000, durationDays: 30, emoji: '👑' },
  { id: 's-camframe-gold-star', name: 'Cámara Estrella Dorada', kind: 'frame', refId: 'cam-gold-star', priceCoins: 8000, durationDays: 30, emoji: '⭐' },
  { id: 's-ent-car', name: 'Entrada Auto Dorado', kind: 'entrance', refId: 'golden-car', priceCoins: 6000, durationDays: 30, emoji: '🏎️' },
  { id: 's-ent-dragon', name: 'Entrada Dragón Morado', kind: 'entrance', refId: 'purple-dragon', priceCoins: 9000, durationDays: 30, emoji: '🐲' },
  { id: 's-ent-carpet', name: 'Entrada Alfombra Real', kind: 'entrance', refId: 'royal-carpet', priceCoins: 4000, durationDays: 30, emoji: '🧞' },
  { id: 's-ent-fireworks', name: 'Entrada Fuegos', kind: 'entrance', refId: 'fireworks', priceCoins: 3000, durationDays: 30, emoji: '🎆' },
];

export const DEFAULT_MISSIONS: Mission[] = [
  { id: 'm-join', title: 'Entra a 3 salas', description: 'Visita salas de la comunidad', target: 3, progress: 0, reward: 20, claimed: false, type: 'daily' },
  { id: 'm-chat', title: 'Envía 10 mensajes', description: 'Participa en el chat de una sala', target: 10, progress: 0, reward: 15, claimed: false, type: 'daily' },
  { id: 'm-gift', title: 'Envía 1 regalo', description: 'Apoya a un anfitrión', target: 1, progress: 0, reward: 30, claimed: false, type: 'daily' },
  { id: 'm-seat', title: 'Súbete a un asiento', description: 'Habla en una sala multi-audio', target: 1, progress: 0, reward: 25, claimed: false, type: 'daily' },
  { id: 'm-moment', title: 'Publica un Momento', description: 'Comparte algo con tus seguidores', target: 1, progress: 0, reward: 40, claimed: false, type: 'weekly' },
  { id: 'm-live', title: 'Transmite 30 minutos', description: 'Inicia un LIVE en cualquier modo', target: 30, progress: 0, reward: 150, claimed: false, type: 'weekly' },
];

export const DAILY_CHEST_REWARDS = [10, 15, 20, 30, 40, 60, 120];

export const PK_PUNISHMENTS = [
  'Canta una canción 🎤',
  'Baila 30 segundos 💃',
  'Imita a un animal 🐔',
  'Habla con acento 2 min 🗣️',
  'Cuenta un chiste 😂',
  'Pon una foto graciosa 📸',
  'Haz 10 sentadillas 🏋️',
  'Elogia al ganador 👑',
];

export const PK_DURATIONS = [180, 300, 600] as const;

export const DJ_LIBRARY: DjTrack[] = [
  { id: 't1', title: 'Noche de Salsa', artist: 'Latino Beats', durationSec: 214, url: 'https://cdn.example.com/music/noche-de-salsa.mp3' },
  { id: 't2', title: 'Reggaetón Dorado', artist: 'DJ Púrpura', durationSec: 187, url: 'https://cdn.example.com/music/reggaeton-dorado.mp3' },
  { id: 't3', title: 'Cumbia del Barrio', artist: 'Los Brillantes', durationSec: 242, url: 'https://cdn.example.com/music/cumbia-del-barrio.mp3' },
  { id: 't4', title: 'Bachata Lunar', artist: 'Corazón Latino', durationSec: 228, url: 'https://cdn.example.com/music/bachata-lunar.mp3' },
  { id: 't5', title: 'Merengue Express', artist: 'Ritmo 809', durationSec: 196, url: 'https://cdn.example.com/music/merengue-express.mp3' },
];

export const ROOM_TAGS = ['Charla', 'Música', 'Amistad', 'Karaoke', 'Gaming', 'PK', 'Citas', 'Fiesta'];

export const LANGUAGES = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
  { code: 'pt', label: 'Português' },
];

/** Familias: crear cuesta monedas; el primer cambio de nombre es gratis y los siguientes se pagan. */
export const FAMILY_CREATE_COST = 5000;
export const FAMILY_RENAME_COST = 2000;
export const FAMILY_FREE_RENAMES = 1;
