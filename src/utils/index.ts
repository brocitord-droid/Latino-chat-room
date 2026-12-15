export const uid = (prefix = 'id'): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;

/** Convierte un id de texto (uuid) en un entero estable de 32 bits para SDKs RTC. */
export const toNumericUid = (id: string): number => {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return (hash % 2_000_000_000) + 1;
};

export const formatNumber = (value: number): string => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(value);
};

export const formatDuration = (totalSec: number): string => {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const timeAgo = (iso: string | number): string => {
  const ts = typeof iso === 'number' ? iso : new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - ts) / 1000;
  if (diff < 60) return 'ahora';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  return `hace ${Math.floor(diff / 86400)} d`;
};

export const todayKey = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const daysBetween = (a: string, b: string): number => {
  const ms = new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime();
  return Math.round(ms / 86_400_000);
};

export const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const PREVIEW_INLINE = process.env.EXPO_PUBLIC_WEB_PREVIEW === '1';
const PALETTES = [
  ['#8B5CF6', '#F5C542'],
  ['#D946EF', '#5B21B6'],
  ['#38BDF8', '#8B5CF6'],
  ['#F5C542', '#DC2626'],
  ['#22C55E', '#5B21B6'],
];
const hashOf = (seed: string): number => {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
};
const svgUri = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Avatar inline (SVG) para la vista previa web, donde no se cargan imágenes remotas. */
const inlineAvatar = (seed: string): string => {
  const [a, b] = PALETTES[hashOf(seed) % PALETTES.length];
  const letter = (seed.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '')[0] ?? '?').toUpperCase();
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><text x="50" y="66" font-family="Arial" font-weight="700" font-size="46" fill="#fff" text-anchor="middle">${letter}</text></svg>`,
  );
};

const inlineCover = (seed: string): string => {
  const h = hashOf(seed);
  const [a, b] = PALETTES[h % PALETTES.length];
  const circles = Array.from({ length: 6 }, (_, i) => {
    const x = (h >> (i * 3)) % 600;
    const y = (h >> (i * 4)) % 400;
    const r = 30 + ((h >> (i * 5)) % 70);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${i % 2 ? a : b}" opacity="0.55"/>`;
  }).join('');
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="400" fill="url(#g)"/>${circles}</svg>`,
  );
};

export const avatarFor = (seed: string): string =>
  PREVIEW_INLINE
    ? inlineAvatar(seed)
    : `https://api.dicebear.com/9.x/avataaars/png?seed=${encodeURIComponent(seed)}&backgroundColor=b6e3f4,c0aede,d1d4f9`;

export const coverFor = (seed: string): string =>
  PREVIEW_INLINE ? inlineCover(seed) : `https://picsum.photos/seed/${encodeURIComponent(seed)}/600/400`;

/** Imagen neutra para usuarios ocultos (reportados) o bloqueados. */
export const HIDDEN_AVATAR = PREVIEW_INLINE ? inlineAvatar('?') : 'https://api.dicebear.com/9.x/shapes/png?seed=hidden';
