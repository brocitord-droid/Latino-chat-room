import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/services/supabase';
import { colors, radius } from '@/theme';
import { Glyph } from '@/components/ui/Glyph';

/** Súper chat: aviso que el equipo manda desde el panel web a todas las salas. */
export const SuperChatBanner = () => {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<string | null>(null);
  const y = useRef(new Animated.Value(-160)).current;

  useEffect(() => {
    if (!supabase) return undefined;
    const ch = supabase
      .channel('super-chats')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'super_chats' }, (p) => {
        const m = (p.new as { message?: string }).message;
        if (m) setMsg(m);
      })
      .subscribe();
    return () => {
      void supabase?.removeChannel(ch);
    };
  }, []);

  useEffect(() => {
    if (!msg) return undefined;
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
    const t = setTimeout(() => Animated.timing(y, { toValue: -160, duration: 350, useNativeDriver: true }).start(() => setMsg(null)), 9000);
    return () => clearTimeout(t);
  }, [msg, y]);

  if (!msg) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { top: insets.top + 6, transform: [{ translateY: y }] }]} accessibilityLiveRegion="polite">
      <View style={styles.card}>
        {/* Fondo: el logo de la app cubriendo todo el aviso, con un velo para que se lea el texto. */}
        <Image source={require('../../assets/logo.png')} style={styles.bg} resizeMode="cover" accessibilityIgnoresInvertColors />
        <LinearGradient colors={['rgba(26,10,46,0.55)', 'rgba(26,10,46,0.82)']} style={StyleSheet.absoluteFill} />
        <View style={styles.row}>
          <Image source={require('../../assets/logo-256.webp')} style={styles.logo} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.tag}><Glyph e="📢" /> SÚPER CHAT · EQUIPO OFICIAL</Text>
            <Text style={styles.text}>{msg}</Text>
          </View>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 10, zIndex: 1000 },
  card: { borderRadius: radius.lg, padding: 12, overflow: 'hidden', borderWidth: 2, borderColor: colors.gold, backgroundColor: '#1a0a2e', shadowColor: colors.gold, shadowOpacity: 0.6, shadowRadius: 14, elevation: 12 },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.gold },
  tag: { color: colors.goldLight, fontWeight: '900', fontSize: 11, letterSpacing: 0.5 },
  text: { color: '#fff', fontWeight: '900', fontSize: 16, textShadowColor: '#000', textShadowRadius: 6 },
});
