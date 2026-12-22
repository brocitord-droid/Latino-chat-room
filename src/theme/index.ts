import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import { colors, gradients } from './colors';

export { colors, gradients };

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typography: Record<'h1' | 'h2' | 'h3' | 'body' | 'bodyBold' | 'caption' | 'tiny', TextStyle> = {
  h1: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
  h2: { fontSize: 22, fontWeight: '800', color: colors.text },
  h3: { fontSize: 17, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, fontWeight: '400', color: colors.text },
  bodyBold: { fontSize: 15, fontWeight: '700', color: colors.text },
  caption: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  tiny: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
};

export const shadows: Record<'glow' | 'goldGlow' | 'card', ViewStyle> = {
  glow: Platform.select<ViewStyle>({
    ios: { shadowColor: colors.purple, shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
    default: { elevation: 8 },
  }),
  goldGlow: Platform.select<ViewStyle>({
    ios: { shadowColor: colors.gold, shadowOpacity: 0.7, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
    default: { elevation: 10 },
  }),
  card: Platform.select<ViewStyle>({
    ios: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
    default: { elevation: 4 },
  }),
};

/** Estilos base de glassmorphism reutilizables. */
export const glass = StyleSheet.create({
  card: {
    backgroundColor: colors.glass,
    borderColor: colors.glassBorder,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  gold: {
    backgroundColor: 'rgba(245,197,66,0.08)',
    borderColor: colors.glassGoldBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  pill: {
    backgroundColor: colors.glassStrong,
    borderColor: colors.glassBorder,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
});

export const theme = { colors, gradients, spacing, radius, typography, shadows, glass };
export type Theme = typeof theme;

export { THEME_MODE, setThemeMode, type ThemeMode } from './mode';
export { ForceDarkPalette, useIsDark, usePalette } from './palette';
