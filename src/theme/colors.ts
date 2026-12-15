export const colors = {
  background: '#0B0614',
  backgroundAlt: '#130A22',
  surface: '#1A1030',
  surfaceRaised: '#24163F',
  glass: 'rgba(255,255,255,0.07)',
  glassStrong: 'rgba(255,255,255,0.12)',
  glassBorder: 'rgba(255,255,255,0.14)',
  glassGoldBorder: 'rgba(245,197,66,0.45)',

  gold: '#F5C542',
  goldLight: '#FFE08A',
  goldDark: '#B8860B',
  purple: '#8B5CF6',
  purpleLight: '#C4B5FD',
  purpleDark: '#5B21B6',
  magenta: '#D946EF',

  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.72)',
  textMuted: 'rgba(255,255,255,0.48)',

  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  info: '#38BDF8',

  speaking: '#F5C542',
  overlay: 'rgba(5,2,12,0.72)',
  transparent: 'transparent',
} as const;

export const gradients = {
  gold: ['#FFE08A', '#F5C542', '#B8860B'] as const,
  purple: ['#C084FC', '#8B5CF6', '#5B21B6'] as const,
  royal: ['#8B5CF6', '#D946EF', '#F5C542'] as const,
  background: ['#1A0B33', '#0B0614', '#05020C'] as const,
  card: ['rgba(139,92,246,0.22)', 'rgba(245,197,66,0.08)'] as const,
  pkUs: ['#8B5CF6', '#5B21B6'] as const,
  pkThem: ['#F43F5E', '#BE123C'] as const,
  live: ['#F43F5E', '#D946EF'] as const,
};

export type ColorName = keyof typeof colors;
