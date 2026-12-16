import { Platform } from 'react-native';

import { supabase } from '@/services/supabase';

/**
 * Registro de cierres inesperados. El código nativo (plugins/withCrashLog.js) y el manejador de errores de JS
 * guardan el error en un archivo; al abrir la app otra vez se envía al servidor y se borra.
 */
const FILE_NAME = 'last_crash.txt';

const crashFile = () => {
  if (Platform.OS === 'web') return null;
  try {
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    return new File(Paths.document, FILE_NAME);
  } catch {
    return null;
  }
};

let installed = false;
/** Errores fatales de JavaScript: se guardan antes de que la app se cierre. */
export const installJsCrashHandler = () => {
  if (installed || Platform.OS === 'web') return;
  installed = true;
  const EU = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (!EU) return;
  const prev = EU.getGlobalHandler();
  EU.setGlobalHandler((error, isFatal) => {
    if (isFatal) {
      try {
        const e = error as { message?: string; stack?: string };
        const f = crashFile();
        f?.write(`js-fatal\n${e?.message ?? String(error)}\n${(e?.stack ?? '').slice(0, 6000)}`);
      } catch {
        // nada
      }
    }
    prev(error, isFatal);
  });
};

/** Si la última vez la app se cerró por un error, lo envía al servidor (una sola vez). */
export const reportPendingCrash = async (): Promise<void> => {
  if (!supabase) return;
  const f = crashFile();
  if (!f || !f.exists) return;
  try {
    const text = f.textSync().slice(0, 8000);
    if (text) {
      const { error } = await supabase.from('app_crash_reports').insert({ report: text, platform: Platform.OS });
      if (error) return;
    }
    f.delete();
  } catch {
    // Se intenta de nuevo la próxima vez.
  }
};
