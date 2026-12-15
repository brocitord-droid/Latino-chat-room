import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { env, isSupabaseConfigured } from '@/config/env';

/**
 * Cliente de Supabase.
 * - Si EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY no están configuradas,
 *   `supabase` es `null` y todos los servicios usan su implementación mock en memoria.
 * - Usa `isMockBackend` en lugar de comprobar `supabase` directamente para mayor claridad.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
      realtime: { params: { eventsPerSecond: 20 } },
    })
  : null;

export const isMockBackend = supabase === null;

if (supabase && Platform.OS !== 'web') {
  // Refresca el token solo mientras la app está en primer plano.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

/** Devuelve el cliente o lanza un error claro si se llama en modo mock. */
export const requireSupabase = (): SupabaseClient => {
  if (!supabase) {
    throw new Error('Supabase no está configurado. Rellena EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY.');
  }
  return supabase;
};

/** Ping simple para diagnóstico de red (ms) o null si falla / está en mock. */
export const pingSupabase = async (): Promise<number | null> => {
  if (!supabase) return null;
  const started = Date.now();
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      headers: { apikey: env.supabaseAnonKey },
    });
    if (!response.ok) return null;
    return Date.now() - started;
  } catch {
    return null;
  }
};
