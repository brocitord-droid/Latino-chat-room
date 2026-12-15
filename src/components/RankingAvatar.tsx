import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';

/**
 * Marcos animados de ranking (Top 1/2/3), convertidos desde los SVGA originales
 * con tools/render.py a WebP animado (expo-image los reproduce en iOS, Android y web).
 */
export const RANKING_FRAMES: Record<1 | 2 | 3, number> = {
  1: require('../../assets/frames/ranking-top1.webp'),
  2: require('../../assets/frames/ranking-top2.webp'),
  3: require('../../assets/frames/ranking-top3.webp'),
};

// Posición del hueco del avatar dentro del marco (medida sobre el SVGA de 450×450).
const HOLE = { cx: 0.5, cy: 0.475, d: 0.42 };

interface RankingAvatarProps {
  uri: string;
  rank: number;
  /** Tamaño total del marco (el avatar ocupa ~42% de este tamaño). */
  size: number;
  style?: StyleProp<ViewStyle>;
}

/** Avatar con el marco animado de corona para los puestos 1, 2 y 3 del ranking. */
export const RankingAvatar = ({ uri, rank, size, style }: RankingAvatarProps) => {
  const frame = rank === 1 || rank === 2 || rank === 3 ? RANKING_FRAMES[rank] : null;
  const d = size * HOLE.d;

  if (!frame) {
    return (
      <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
        <Image source={{ uri }} style={{ width: size * 0.8, height: size * 0.8, borderRadius: size * 0.4 }} contentFit="cover" />
      </View>
    );
  }

  return (
    <View style={[{ width: size, height: size }, style]}>
      <Image
        source={{ uri }}
        contentFit="cover"
        style={[
          styles.avatar,
          { width: d, height: d, borderRadius: d / 2, left: size * HOLE.cx - d / 2, top: size * HOLE.cy - d / 2 },
        ]}
      />
      <Image source={frame} style={StyleSheet.absoluteFill} contentFit="contain" autoplay accessibilityLabel={`Top ${rank}`} />
    </View>
  );
};

const styles = StyleSheet.create({
  avatar: { position: 'absolute', backgroundColor: colors.surfaceRaised },
});
