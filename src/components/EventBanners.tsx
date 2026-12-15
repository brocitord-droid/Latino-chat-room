import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { MAX_CONTENT } from '@/components/ui/Screen';
import { colors } from '@/theme';

const BANNERS = [
  { id: 'conectados', source: require('../../assets/banners/conectados.webp'), label: 'Más conectados: premio de 100 dólares' },
  { id: 'evento-pk', source: require('../../assets/banners/evento-pk.webp'), label: 'Evento PK: top 1, 2 y 3 ganan 10K, 15K y 20K diamantes' },
  { id: 'diamantes', source: require('../../assets/banners/diamantes.webp'), label: 'Premio diamantes: evento exclusivo' },
];

/** Carrusel de eventos (animados). Pasa solo cada 5 s y se puede deslizar. */
export const EventBanners = () => {
  const { width } = useWindowDimensions();
  const w = Math.min(width, MAX_CONTENT) - 32;
  const h = Math.round((w * 9) / 16);
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const pageRef = useRef(0);
  const touching = useRef(false);

  useEffect(() => {
    const t = setInterval(() => {
      if (touching.current) return;
      const next = (pageRef.current + 1) % BANNERS.length;
      ref.current?.scrollTo({ x: next * w, animated: true });
      pageRef.current = next;
      setPage(next);
    }, 5000);
    return () => clearInterval(t);
  }, [w]);

  return (
    <View style={[styles.wrap, { width: w, height: h }]}>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => (touching.current = true)}
        onMomentumScrollEnd={(e) => {
          touching.current = false;
          const p = Math.round(e.nativeEvent.contentOffset.x / w);
          pageRef.current = p;
          setPage(p);
        }}
      >
        {BANNERS.map((b) => (
          <Image key={b.id} source={b.source} style={{ width: w, height: h }} contentFit="cover" autoplay accessibilityLabel={b.label} />
        ))}
      </ScrollView>
      <View style={styles.dots} pointerEvents="none">
        {BANNERS.map((b, i) => (
          <View key={b.id} style={[styles.dot, i === page && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { borderRadius: 18, overflow: 'hidden', alignSelf: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassGoldBorder },
  dots: { position: 'absolute', bottom: 8, alignSelf: 'center', flexDirection: 'row', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotOn: { width: 16, backgroundColor: colors.gold },
});
