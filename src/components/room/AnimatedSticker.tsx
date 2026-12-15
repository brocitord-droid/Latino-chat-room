import { useAudioPlayer } from 'expo-audio';
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';

import type { Sticker } from '@/constants/catalog';

/**
 * Pegatina de asiento. Las de dragón son animaciones con fondo 100 % transparente (WebP animado)
 * y suenan una vez al aparecer. Se ven de cuerpo entero sobre el asiento.
 */
export const AnimatedSticker = ({ sticker, size }: { sticker: Sticker; size: number }) => {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.1, useNativeDriver: true, friction: 5 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
    ]).start();
  }, [scale]);

  if (!sticker.animation) {
    return <Animated.Text style={[styles.emoji, { transform: [{ scale }] }]}>{sticker.emoji}</Animated.Text>;
  }
  // Figura completa (9:16), un poco más grande que el asiento y centrada sobre él.
  const h = Math.round(size * 1.75);
  const w = Math.round((h * 9) / 16);
  // La foto del asiento mide size + 14 (con su aro): centramos la pegatina exactamente sobre ella.
  const box = size + 14;
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { width: w, height: h, left: (box - w) / 2, top: (box - h) / 2, transform: [{ scale }] }]}>
      <Image source={sticker.animation} style={{ width: w, height: h }} contentFit="contain" autoplay cachePolicy="memory" />
      {sticker.sound ? <StickerSound source={sticker.sound} /> : null}
    </Animated.View>
  );
};

/** Suena una vez al aparecer la pegatina. */
const StickerSound = ({ source }: { source: number }) => {
  const player = useAudioPlayer(source);
  useEffect(() => {
    try {
      player.volume = 1;
      player.play();
    } catch {
      // sin sonido (por ejemplo, el navegador lo bloquea sin un toque)
    }
  }, [player]);
  return null;
};

/** Vista previa en el selector (imagen fija, fondo transparente). */
export const StickerThumb = ({ sticker, size }: { sticker: Sticker; size: number }) =>
  sticker.poster ? (
    <Image source={sticker.poster} style={{ width: ((size * 9) / 16) * 1.25, height: size * 1.25 }} contentFit="contain" />
  ) : (
    <Text style={{ fontSize: size * 0.6 }}>{sticker.emoji}</Text>
  );

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 50, elevation: 12 },
  emoji: { position: 'absolute', alignSelf: 'center', top: '20%', fontSize: 30 },
});
