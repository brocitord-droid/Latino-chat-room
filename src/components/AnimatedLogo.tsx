import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

/** Logo redondo de la app con animación suave: anillo dorado que gira despacio y un leve "respirar". */
export const AnimatedLogo = ({ size = 58 }: { size?: number }) => {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [spin, pulse]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const glow = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] });
  const ring = size + 8;

  return (
    <View style={{ width: ring + 8, height: ring + 8, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel="Latino Live Chat Voz">
      <Animated.View style={[styles.glow, { width: ring + 8, height: ring + 8, borderRadius: (ring + 8) / 2, opacity: glow }]} />
      <Animated.View style={{ position: 'absolute', width: ring, height: ring, borderRadius: ring / 2, overflow: 'hidden', transform: [{ rotate }] }}>
        <LinearGradient colors={[colors.gold, '#D946EF', '#7C3AED', colors.goldLight, colors.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View style={{ transform: [{ scale }] }}>
        <Image source={require('../../assets/logo-256.webp')} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: '#1a0a2e' }} />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  glow: { position: 'absolute', backgroundColor: colors.gold, shadowColor: colors.gold, shadowOpacity: 1, shadowRadius: 12, elevation: 8 },
});
