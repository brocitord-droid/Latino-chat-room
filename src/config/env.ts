import type { RtcProvider } from '@/types';

const read = (value: string | undefined): string => (value ?? '').trim();

const rawProvider = read(process.env.EXPO_PUBLIC_RTC_PROVIDER).toLowerCase();

export const env = {
  supabaseUrl: read(process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: read(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY),
  rtcProvider: (['agora', 'zego'].includes(rawProvider) ? rawProvider : 'mock') as RtcProvider,
  agoraAppId: read(process.env.EXPO_PUBLIC_AGORA_APP_ID),
  agoraTokenUrl: read(process.env.EXPO_PUBLIC_AGORA_TOKEN_URL),
  zegoAppId: Number(read(process.env.EXPO_PUBLIC_ZEGO_APP_ID) || 0),
  zegoAppSign: read(process.env.EXPO_PUBLIC_ZEGO_APP_SIGN),
  zegoTokenUrl: read(process.env.EXPO_PUBLIC_ZEGO_TOKEN_URL),
  translateUrl: read(process.env.EXPO_PUBLIC_TRANSLATE_URL),
  /** Vista previa web autocontenida: imágenes inline y permisos simulados. */
  webPreview: read(process.env.EXPO_PUBLIC_WEB_PREVIEW) === '1',
} as const;

export const isSupabaseConfigured = env.supabaseUrl.length > 0 && env.supabaseAnonKey.length > 0;
