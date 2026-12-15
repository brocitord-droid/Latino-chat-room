/**
 * Obtiene tokens RTC firmados desde tu backend (p. ej. una Supabase Edge Function).
 * NUNCA firmes tokens en la app: el App Certificate / Server Secret debe vivir en el servidor.
 */
export const fetchRtcToken = async (
  url: string,
  params: { channel: string; uid: string | number; role: 'publisher' | 'subscriber' },
  accessToken?: string | null,
): Promise<string | null> => {
  if (!url) return null;
  const query = new URLSearchParams({
    channel: params.channel,
    uid: String(params.uid),
    role: params.role,
  });
  try {
    const response = await fetch(`${url}?${query.toString()}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
    if (!response.ok) {
      console.warn('[rtc] el servidor de tokens respondió', response.status);
      return null;
    }
    const json = (await response.json()) as { token?: string };
    return json.token ?? null;
  } catch (error) {
    console.warn('[rtc] no se pudo obtener el token', error);
    return null;
  }
};
