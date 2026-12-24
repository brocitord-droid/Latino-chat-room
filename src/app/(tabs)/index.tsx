import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { RoomCard } from '@/components/RoomCard';
import { Chip, CoinAmount, EmptyState, FadeIn, IconButton, PressableScale, Screen, Skeleton } from '@/components/ui';
import { MAX_CONTENT } from '@/components/ui/Screen';
import { AnimatedLogo } from '@/components/AnimatedLogo';
import { EventBanners } from '@/components/EventBanners';
import { useAsync } from '@/hooks/useAsync';
import { listRooms } from '@/services/roomService';
import { isMockBackend } from '@/services/supabase';
import { useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import type { RoomMode } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

const FILTERS: { id: RoomMode | 'all'; label: string; glyph: string }[] = [
  { id: 'all', label: 'Popular', glyph: '🔥' },
  { id: 'multi_audio', label: 'Voz', glyph: '🎙' },
  { id: 'multi_camera', label: 'Cámaras', glyph: '📹' },
  { id: 'vertical_live', label: 'LIVE', glyph: '📱' },
];

const greeting = (): string => {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
};

export default function RoomsScreen() {
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<RoomMode | 'all'>('all');
  const coins = useApp((s) => s.wallet.coins);
  const userName = useApp((s) => s.user?.displayName ?? '');
  const unread = useApp((s) => s.notifications.filter((n) => !n.read).length);
  useApp((s) => s.dailyChest.lastClaimDate); // re-render al reclamar
  const rooms = useAsync(() => listRooms(filter === 'all' ? undefined : { mode: filter }), [filter]);
  // Teléfono: 2 columnas. Tablet: 3 columnas dentro del ancho máximo.
  const contentW = Math.min(width, MAX_CONTENT);
  const cols = contentW >= 600 ? 3 : 2;
  const cardWidth = (contentW - 16 * 2 - 10 * (cols - 1)) / cols;

  return (
    <Screen
      left={<AnimatedLogo size={70} />}
      right={
        <>
          <IconButton icon="trophy" size={36} color="#F5C542" label="Ranking" onPress={() => router.push('/ranking')} />
          <IconButton icon="search" size={36} label="Buscar" onPress={() => router.push('/search')} />
          <IconButton icon="notifications" size={36} label="Notificaciones" badge={unread} onPress={() => router.push('/notifications')} />
        </>
      }
    >
      <FlatList
        data={rooms.data ?? []}
        keyExtractor={(r) => r.id}
        key={`cols-${cols}`}
        numColumns={cols}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={rooms.loading && !!rooms.data} onRefresh={rooms.reload} tintColor={colors.gold} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={styles.brandRow}>
              <Text style={[styles.greeting, { flex: 1 }]} numberOfLines={1}>
                {greeting()}, {userName} <Glyph e="👋" />
              </Text>
              <PressableScale onPress={() => router.push('/wallet')} style={styles.wallet} accessibilityRole="button" accessibilityLabel={`Billetera: ${coins} monedas`}>
                <CoinAmount amount={coins.toLocaleString()} />
              </PressableScale>
            </View>
            {isMockBackend ? <Text style={styles.mock}>Modo demo (sin Supabase): datos simulados en tiempo real</Text> : null}
            <EventBanners />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {FILTERS.map((f) => (
                <Chip key={f.id} glyph={f.glyph} label={f.label} active={filter === f.id} onPress={() => setFilter(f.id)} />
              ))}
              <Chip glyph="👥" label="Familias" onPress={() => router.push('/families')} />
              <Chip glyph="🏢" label="Agencias" onPress={() => router.push('/agencies')} />
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          rooms.loading ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} width={cardWidth} height={200} radius={20} />
              ))}
            </View>
          ) : (
            <EmptyState icon="radio" title={rooms.error ? 'Error al cargar' : 'No hay salas activas'} subtitle={rooms.error ?? '¡Crea la primera desde la pestaña LIVE!'} />
          )
        }
        renderItem={({ item, index }) => (
          <FadeIn index={index}>
            <RoomCard room={item} width={cardWidth} />
          </FadeIn>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 120, gap: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wallet: { backgroundColor: 'rgba(245,197,66,0.12)', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: colors.glassGoldBorder },
  greeting: { ...typography.h3, marginTop: -4 },
  skeletons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  mock: { ...typography.tiny, color: colors.warning },
  chest: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg },
  chestEmoji: { fontSize: 34 },
  chestTitle: { color: '#fff', fontWeight: '900', fontSize: 15 },
  chestSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
});
