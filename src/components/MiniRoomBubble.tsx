import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { requestLeaveMiniRoom, setMiniRoom, useMiniRoom } from '@/store/miniRoom';
import { colors } from '@/theme/dark';

/** Cuadrito flotante de la sala minimizada: se puede arrastrar, tocar para volver o cerrar para salir. */
export const MiniRoomBubble = () => {
  const mini = useMiniRoom();
  const pathname = usePathname();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const W = 118;
  const H = 150;
  const pos = useRef(new Animated.ValueXY({ x: width - W - 12, y: height - H - 150 })).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
      onPanResponderGrant: () => {
        pos.extractOffset();
      },
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: () => {
        pos.flattenOffset();
        // Se pega al borde más cercano.
        const x = (pos.x as unknown as { _value: number })._value;
        const y = (pos.y as unknown as { _value: number })._value;
        Animated.spring(pos, {
          toValue: {
            x: x + W / 2 < width / 2 ? 12 : width - W - 12,
            y: Math.min(Math.max(y, insets.top + 10), height - H - insets.bottom - 90),
          },
          useNativeDriver: false,
        }).start();
      },
    }),
  ).current;

  if (!mini || pathname.startsWith('/room/')) return null;

  const open = () => {
    const id = mini.id;
    setMiniRoom(null);
    try {
      router.dismissTo(`/room/${id}`);
    } catch {
      router.navigate(`/room/${id}`);
    }
  };

  return (
    <Animated.View style={[styles.wrap, { width: W, height: H, transform: pos.getTranslateTransform() }]} {...pan.panHandlers}>
      <Pressable onPress={open} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={`Volver a la sala ${mini.title}`}>
        <Image source={{ uri: mini.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={styles.shade} />
        <View style={styles.live}>
          <Animated.View style={[styles.dot, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }]} />
          <Text style={styles.liveText}>{mini.seated ? 'EN ASIENTO' : 'ESCUCHANDO'}</Text>
        </View>
        <View style={styles.center}>
          <Ionicons name="volume-high" size={26} color="#fff" />
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {mini.title}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => {
          const id = mini.id;
          setMiniRoom(null);
          requestLeaveMiniRoom(id);
        }}
        hitSlop={8}
        style={styles.close}
        accessibilityRole="button"
        accessibilityLabel="Salir de la sala"
      >
        <Ionicons name="close" size={16} color="#fff" />
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: '#1A0B33',
    zIndex: 9999,
    elevation: 20,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
  },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,4,24,0.45)' },
  live: { position: 'absolute', top: 6, left: 6, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.55)' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  liveText: { color: '#fff', fontSize: 8.5, fontWeight: '900' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  title: { position: 'absolute', left: 8, right: 8, bottom: 8, color: '#fff', fontWeight: '800', fontSize: 12, textShadowColor: '#000', textShadowRadius: 3 },
  close: { position: 'absolute', top: 5, right: 5, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
});
