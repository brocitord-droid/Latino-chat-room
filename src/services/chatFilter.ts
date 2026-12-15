import { supabase } from './supabase';

/**
 * Filtro de palabras del chat. La lista se edita desde el panel (tabla chat_banned_words);
 * el servidor también censura al guardar, así que esto solo evita que se vea en el instante del envío.
 */
const DEFAULT_WORDS = [
  'puta', 'puto', 'pendejo', 'pendeja', 'mierda', 'verga', 'pinche', 'cabron', 'cabrón', 'culero', 'maricon', 'maricón',
  'zorra', 'perra', 'estupido', 'estúpido', 'idiota', 'imbecil', 'imbécil', 'coño', 'joder', 'gilipollas', 'malparido',
  'hijueputa', 'hdp', 'ctm', 'chinga', 'chingada', 'porno', 'nudes', 'fuck', 'shit', 'bitch', 'onlyfans',
];

let words: string[] = DEFAULT_WORDS;
let loadedAt = 0;

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let pattern: RegExp | null = null;
const build = () => {
  // Clase de letras sin \p{L} (más compatible con el motor de JS del teléfono).
  const L = '0-9A-Za-zÀ-ÖØ-öø-ÿ';
  try {
    pattern = words.length ? new RegExp(`(^|[^${L}])(${words.map(escape).join('|')})(?=$|[^${L}])`, 'gi') : null;
  } catch {
    pattern = null;
  }
};
build();

/** Carga la lista del servidor (como mucho una vez cada 10 minutos). */
export const loadBannedWords = async (): Promise<void> => {
  if (!supabase || Date.now() - loadedAt < 10 * 60 * 1000) return;
  loadedAt = Date.now();
  const { data } = await supabase.from('chat_banned_words').select('word').limit(2000);
  if (data && data.length) {
    words = (data as { word: string }[]).map((r) => r.word.toLowerCase());
    build();
  }
};

/** Cambia cada palabra prohibida por asteriscos. */
export const censor = (text: string): string =>
  pattern ? text.replace(pattern, (_m, pre: string, w: string) => `${pre}${'*'.repeat([...w].length)}`) : text;
