import { env } from '@/config/env';

/**
 * Traducción del chat.
 * - Con EXPO_PUBLIC_TRANSLATE_URL: POST { text, target } → { translated } (tu Edge Function
 *   puede usar Google Cloud Translation, DeepL o un LLM).
 * - Sin endpoint: diccionario local de frases comunes (es/en/pt) para probar la UI.
 */

const cache = new Map<string, string>();

const PHRASES: Record<string, Record<string, string>> = {
  hola: { en: 'hello', pt: 'olá', es: 'hola' },
  hello: { es: 'hola', pt: 'olá', en: 'hello' },
  'olá': { es: 'hola', en: 'hello', pt: 'olá' },
  gracias: { en: 'thank you', pt: 'obrigado', es: 'gracias' },
  'thank you': { es: 'gracias', pt: 'obrigado', en: 'thank you' },
  obrigado: { es: 'gracias', en: 'thank you', pt: 'obrigado' },
  'buenas noches': { en: 'good night', pt: 'boa noite', es: 'buenas noches' },
  'good night': { es: 'buenas noches', pt: 'boa noite', en: 'good night' },
  'qué buena música': { en: 'what great music', pt: 'que música boa', es: 'qué buena música' },
  'me encanta esta sala': { en: 'I love this room', pt: 'eu amo esta sala', es: 'me encanta esta sala' },
  'hello everyone!': { es: '¡Hola a todos!', pt: 'Olá a todos!', en: 'Hello everyone!' },
  'olá pessoal!': { es: '¡Hola a todos!', en: 'Hi everyone!', pt: 'Olá pessoal!' },
  '¿de dónde son?': { en: 'Where are you from?', pt: 'De onde vocês são?', es: '¿De dónde son?' },
};

const localTranslate = (text: string, target: string): string => {
  const key = text.trim().toLowerCase().replace(/[😀-🙏🌀-🗿🚀-🛿🇦-🇿✨💜🎶🔥]/gu, '').trim();
  const hit = PHRASES[key] ?? PHRASES[text.trim().toLowerCase()];
  if (hit?.[target]) return hit[target];
  // Traducción palabra a palabra para frases parciales.
  let changed = false;
  const words = text.split(/(\s+)/).map((w) => {
    const entry = PHRASES[w.toLowerCase().replace(/[!¡?¿.,]/g, '')];
    if (entry?.[target]) {
      changed = true;
      return entry[target];
    }
    return w;
  });
  return changed ? words.join('') : text;
};

export const detectLanguage = (text: string): string => {
  const t = text.toLowerCase();
  if (/[ãõç]|\b(você|obrigad|pessoal|olá|tudo bem)\b/.test(t)) return 'pt';
  if (/\b(the|hello|thanks|you|everyone|good|what|love)\b/.test(t)) return 'en';
  return 'es';
};

export const translate = async (text: string, target: string): Promise<string> => {
  const cacheKey = `${target}:${text}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  let result = text;
  if (env.translateUrl) {
    try {
      const response = await fetch(env.translateUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, target }),
      });
      if (response.ok) {
        const json = (await response.json()) as { translated?: string };
        result = json.translated ?? text;
      }
    } catch (error) {
      console.warn('[translate] fallo remoto, usando local', error);
      result = localTranslate(text, target);
    }
  } else {
    result = localTranslate(text, target);
  }
  cache.set(cacheKey, result);
  return result;
};
