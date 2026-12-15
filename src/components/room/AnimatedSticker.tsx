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
  const box = Math.round(size * 1.18);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.circle, { width: box, height: box, borderRadius: box / 2, marginLeft: -box / 2, marginTop: -box / 2, transform: [{ scale }] }]}
    >
      {sticker.poster ? <Image source={sticker.poster} style={StyleSheet.absoluteFill} /> : null}
      <StickerVideo source={sticker.video} size={box} />
    </Animated.View>
  );
};

const StickerVideo = ({ source, size }: { source: number; size: number }) => {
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
  return <VideoView player={player} style={{ width: size, height: size }} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} />;
};

/** Vista previa en el selector (imagen fija). */
export const StickerThumb = ({ sticker, size }: { sticker: Sticker; size: number }) =>
  sticker.poster ? (
    <Animated.Image source={sticker.poster} style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <Text style={{ fontSize: size * 0.6 }}>{sticker.emoji}</Text>
  );

const styles = StyleSheet.create({
  circle: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    overflow: 'hidden',
    backgroundColor: '#0B0B0B',
    borderWidth: 2,
    borderColor: '#F5C542',
    zIndex: 5,
  },
  emoji: { position: 'absolute', alignSelf: 'center', top: '20%', fontSize: 30 },
});
