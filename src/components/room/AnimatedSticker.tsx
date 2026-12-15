import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef } from 'react';
import { Animated, Image, Platform, StyleSheet, Text } from 'react-native';

import type { Sticker } from '@/constants/catalog';

/**
 * Pegatina de asiento. Las animadas (dragones) se reproducen una vez con sonido, en un círculo sobre la foto del asiento.
 * Las de emoji (si las hubiera) aparecen con un rebote.
 */
export const AnimatedSticker = ({ sticker, size }: { sticker: Sticker; size: number }) => {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.12, useNativeDriver: true, friction: 5 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
    ]).start();
  }, [scale]);

  if (!sticker.video) {
    return <Animated.Text style={[styles.emoji, { transform: [{ scale }] }]}>{sticker.emoji}</Animated.Text>;
  }
  // Figura completa (9:16): empieza en el asiento y baja, para no salirse por arriba de la pantalla.
  const h = Math.round(size * 2.3);
  const w = Math.round((h * 9) / 16);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.card, { width: w, height: h, marginLeft: -w / 2, marginTop: -size * 0.62, transform: [{ scale }] }]}
    >
      {sticker.poster ? <Image source={sticker.poster} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
      <StickerVideo source={sticker.video} width={w} height={h} />
    </Animated.View>
  );
};

const StickerVideo = ({ source, width, height }: { source: number; width: number; height: number }) => {
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.muted = false;
    p.volume = 1;
    try {
      p.play();
    } catch {
      // En la web el navegador puede bloquear el sonido sin un toque: se reproduce en silencio.
      if (Platform.OS === 'web') {
        p.muted = true;
        p.play();
      }
    }
  });
  return <VideoView player={player} style={{ position: 'absolute', left: 0, top: 0, width, height }} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} />;
};

/** Vista previa en el selector (imagen fija). */
export const StickerThumb = ({ sticker, size }: { sticker: Sticker; size: number }) =>
  sticker.poster ? (
    <Animated.Image source={sticker.poster} style={{ width: (size * 9) / 16 * 1.25, height: size * 1.25, borderRadius: 10 }} />
  ) : (
    <Text style={{ fontSize: size * 0.6 }}>{sticker.emoji}</Text>
  );

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#0B0B0B',
    borderWidth: 1.5,
    borderColor: 'rgba(245,197,66,0.9)',
    zIndex: 50,
    elevation: 12,
  },
  emoji: { position: 'absolute', alignSelf: 'center', top: '20%', fontSize: 30 },
});
