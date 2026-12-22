import { Platform } from 'react-native';

/** Modo de color de la app. Se lee al arrancar (de forma síncrona) para armar los estilos con la paleta correcta. */
export type ThemeMode = 'dark' | 'light';
const FILE = 'theme-mode.txt';

const themeFile = () => {
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(Paths.document, FILE);
};

const readMode = (): ThemeMode => {
  try {
    if (Platform.OS === 'web') return (globalThis as { localStorage?: Storage }).localStorage?.getItem('lcr-theme') === 'light' ? 'light' : 'dark';
    const f = themeFile();
    return f.exists && f.textSync().trim() === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

export const THEME_MODE: ThemeMode = readMode();

/** Guarda el modo y reinicia la app para aplicarlo en todas las pantallas. */
export const setThemeMode = async (mode: ThemeMode): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      (globalThis as { localStorage?: Storage }).localStorage?.setItem('lcr-theme', mode);
      (globalThis as { location?: Location }).location?.reload();
      return;
    }
    const f = themeFile();
    if (!f.exists) f.create();
    f.write(mode);
  } catch {
    return;
  }
  const { reloadAppAsync } = require('expo') as { reloadAppAsync: (reason?: string) => Promise<void> };
  await reloadAppAsync('theme');
};
