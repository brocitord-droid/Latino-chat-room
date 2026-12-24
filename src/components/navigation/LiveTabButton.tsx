import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Botón central para iniciar un LIVE: círculo morado-magenta con "+" blanco,
 * aro de neón brillante y un halo suave que late.
 */
export const LiveTabButton = ({ focused }: { focused?: boolean }) => {
  const beat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(500),
      ]),
    );
    b.start();
    return () => b.stop();
  }, [beat]);

  const scale = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.28] });
  const opacity = beat.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.halo, { opacity, transform: [{ scale }] }]} />
      <View style={[styles.ring, focused && styles.ringFocused]}>
        <LinearGradient colors={['#F0ABFC', '#C026D3', '#6B21A8']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.core}>
          <LinearGradient colors={['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.6 }} style={styles.shine} />
          <Ionicons name="add" size={36} color="#fff" style={styles.plus} />
        </LinearGradient>
      </View>
    </View>
  );
};

const SIZE = 66;
const styles = StyleSheet.create({
  wrap: { width: 80, height: 80, marginTop: -30, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: '#D946EF' },
  ring: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    padding: 5,
    backgroundColor: 'rgba(46,16,101,0.9)',
    borderWidth: 2.5,
    borderColor: '#D946EF',
    shadowColor: '#D946EF',
    shadowOpacity: 0.9,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 14,
  },
  ringFocused: { borderColor: '#F5D0FE' },
  core: { flex: 1, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  shine: { position: 'absolute', top: 0, left: 4, right: 4, height: '55%', borderTopLeftRadius: 40, borderTopRightRadius: 40 },
  plus: { textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
});
