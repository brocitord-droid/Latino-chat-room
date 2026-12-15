import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

export const MAX_COVERS = 3;

/**
 * Cabecera de perfil a pantalla completa: las fotos de portada (hasta 3, deslizables) ocupan todo el fondo
 * y encima van la foto de perfil, el nombre y las insignias, fundiéndose con el fondo de la app.
 * Se usa dentro de <Screen scroll edges={[]}> (sin cabecera), por eso compensa el padding del scroll.
 */
export const ProfileHero = ({
  urls,
  editable,
  busy,
  onAdd,
  onRemove,
  left,
  right,
  children,
}: {
  urls: string[];
  editable?: boolean;
  busy?: boolean;
  onAdd?: () => void;
  onRemove?: (index: number) => void;
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) => {
  const { width: winW } = useWindowDimensions();
  const [width, setWidth] = useState(winW);
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const [height, setHeight] = useState(420);
  const has = urls.length > 0;
  const current = Math.min(page, Math.max(0, urls.length - 1));

  return (
    <View style={[styles.hero, { minHeight: has ? 430 : undefined }]} onLayout={(e) => { setHeight(e.nativeEvent.layout.height); setWidth(e.nativeEvent.layout.width); }}>
      {has ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
          onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          scrollEventThrottle={64}
        >
          {urls.map((u, i) => (
            <Image key={u + i} source={{ uri: u }} style={{ width, height }} contentFit="cover" transition={250} accessibilityLabel={`Foto de portada ${i + 1}`} />
          ))}
        </ScrollView>
      ) : null}
      {has ? (
        <>
          <LinearGradient colors={['rgba(11,6,20,0.55)', 'transparent']} style={[styles.topShade, { height: insets.top + 80 }]} pointerEvents="none" />
          <LinearGradient
            colors={['transparent', 'rgba(11,6,20,0.35)', 'rgba(11,6,20,0.85)', colors.background]}
            locations={[0, 0.35, 0.75, 1]}
            style={styles.bottomShade}
            pointerEvents="none"
          />
          {/* Costura: el color sólido del final se funde con la textura del fondo de la pantalla. */}
          <LinearGradient colors={[colors.background, 'rgba(11,6,20,0)']} style={styles.seam} pointerEvents="none" />
        </>
      ) : null}

      <View style={[styles.bar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <View style={styles.barSide}>
          {left}
          {editable ? (
            <Pressable onPress={onAdd} disabled={busy || urls.length >= MAX_COVERS} style={[styles.pill, urls.length >= MAX_COVERS && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel="Agregar foto de portada">
              <Ionicons name={busy ? 'cloud-upload' : 'images'} size={15} color="#fff" />
              <Text style={styles.pillText}>{busy ? 'Subiendo…' : has ? `${urls.length}/${MAX_COVERS}` : 'Portada'}</Text>
            </Pressable>
          ) : null}
          {editable && has ? (
            <Pressable onPress={() => onRemove?.(current)} style={styles.round} accessibilityRole="button" accessibilityLabel="Quitar esta foto de portada">
              <Ionicons name="trash" size={15} color="#fff" />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.barSide}>{right}</View>
      </View>

      <View style={[styles.content, { paddingTop: has ? Math.max(120, insets.top + 90) : insets.top + 8 }]}>
        {children}
        {urls.length > 1 ? (
          <View style={styles.dots} pointerEvents="none">
            {urls.map((_, i) => (
              <View key={i} style={[styles.dot, i === current && styles.dotOn]} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  hero: { marginHorizontal: -spacing.lg, marginTop: -spacing.lg },
  seam: { position: 'absolute', left: 0, right: 0, bottom: -170, height: 170 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, zIndex: 2 },
  barSide: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.38)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  pillText: { color: '#fff', fontWeight: '800', fontSize: 12.5 },
  round: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.38)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  content: { alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingBottom: 14 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { backgroundColor: colors.gold, width: 18 },
});
