import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReduceMotion } from '@/components/ui';

const RAINBOW = ['#FF2D55', '#FF9500', '#FFD60A', '#34C759', '#00C7FF', '#5856D6', '#AF52DE', '#FF2D55'] as const;

/**
 * Luz RGB detrás de la pantalla (como una tira LED): un degradado arcoíris que gira suave y sin parar.
 * Se dibuja en dos capas: un borde brillante pegado a la tele y un halo más suave por fuera.
 */
export const RgbGlow = ({ on, width, height, radius = 10, children }: { on: boolean; width: number; height: number; radius?: number; children: ReactNode }) => {
  const spin = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    if (!on || reduce) return undefined;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [on, reduce, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const big = Math.ceil(Math.hypot(width, height)) + 80;

  const layer = (pad: number, opacity: number) => (
    <View
      pointerEvents="none"
      style={[styles.layer, { left: -pad, top: -pad, width: width + pad * 2, height: height + pad * 2, borderRadius: radius + pad, opacity }]}
    >
      <Animated.View style={{ position: 'absolute', width: big, height: big, left: (width + pad * 2 - big) / 2, top: (height + pad * 2 - big) / 2, transform: [{ rotate }] }}>
        <LinearGradient colors={RAINBOW} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );

  return (
    <View style={{ width, height }}>
      {on ? (
        <>
          {layer(22, 0.18)}
          {layer(14, 0.3)}
          {layer(7, 0.55)}
          {layer(3, 0.95)}
        </>
      ) : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  layer: { position: 'absolute', overflow: 'hidden' },
});
