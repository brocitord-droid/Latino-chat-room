import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import type { IconName } from './Button';

/** Paletas para iconos "glassy pro": vidrio de color con brillo superior. */
export const GLASS_TONES = {
  gold: ['#FFE08A', '#F5B83A', '#B9781A'],
  purple: ['#D9B8FF', '#9B5CF6', '#5B2BB5'],
  pink: ['#FFB3D9', '#F0479A', '#A0175F'],
  blue: ['#A9E2FF', '#3BA3F5', '#1E5BB8'],
  green: ['#B6F5C8', '#34C474', '#16804A'],
  orange: ['#FFD0A1', '#FF8A3D', '#C2471A'],
  red: ['#FFB0B0', '#EF4444', '#9B1C1C'],
  teal: ['#B0F5EE', '#22C1B4', '#0E7A72'],
  slate: ['#E2E2F0', '#8A8AA8', '#4A4A66'],
} as const;
export type GlassTone = keyof typeof GLASS_TONES;

export const GlassIcon = ({ icon, tone = 'gold', size = 56, dim }: { icon: IconName; tone?: GlassTone; size?: number; dim?: boolean }) => {
  const [light, mid, dark] = GLASS_TONES[tone];
  const r = size * 0.32;
  return (
    <View style={[styles.shadow, { width: size, height: size, borderRadius: r, shadowColor: mid, opacity: dim ? 0.55 : 1 }]}>
      <LinearGradient colors={[light, mid, dark]} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: r }]} />
      {/* Capa de vidrio y brillo superior */}
      <LinearGradient
        colors={['rgba(255,255,255,0.65)', 'rgba(255,255,255,0.08)']}
        style={{ position: 'absolute', left: 3, right: 3, top: 2, height: size * 0.48, borderTopLeftRadius: r - 2, borderTopRightRadius: r - 2, borderBottomLeftRadius: size * 0.5, borderBottomRightRadius: size * 0.5 }}
      />
      <View style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: 1.2, borderColor: 'rgba(255,255,255,0.55)' }]} />
      <Ionicons name={icon} size={size * 0.46} color="#fff" style={styles.glyph} />
    </View>
  );
};

const styles = StyleSheet.create({
  shadow: { alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.55, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  glyph: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
});
