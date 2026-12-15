// Supabase Edge Function (Deno): notificación push al equipo cuando llega un reporte nuevo
// a la sala "Reportes y ayuda".
//
// Despliegue:
//   supabase secrets set NOTIFY_TEAM_SECRET=<cadena-larga-aleatoria>
//   supabase functions deploy notify-team --no-verify-jwt
// Luego en el panel de Supabase: Database → Webhooks → Create
//   Tabla: public.help_reports · Evento: INSERT · Tipo: Supabase Edge Function → notify-team
//   Cabecera HTTP: x-webhook-secret: <el mismo NOTIFY_TEAM_SECRET>
//
// Al tocar la notificación la app abre el panel del equipo (data.url = '/team?tab=reportes').
import { createClient } from 'npm:@supabase/supabase-js@2';

const CATEGORY_LABEL: Record<string, string> = {
  app_crash: 'La app falla',
  audio_video: 'Audio o video',
  payments: 'Diamantes o pago',
  person: 'Una persona',
  account: 'Mi cuenta',
  other: 'Otra cosa',
};

Deno.serve(async (req: Request) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('NOTIFY_TEAM_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }
  const payload = (await req.json()) as { type: string; table: string; record?: { category: string; description: string } };
  if (payload.type !== 'INSERT' || payload.table !== 'help_reports' || !payload.record) {
    return new Response('ignored', { status: 200 });
  }

  // Service role: lee los push tokens del equipo (dueño, administración, moderación).
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: team, error } = await admin.from('profiles').select('push_token').not('team_role', 'is', null).not('push_token', 'is', null);
  if (error) return new Response(error.message, { status: 500 });

  const title = `Nuevo reporte: ${CATEGORY_LABEL[payload.record.category] ?? 'Otra cosa'}`;
  const body = payload.record.description.slice(0, 120);
  const messages = (team ?? [])
    .map((t: { push_token: string | null }) => t.push_token)
    .filter((t): t is string => !!t && t.startsWith('ExponentPushToken'))
    .map((to) => ({ to, title, body, sound: 'default', channelId: 'default', data: { url: '/team?tab=reportes' } }));

  // La API de Expo acepta hasta 100 mensajes por petición.
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
  }
  return new Response(JSON.stringify({ sent: messages.length }), { headers: { 'Content-Type': 'application/json' } });
});
