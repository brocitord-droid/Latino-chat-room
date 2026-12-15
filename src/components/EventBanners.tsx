import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { MAX_CONTENT } from '@/components/ui/Screen';
import { supabase } from '@/services/supabase';
import { colors } from '@/theme';

type Banner = { id: string; source: number | { uri: string }; label: string };
const LOCAL_BANNERS: Banner[] = [
  { id: 'conectados', source: require('../../assets/banners/conectados.webp'), label: 'Más conectados: premio de 100 dólares' },
  { id: 'evento-pk', source: require('../../assets/banners/evento-pk.webp'), label: 'Evento PK: top 1, 2 y 3 ganan 10K, 15K y 20K diamantes' },
  { id: 'diamantes', source: require('../../assets/banners/diamantes.webp'), label: 'Premio diamantes: evento exclusivo' },
];

/** Carrusel de eventos (animados). Pasa solo cada 5 s y se puede deslizar. El dueño los cambia desde el panel. */
export const EventBanners = () => {
  const [BANNERS, setBanners] = useState<Banner[]>(LOCAL_BANNERS);
  useEffect(() => {
    if (!supabase) return;
    void supabase
      .from('banners')
      .select('id, image_url, title, sort')
      .eq('active', true)
      .order('sort')
      .then(({ data }) => {
        const rows = (data ?? []) as { id: string; image_url: string; title: string }[];
        if (rows.length) setBanners(rows.map((r) => ({ id: r.id, source: { uri: r.image_url }, label: r.title || 'Evento' })));
      });
  }, []);
  const { width } = useWindowDimensions();
  const w = Math.min(width, MAX_CONTENT) - 32;
  // Mismo tamaño que la tarjeta que había antes (franja baja); la imagen se recorta al centro.
  const h = Math.round(w * 0.3);
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const pageRef = useRef(0);
  const touching = useRef(false);

  useEffect(() => {
    const t = setInterval(() => {
      if (touching.current) return;
      if (BANNERS.length < 2) return;
      const next = (pageRef.current + 1) % BANNERS.length;
      ref.current?.scrollTo({ x: next * w, animated: true });
      pageRef.current = next;
      setPage(next);
    }, 5000);
    return () => clearInterval(t);
  }, [w, BANNERS.length]);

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
          <View key={b.id} style={{ width: w, height: h }}>
            {/* Relleno difuminado + banner completo encima, para que el texto nunca se corte. */}
            <Image source={b.source} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={18} autoplay={false} />
            <Image source={b.source} style={{ width: w, height: h }} contentFit="contain" autoplay accessibilityLabel={b.label} />
          </View>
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
