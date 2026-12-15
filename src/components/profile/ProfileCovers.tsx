import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { colors, radius } from '@/theme';

export const MAX_COVERS = 3;

/** Hasta 3 fotos de portada que se deslizan arriba del perfil. */
export const ProfileCovers = ({
  urls,
  editable,
  busy,
  onAdd,
  onRemove,
}: {
  urls: string[];
  editable?: boolean;
  busy?: boolean;
  onAdd?: () => void;
  onRemove?: (index: number) => void;
}) => {
  const { width } = useWindowDimensions();
  const w = width - 32;
  const [page, setPage] = useState(0);
  if (!urls.length && !editable) return null;

  if (!urls.length) {
    return (
      <Pressable onPress={onAdd} style={[styles.empty, { width: w }]} accessibilityRole="button" accessibilityLabel="Agregar foto de portada">
        <Ionicons name="images" size={28} color={colors.goldLight} />
        <Text style={styles.emptyText}>{busy ? 'Subiendo…' : 'Agrega hasta 3 fotos de portada'}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.wrap, { width: w }]}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}
        onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / w))}
        scrollEventThrottle={64}
      >
        {urls.map((u, i) => (
          <Image key={u + i} source={{ uri: u }} style={{ width: w, height: 190 }} contentFit="cover" transition={200} accessibilityLabel={`Foto de portada ${i + 1}`} />
        ))}
      </ScrollView>
      <LinearGradient colors={['transparent', 'rgba(11,6,20,0.7)']} style={styles.fade} pointerEvents="none" />
      <View style={styles.dots} pointerEvents="none">
        {urls.map((_, i) => (
          <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
        ))}
      </View>
      {editable ? (
        <View style={styles.actions}>
          {urls.length < MAX_COVERS ? (
            <Pressable onPress={onAdd} style={styles.btn} accessibilityLabel="Agregar foto de portada">
              <Ionicons name="add" size={18} color="#fff" />
            </Pressable>
          ) : null}
          <Pressable onPress={() => onRemove?.(Math.min(page, urls.length - 1))} style={styles.btn} accessibilityLabel="Quitar esta foto de portada">
            <Ionicons name="trash" size={16} color="#fff" />
          </Pressable>
        </View>
      ) : null}
      {busy ? <Text style={styles.busy}>Subiendo…</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { height: 190, borderRadius: radius.lg, overflow: 'hidden', alignSelf: 'center', backgroundColor: colors.surface },
  empty: { height: 110, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.glassGoldBorder, alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'center' },
  emptyText: { color: colors.goldLight, fontWeight: '700' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 60 },
  dots: { position: 'absolute', bottom: 8, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { backgroundColor: colors.gold, width: 18 },
  actions: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', gap: 6 },
  btn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  busy: { position: 'absolute', top: 12, left: 12, color: '#fff', fontWeight: '800' },
});
