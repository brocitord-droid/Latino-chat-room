import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

/**
 * Botón central para iniciar un LIVE: anillo de colores que gira, centro de cristal
 * rojo-magenta con cámara, brillo y etiqueta "LIVE" con punto rojo que late.
 */
export const LiveTabButton = ({ focused }: { focused?: boolean }) => {
  const spin = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const s = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 1, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0, duration: 650, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]),
    );
    s.start();
    b.start();
    return () => {
      s.stop();
      b.stop();
    };
  }, [spin, beat]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const halo = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const haloOpacity = beat.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });
  const dot = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] });

  return (
    <View style={styles.wrap} pointerEvents="none">
      {/* Halo que late. */}
      <Animated.View style={[styles.halo, { opacity: haloOpacity, transform: [{ scale: halo }] }]} />

      {/* Anillo de colores girando. */}
      <View style={styles.ring}>
        <Animated.View style={[styles.spinner, { transform: [{ rotate }] }]}>
          <LinearGradient
            colors={['#FFD86B', '#FF3D7F', '#A855F7', '#22D3EE', '#FFD86B']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        {/* Centro de cristal. */}
        <LinearGradient colors={['#FF5A7A', '#E01E8C', '#7C1FD1']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[styles.core, focused && styles.coreFocused]}>
          <LinearGradient colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.6 }} style={styles.shine} />
          <Ionicons name="videocam" size={27} color="#fff" style={styles.icon} />
          <Ionicons name="sparkles" size={11} color="#FFE7A0" style={styles.sparkle} />
        </LinearGradient>
      </View>

      {/* Etiqueta LIVE. */}
      <LinearGradient colors={['#FF4D4D', '#D90452']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.badge}>
        <Animated.View style={[styles.dot, { opacity: dot }]} />
        <Text style={styles.badgeText}>LIVE</Text>
      </LinearGradient>
    </View>
  );
};

const SIZE = 64;
const styles = StyleSheet.create({
  wrap: { width: 80, height: 84, marginTop: -26, alignItems: 'center' },
  halo: { position: 'absolute', top: 0, width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: '#FF3D7F' },
  ring: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF2E88',
    shadowOpacity: 0.75,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 12,
  },
  spinner: { position: 'absolute', width: SIZE * 1.5, height: SIZE * 1.5 },
  core: {
    width: SIZE - 8,
    height: SIZE - 8,
    borderRadius: (SIZE - 8) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  coreFocused: { borderColor: '#FFE7A0', borderWidth: 2 },
  shine: { position: 'absolute', top: 0, left: 6, right: 6, height: '55%', borderTopLeftRadius: 40, borderTopRightRadius: 40 },
  icon: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  sparkle: { position: 'absolute', top: 10, right: 12 },
  badge: {
    marginTop: -11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    elevation: 13,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
});
