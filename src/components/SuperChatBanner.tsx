import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/services/supabase';
import { colors, radius } from '@/theme';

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
      <LinearGradient colors={['#FFE08A', '#F5C542', '#D946EF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        <Text style={styles.tag}>📢 SÚPER CHAT · EQUIPO OFICIAL</Text>
        <View>
          <Text style={styles.text}>{msg}</Text>
        </View>
      </LinearGradient>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 10, zIndex: 1000 },
  card: { borderRadius: radius.lg, padding: 12, gap: 4, borderWidth: 2, borderColor: '#fff8', shadowColor: colors.gold, shadowOpacity: 0.6, shadowRadius: 14, elevation: 12 },
  tag: { color: '#2A1A00', fontWeight: '900', fontSize: 11, letterSpacing: 0.5 },
  text: { color: '#1a0a2e', fontWeight: '900', fontSize: 16 },
});
