import { useAudioPlayer } from 'expo-audio';
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';

import type { Sticker } from '@/constants/catalog';
import { Glyph } from '@/components/ui/Glyph';

/**
 * Pegatina de asiento. Las de dragón son animaciones con fondo 100 % transparente (WebP animado)
 * y suenan una vez al aparecer. Se ven de cuerpo entero sobre el asiento.
 */
export const AnimatedSticker = ({ sticker, size, frame }: { sticker: Sticker; size: number; frame?: { w: number; h: number } }) => {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.1, useNativeDriver: true, friction: 5 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
    ]).start();
  }, [scale]);

  if (!sticker.animation) {
    return (
      <Animated.View style={{ transform: [{ scale }] }}>
        <Glyph e={sticker.emoji} style={styles.emoji} />
      </Animated.View>
    );
  }
  // Figura completa (9:16), un poco más grande que el asiento y centrada sobre él.
  // En multi-cámara la pegatina se centra en el recuadro de la cámara; en audio, sobre la foto del asiento (size + 14 con su aro).
  let h = Math.round(size * 1.75);
  let w = Math.round((h * 9) / 16);
  if (frame) {
    h = Math.round(Math.min(frame.h * 0.92, ((frame.w * 0.95) * 16) / 9));
    w = Math.round((h * 9) / 16);
  }
  const boxW = frame ? frame.w : size + 14;
  const boxH = frame ? frame.h : size + 14;
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { width: w, height: h, left: (boxW - w) / 2, top: (boxH - h) / 2, transform: [{ scale }] }]}>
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
    <Image source={sticker.poster} recyclingKey={sticker.id} cachePolicy="memory" style={{ width: ((size * 9) / 16) * 1.25, height: size * 1.25 }} contentFit="contain" />
  ) : (
    <Glyph e={sticker.emoji} style={{ fontSize: size * 0.6 }} />
  );

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 50, elevation: 12 },
  emoji: { position: 'absolute', alignSelf: 'center', top: '20%', fontSize: 30 },
});
