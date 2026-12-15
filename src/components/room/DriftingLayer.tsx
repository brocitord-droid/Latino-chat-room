import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, type ImageSourcePropType } from 'react-native';

import { useReduceMotion } from '@/components/ui';

/** Capa de luces (bokeh) que sube muy despacio detrás de la sala. Se queda quieta si el sistema pide menos movimiento. */
export const DriftingLayer = ({ source, opacity = 0.6 }: { source: ImageSourcePropType; opacity?: number }) => {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 14000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 14000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, t]);

  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, -36] });
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1.1] });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateY }, { scale }] }]}>
      <Image source={source} style={styles.fill} resizeMode="cover" />
    </Animated.View>
  );
};

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
