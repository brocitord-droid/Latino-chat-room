import { Image, Text, type ImageStyle, type StyleProp } from 'react-native';

import { giftImage } from '@/constants/giftImages';
import type { Gift } from '@/types';

/** Muestra la imagen 3D del regalo si existe; si no, su emoji. */
export const GiftIcon = ({ gift, size, style }: { gift: Pick<Gift, 'id' | 'emoji'>; size: number; style?: StyleProp<ImageStyle> }) => {
  const source = giftImage(gift.id);
  if (source) {
    return <Image source={source} style={[{ width: size, height: size }, style]} resizeMode="contain" accessibilityIgnoresInvertColors />;
  }
  return <Text style={{ fontSize: size * 0.82, lineHeight: size, textAlign: 'center' }}>{gift.emoji}</Text>;
};
