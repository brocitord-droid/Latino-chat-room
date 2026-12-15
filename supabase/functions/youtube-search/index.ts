// Supabase Edge Function (Deno): búsqueda de YouTube sin llave de API.
// Usa el buscador interno de YouTube (youtubei/v1/search, cliente WEB) y, si falla, la página de resultados.
// GET/POST ?q=texto&filter=all|live|music   →   { items: [...] } (hasta 20)
// GET ?suggested=1                         →   { items: [...] } (4 transmisiones sugeridas)

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX = 20;

// Parámetros de filtro del buscador de YouTube.
const PARAMS: Record<string, string> = {
  all: '',
  live: 'EgJAAQ%3D%3D', // En vivo
  music: 'EgIQAQ%3D%3D', // Solo videos (se combina con "música")
};

type Item = {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
  durationText: string;
  durationSec: number;
  isLive: boolean;
};

const SUGGESTED: { query: string; title: string; channel: string; fallbackId: string }[] = [
  { query: 'lofi girl lofi hip hop radio beats to relax study to', title: 'lofi hip hop radio 📚 beats to relax/study to', channel: 'Lofi Girl', fallbackId: 'jfKfPfyJRdk' },
  { query: 'lofi girl synthwave radio beats to chill game to', title: 'synthwave radio 🌌 beats to chill/game to', channel: 'Lofi Girl', fallbackId: '4xDzrJKXOOY' },
  { query: 'warm jazz radio live cafe music', title: 'Jazz cálido en vivo ☕', channel: 'Radio de jazz', fallbackId: '' },
  { query: 'NASA live earth from space ISS', title: 'La Tierra desde la Estación Espacial 🌍', channel: 'NASA', fallbackId: '' },
];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' } });

const text = (t: unknown): string => {
  if (!t || typeof t !== 'object') return '';
  const o = t as { simpleText?: string; runs?: { text: string }[] };
  return o.simpleText ?? (o.runs ?? []).map((r) => r.text).join('');
};

const toSec = (s: string): number => {
  if (!s) return 0;
  return s.split(':').reduce((acc, p) => acc * 60 + (Number(p) || 0), 0);
};

// Recorre la respuesta y junta todos los videoRenderer, estén donde estén.
const collect = (node: unknown, out: Item[], seen: Set<string>) => {
  if (out.length >= MAX || !node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const n of node) collect(n, out, seen);
    return;
  }
  const obj = node as Record<string, unknown>;
  const vr = obj.videoRenderer as Record<string, unknown> | undefined;
  if (vr && typeof vr.videoId === 'string' && !seen.has(vr.videoId)) {
    const badges = JSON.stringify([vr.badges ?? [], vr.thumbnailOverlays ?? []]);
    const durationText = text(vr.lengthText);
    const isLive = /BADGE_STYLE_TYPE_LIVE_NOW|"style":"LIVE"|"LIVE"/.test(badges) || (!durationText && /watching|espectadores|viendo/i.test(text(vr.viewCountText)));
    const thumbs = ((vr.thumbnail as { thumbnails?: { url: string }[] })?.thumbnails ?? []);
    seen.add(vr.videoId);
    out.push({
      videoId: vr.videoId,
      title: text(vr.title),
      channel: text(vr.ownerText) || text(vr.longBylineText) || text(vr.shortBylineText),
      thumbnail: (thumbs[thumbs.length - 1]?.url ?? `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`).split('?')[0],
      durationText: isLive ? 'EN VIVO' : durationText,
      durationSec: isLive ? 0 : toSec(durationText),
      isLive,
    });
    return;
  }
  for (const k of Object.keys(obj)) collect(obj[k], out, seen);
};

// 1) Buscador interno (youtubei) como un navegador Chrome.
const innertube = async (query: string, params: string): Promise<Item[]> => {
  const body: Record<string, unknown> = {
    context: { client: { clientName: 'WEB', clientVersion: '2.20241212.01.00', hl: 'es', gl: 'US', userAgent: DESKTOP_UA } },
    query,
  };
  if (params) body.params = decodeURIComponent(params);
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': DESKTOP_UA,
      Origin: 'https://www.youtube.com',
      Referer: 'https://www.youtube.com/',
      'X-YouTube-Client-Name': '1',
      'X-YouTube-Client-Version': '2.20241212.01.00',
      'Accept-Language': 'es-US,es;q=0.9,en;q=0.8',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`innertube ${res.status}`);
  const out: Item[] = [];
  collect(await res.json(), out, new Set());
  return out;
};

// 2) Respaldo: página de resultados (ytInitialData).
const scrape = async (query: string, params: string): Promise<Item[]> => {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${params ? `&sp=${params}` : ''}&hl=es`;
  const res = await fetch(url, { headers: { 'User-Agent': DESKTOP_UA, 'Accept-Language': 'es-US,es;q=0.9', Cookie: 'CONSENT=YES+1' } });
  if (!res.ok) throw new Error(`scrape ${res.status}`);
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s) ?? html.match(/ytInitialData"\]\s*=\s*(\{.*?\});/s);
  if (!m) throw new Error('no data');
  const out: Item[] = [];
  collect(JSON.parse(m[1]), out, new Set());
  return out;
};

const search = async (q: string, filter: string): Promise<Item[]> => {
  const query = filter === 'music' ? `${q} música` : q;
  const params = PARAMS[filter] ?? '';
  let items: Item[] = [];
  try {
    items = await innertube(query, params);
  } catch {
    // seguimos con el respaldo
  }
  if (!items.length) {
    try {
      items = await scrape(query, params);
    } catch {
      // nada
    }
  }
  if (filter === 'live') items = items.filter((i) => i.isLive);
  return items.slice(0, MAX);
};

const suggested = async (): Promise<Item[]> => {
  const results = await Promise.all(
    SUGGESTED.map(async (s) => {
      const found = (await search(s.query, 'live').catch(() => []))[0];
      if (found) return found;
      if (!s.fallbackId) return null;
      return {
        videoId: s.fallbackId,
        title: s.title,
        channel: s.channel,
        thumbnail: `https://i.ytimg.com/vi/${s.fallbackId}/hqdefault.jpg`,
        durationText: 'EN VIVO',
        durationSec: 0,
        isLive: true,
      } satisfies Item;
    }),
  );
  return results.filter((x): x is Item => !!x);
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);
  let q = url.searchParams.get('q') ?? '';
  let filter = url.searchParams.get('filter') ?? 'all';
  let wantSuggested = url.searchParams.get('suggested') === '1';
  if (req.method === 'POST') {
    try {
      const b = await req.json();
      q = String(b.q ?? q);
      filter = String(b.filter ?? filter);
      wantSuggested = !!b.suggested || wantSuggested;
    } catch {
      // cuerpo vacío
    }
  }
  if (wantSuggested) return json({ items: await suggested() });
  q = q.trim().slice(0, 100);
  if (!q) return json({ items: [] });
  if (!['all', 'live', 'music'].includes(filter)) filter = 'all';
  return json({ items: await search(q, filter) });
});
