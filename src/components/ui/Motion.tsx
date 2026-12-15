import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, radius } from '@/theme';

// ======================== Reducir movimiento ========================

let reduceMotionCache = false;
void AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    reduceMotionCache = v;
  })
  .catch(() => undefined);

/** Respeta el ajuste del sistema "Reducir movimiento": sin animaciones decorativas. */
export const useReduceMotion = (): boolean => {
  const [reduce, setReduce] = useState(reduceMotionCache);
  useEffect(() => {
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
      reduceMotionCache = v;
      setReduce(v);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
    return () => sub.remove();
  }, []);
  return reduce;
};

// ======================== Háptica ========================

export const tapFeedback = (kind: 'light' | 'medium' | 'select' = 'light'): void => {
  if (Platform.OS === 'web') return;
  if (kind === 'select') void Haptics.selectionAsync().catch(() => undefined);
  else void Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
};

// ======================== Pulsación con rebote ========================

interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Escala al presionar (0.96 por defecto). */
  scaleTo?: number;
  haptic?: 'light' | 'medium' | 'select' | false;
}

/** Botón que se hunde un poco al tocar y vibra suavemente (respuesta táctil inmediata). */
export const PressableScale = ({ children, style, scaleTo = 0.96, haptic = 'light', onPressIn, onPressOut, onPress, disabled, ...rest }: PressableScaleProps) => {
  const scale = useRef(new Animated.Value(1)).current;
  const reduce = useReduceMotion();
  const animate = (to: number) => {
    if (reduce) return;
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: to === 1 ? 8 : 0 }).start();
  };
  // Un ancho en % debe aplicarse al Pressable exterior (si no, en Android el hijo se encoge y el texto queda vertical).
  const flat = (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
  const pct = typeof flat.width === 'string' && flat.width.endsWith('%');
  const outer = pct ? { width: flat.width as `${number}%`, alignSelf: flat.alignSelf as never } : undefined;
  const inner = pct ? [style, { width: '100%' as const }] : style;
  return (
    <Pressable
      {...rest}
      style={outer}
      disabled={disabled}
      onPressIn={(e) => {
        animate(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animate(1);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) tapFeedback(haptic);
        onPress?.(e);
      }}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }, disabled && styles.disabled]}>{children}</Animated.View>
    </Pressable>
  );
};

// ======================== Aparición escalonada ========================

/** Aparece con fundido y un pequeño desplazamiento. `index` escalona listas (máx. ~10 elementos). */
export const FadeIn = ({ children, index = 0, style, from = 14 }: { children: ReactNode; index?: number; style?: StyleProp<ViewStyle>; from?: number }) => {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      t.setValue(1);
      return;
    }
    Animated.timing(t, {
      toValue: 1,
      duration: 380,
      delay: Math.min(index, 10) * 55,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [t, index, reduce]);
  return (
    <Animated.View style={[style, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
};

// ======================== Esqueletos de carga ========================

/** Bloque gris con brillo que recorre (shimmer) mientras se cargan los datos. */
export const Skeleton = ({ width, height, radius: r = 12, style }: { width: number | `${number}%`; height: number; radius?: number; style?: StyleProp<ViewStyle> }) => {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t, reduce]);
  return (
    <View style={[{ width, height, borderRadius: r, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' }, style]}>
      {!reduce ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-220, 420] }) }] }]}>
          <LinearGradient colors={['transparent', 'rgba(255,255,255,0.10)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.shimmer} />
        </Animated.View>
      ) : null}
    </View>
  );
};

/** Esqueleto de una fila de lista (avatar + dos líneas). */
export const SkeletonRow = () => (
  <View style={styles.row}>
    <Skeleton width={46} height={46} radius={23} />
    <View style={{ flex: 1, gap: 8 }}>
      <Skeleton width="55%" height={13} />
      <Skeleton width="35%" height={11} />
    </View>
  </View>
);

export const SkeletonList = ({ rows = 6 }: { rows?: number }) => (
  <View style={{ gap: 6 }}>
    {Array.from({ length: rows }, (_, i) => (
      <SkeletonRow key={i} />
    ))}
  </View>
);

// ======================== Brillo pulsante ========================

/** Halo que late detrás de un elemento importante (p. ej. botón de regalos o LIVE). */
export const PulseRing = ({ size, color = colors.magenta }: { size: number; color?: string }) => {
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t, reduce]);
  if (reduce) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pulse,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
          opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
        },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  disabled: { opacity: 0.5 },
  shimmer: { width: 220, height: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 4, borderRadius: radius.md },
  pulse: { position: 'absolute', borderWidth: 2 },
});
