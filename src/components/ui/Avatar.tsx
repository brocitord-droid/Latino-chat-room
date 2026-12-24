import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Image } from 'expo-image';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { FRAMES } from '@/constants/catalog';
import { colors } from '@/theme';
import type { FrameId } from '@/types';
import { Glyph } from './Glyph';

interface AvatarProps {
  uri: string;
  size?: number;
  frameId?: FrameId;
  /** 0..1 — dibuja el anillo luminoso dorado cuando el usuario habla. */
  speakingVolume?: number;
  showCrown?: boolean;
  dimmed?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Avatar con marco degradado, corona opcional y anillo animado de voz. */
export const Avatar = ({ uri, size = 48, frameId = 'none', speakingVolume = 0, showCrown, dimmed, style }: AvatarProps) => {
  const frame = FRAMES.find((f) => f.id === frameId) ?? FRAMES[0];
  const hasFrame = frame.id !== 'none';
  const pulse = useRef(new Animated.Value(0)).current;
  const speaking = speakingVolume > 0.12;

  useEffect(() => {
    Animated.timing(pulse, {
      toValue: speaking ? Math.min(1, 0.4 + speakingVolume) : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [speaking, speakingVolume, pulse]);

  const ringSize = size + 14;
  const framePad = hasFrame ? 3 : 0;

  return (
    <View style={[{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          {
            width: ringSize,
            height: ringSize,
            borderRadius: ringSize / 2,
            opacity: pulse,
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.08] }) }],
          },
        ]}
      />
      <LinearGradient
        colors={hasFrame ? frame.colors : (['transparent', 'transparent'] as const)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: size + framePad * 2, height: size + framePad * 2, borderRadius: (size + framePad * 2) / 2, padding: framePad }}
      >
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceRaised, opacity: dimmed ? 0.4 : 1 }}
          contentFit="cover"
          transition={180}
          cachePolicy="memory-disk"
          recyclingKey={uri}
        />
      </LinearGradient>
      {frame.imageUrl ? (
        <Image
          source={{ uri: frame.imageUrl }}
          style={{ position: 'absolute', width: size * 1.42, height: size * 1.42, left: (size + framePad * 2 - size * 1.42) / 2, top: (size + framePad * 2 - size * 1.42) / 2 }}
          contentFit="contain"
          pointerEvents="none"
        />
      ) : null}
      {showCrown || frame.crown ? (
        <Glyph e="👑" style={[styles.crown, { fontSize: size * 0.34, top: -size * 0.08 }]} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: colors.speaking,
    shadowColor: colors.gold,
    shadowOpacity: 0.9,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  crown: { position: 'absolute', alignSelf: 'center' },
});
