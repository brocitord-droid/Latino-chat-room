import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { TEXTURES } from '@/constants/textures';
import { radius, usePalette, useIsDark } from '@/theme';

interface GlassViewProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  variant?: 'default' | 'gold' | 'purple' | 'gray';
  padded?: boolean;
  /** Cristal más transparente (se ve el fondo detrás), también en Android. */
  translucent?: boolean;
  /** Desenfoque real del fondo (iOS y web). En Android, cristal tintado casi opaco para que se lea bien. */
  blur?: boolean;
}

/** Contenedor glassmorphism: desenfoque + tinte degradado + borde translúcido. */
export const GlassView = ({ children, style, intensity = 30, variant = 'default', padded = false, translucent = false, blur = false }: GlassViewProps) => {
  const colors = usePalette();
  const dark = useIsDark();
  const tint =
    !dark
      ? variant === 'gold'
        ? (['rgba(245,197,66,0.22)', 'rgba(255,255,255,0.4)'] as const)
        : (['rgba(196,181,253,0.35)', 'rgba(255,255,255,0.45)'] as const)
      :
    variant === 'gold'
      ? (['rgba(245,197,66,0.16)', 'rgba(245,197,66,0.03)'] as const)
      : variant === 'gray'
        ? (['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.04)'] as const)
      : variant === 'purple'
        ? (['rgba(139,92,246,0.24)', 'rgba(139,92,246,0.05)'] as const)
        : (['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.03)'] as const);

  return (
    <View
      style={[
        styles.base,
        { borderColor: variant === 'gold' ? colors.glassGoldBorder : colors.glassBorder },
        padded && styles.padded,
        style,
      ]}
    >
      {Platform.OS === 'ios' || (blur && Platform.OS === 'web') ? (
        <BlurView intensity={intensity} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, !dark ? (blur || !translucent ? styles.lightSolid : styles.lightSoft) : variant === 'gray' ? styles.androidGray : blur ? styles.androidBlur : translucent ? styles.androidSoft : styles.androidFallback]} />
      )}
      <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* Textura: grano fino + brillo superior + filo de luz, como cristal real. */}
      {dark ? <Image source={TEXTURES.grain} resizeMode="repeat" style={[StyleSheet.absoluteFill, styles.grain]} /> : null}
      <LinearGradient colors={['rgba(255,255,255,0.09)', 'rgba(255,255,255,0)']} style={styles.sheen} pointerEvents="none" />
      <View style={styles.edge} pointerEvents="none" />
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  padded: {
    padding: 14,
  },
  grain: { opacity: 0.55, width: '100%', height: '100%' },
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '45%' },
  edge: { position: 'absolute', left: 12, right: 12, top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.22)' },
  lightSolid: { backgroundColor: 'rgba(250,247,255,0.9)' },
  lightSoft: { backgroundColor: 'rgba(255,255,255,0.55)' },
  androidGray: { backgroundColor: 'rgba(44,44,52,0.95)' },
  androidBlur: { backgroundColor: 'rgba(36,20,66,0.84)' },
  androidSoft: { backgroundColor: 'rgba(30,18,56,0.42)' },
  androidFallback: {
    backgroundColor: 'rgba(26,16,48,0.93)',
  },
});
