// Supabase Edge Function (Deno): firma tokens RTC de Agora para usuarios autenticados.
// Despliegue:
//   supabase secrets set AGORA_APP_ID=xxx AGORA_APP_CERTIFICATE=yyy
//   supabase functions deploy rtc-token
// En la app: EXPO_PUBLIC_AGORA_TOKEN_URL=https://<proyecto>.supabase.co/functions/v1/rtc-token
import { createClient } from 'npm:@supabase/supabase-js@2';
import { RtcRole, RtcTokenBuilder } from 'npm:agora-token@2';

const TOKEN_TTL_SECONDS = 60 * 60 * 2;

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const channel = url.searchParams.get('channel') ?? '';
  const uid = Number(url.searchParams.get('uid') ?? '0');
  const role = url.searchParams.get('role') === 'publisher' ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;

  if (!channel || !Number.isFinite(uid)) {
    return new Response(JSON.stringify({ error: 'channel y uid son obligatorios' }), { status: 400 });
  }

  // Verifica la sesión del usuario con el JWT que envía la app.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new Response(JSON.stringify({ error: 'no autenticado' }), { status: 401 });

  // Videollamadas privadas: solo entran las dos personas de la llamada, mientras suena o está activa.
  if (channel.startsWith('call-')) {
    const { data: call } = await supabase.from('video_calls').select('status').eq('id', channel.slice(5)).maybeSingle();
    if (!call || (call.status !== 'ringing' && call.status !== 'active')) {
      return new Response(JSON.stringify({ error: 'llamada no disponible' }), { status: 403 });
    }
  }

  // Comprueba que el usuario no está vetado de la sala.
  const { data: banned } = await supabase.from('room_bans').select('user_id').eq('room_id', channel).eq('user_id', auth.user.id).maybeSingle();
  if (banned) return new Response(JSON.stringify({ error: 'vetado' }), { status: 403 });

  if (!Deno.env.get('AGORA_APP_CERTIFICATE')) {
    return new Response(JSON.stringify({ error: 'falta AGORA_APP_CERTIFICATE' }), { status: 500 });
  }

  const expire = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const token = RtcTokenBuilder.buildTokenWithUid(
    Deno.env.get('AGORA_APP_ID') || '5a6c4931f3704de89d7f37beb68452e6',
    Deno.env.get('AGORA_APP_CERTIFICATE') as string,
    channel,
    uid,
    role,
    expire,
    expire,
  );

  return new Response(JSON.stringify({ token, expiresAt: expire }), { headers: { 'Content-Type': 'application/json' } });
});
