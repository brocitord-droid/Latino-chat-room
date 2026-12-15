import type { PublicUser, TeamRole } from '@/types';

/**
 * Sala fija de la casa "Reportes y ayuda" (migración 0111 en supabase/schema.sql).
 * El id es fijo para poder abrirla desde notificaciones y desde la cartelera.
 */
export const REPORTS_ROOM_ID = '00000000-0000-0000-0000-000000000111';
export const REPORTS_ROOM_TITLE = 'Reportes y ayuda';
export const REPORTS_ROOM_SEATS = 10;
export const REPORTS_ROOM_TAG = 'REPORTES';

/** Anfitrión sin cuenta: lo muestra la app en lugar de un perfil real. */
export const HOUSE_HOST: PublicUser = {
  id: 'house-team',
  displayName: 'Equipo Latino Live',
  avatarUrl:
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#C8901E"/></linearGradient></defs><rect width="64" height="64" rx="32" fill="#2A1450"/><path d="M32 12l18 7v12c0 11-8 18-18 21-10-3-18-10-18-21V19z" fill="url(#g)"/><path d="M24 32l6 6 11-12" stroke="#2A1450" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    ),
  level: 99,
  vipTier: 'none',
  frameId: 'gold',
  country: 'MX',
};

export const REPORTS_ANNOUNCEMENT =
  'Reporta aquí lo que no funciona. Toca "Dejar un reporte": solo el equipo lo ve. Para denunciar a una persona usa su ficha.';

export const REPORTS_WELCOME =
  '👋 Bienvenido a Reportes y ayuda. Cuéntanos qué intentaste hacer, qué viste en la pantalla y a qué hora pasó. Así lo arreglamos más rápido 💛';

/** Portada "Palacio" (se guarda como `house://palacio` en la base de datos). */
export const PALACE_COVER_TOKEN = 'house://palacio';
export const PALACE_COVER =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B1A6E"/><stop offset=".6" stop-color="#7A3FA8"/><stop offset="1" stop-color="#E0A33A"/></linearGradient><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A3"/><stop offset="1" stop-color="#B57A16"/></linearGradient></defs><rect width="400" height="400" fill="url(#s)"/><g fill="#fff" opacity=".7"><circle cx="60" cy="60" r="2"/><circle cx="330" cy="40" r="2"/><circle cx="250" cy="90" r="1.5"/><circle cx="120" cy="110" r="1.5"/><circle cx="360" cy="140" r="1.5"/></g><circle cx="300" cy="80" r="26" fill="#FFF3C9" opacity=".85"/><g fill="url(#p)"><rect x="70" y="210" width="260" height="140"/><rect x="40" y="170" width="50" height="180"/><rect x="310" y="170" width="50" height="180"/><path d="M40 170l25-45 25 45z"/><path d="M310 170l25-45 25 45z"/><rect x="160" y="150" width="80" height="80"/><path d="M150 150c0-40 50-70 50-70s50 30 50 70z"/><rect x="197" y="50" width="6" height="34"/></g><g fill="#4A1F7A"><path d="M180 350v-60a20 20 0 0140 0v60z"/><rect x="105" y="240" width="22" height="34" rx="11"/><rect x="273" y="240" width="22" height="34" rx="11"/><rect x="55" y="210" width="20" height="30" rx="10"/><rect x="325" y="210" width="20" height="30" rx="10"/><rect x="190" y="170" width="20" height="30" rx="10"/></g><rect y="350" width="400" height="50" fill="#2A1450"/></svg>`,
  );

export const resolveCover = (url: string): string => (url === PALACE_COVER_TOKEN ? PALACE_COVER : url);

// ---------- Formulario "Dejar un reporte" ----------
export type HelpCategory = 'app_crash' | 'audio_video' | 'payments' | 'person' | 'account' | 'other';

export const HELP_CATEGORIES: { id: HelpCategory; label: string; icon: string; hint: string }[] = [
  { id: 'app_crash', label: 'La app falla', icon: '💥', hint: 'Se cierra, se congela o un botón no responde.' },
  { id: 'audio_video', label: 'Audio o video', icon: '🎧', hint: 'No se escucha, se corta o la cámara no sale.' },
  { id: 'payments', label: 'Diamantes o pago', icon: '💎', hint: 'Una recarga, un regalo o un canje que no llegó.' },
  { id: 'person', label: 'Una persona', icon: '🙋', hint: 'Algo que pasó con alguien (para denunciar usa su ficha).' },
  { id: 'account', label: 'Mi cuenta', icon: '🔐', hint: 'Inicio de sesión, perfil, nivel o insignias.' },
  { id: 'other', label: 'Otra cosa', icon: '✨', hint: 'Cualquier otra cosa que quieras contarnos.' },
];

export const HELP_DESCRIPTION_MIN = 10;
export const HELP_DESCRIPTION_MAX = 800;
export const HELP_REFERENCE_MAX = 120;
/** Límite anti-spam: 3 reportes cada 2 minutos (también lo aplica el servidor). */
export const HELP_RATE_LIMIT = { max: 3, windowMs: 2 * 60_000 };

// ---------- Equipo ----------
export const TEAM_ROLE_LABEL: Record<TeamRole, string> = {
  owner: 'Dueño',
  admin: 'Administración',
  moderator: 'Moderación',
};

/** Solo el dueño y la administración oficial cambian asientos, forma, fondo y anuncio de las salas de la casa. */
export const canConfigureHouse = (role: TeamRole | null | undefined): boolean => role === 'owner' || role === 'admin';
/** Cualquier persona del equipo puede moderar dentro y revisar reportes. */
export const isTeam = (role: TeamRole | null | undefined): boolean => !!role;

export const SUSPENSION_OPTIONS: { days: number | null; label: string }[] = [
  { days: 1, label: '1 día' },
  { days: 7, label: '7 días' },
  { days: 30, label: '30 días' },
  { days: null, label: 'Para siempre' },
];
