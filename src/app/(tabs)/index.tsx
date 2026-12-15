import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { RoomCard } from '@/components/RoomCard';
import { Chip, CoinAmount, EmptyState, FadeIn, IconButton, PressableScale, Screen, Skeleton, showToast } from '@/components/ui';
import { MAX_CONTENT } from '@/components/ui/Screen';
import { useAsync } from '@/hooks/useAsync';
import { canClaimDailyChest, claimDailyChest } from '@/services/economyService';
import { listRooms } from '@/services/roomService';
import { isMockBackend } from '@/services/supabase';
import { useApp } from '@/store/appStore';
import { colors, gradients, radius, typography } from '@/theme';
import type { RoomMode } from '@/types';

const FILTERS: { id: RoomMode | 'all'; label: string }[] = [
  { id: 'all', label: '🔥 Popular' },
  { id: 'multi_audio', label: '🎙️ Voz' },
  { id: 'multi_camera', label: '📹 Cámaras' },
  { id: 'vertical_live', label: '📱 LIVE' },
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
  const chestReady = canClaimDailyChest();

  return (
    <Screen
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
              <View>
                <Text style={styles.brand}>LATINO</Text>
                <Text style={styles.brandSub}>CHAT ROOM</Text>
              </View>
              <PressableScale onPress={() => router.push('/wallet')} style={styles.wallet} accessibilityRole="button" accessibilityLabel={`Billetera: ${coins} monedas`}>
                <CoinAmount amount={coins.toLocaleString()} />
              </PressableScale>
            </View>
            <Text style={styles.greeting}>
              {greeting()}, {userName} 👋
            </Text>
            {isMockBackend ? <Text style={styles.mock}>Modo demo (sin Supabase): datos simulados en tiempo real</Text> : null}
            <PressableScale scaleTo={0.98} haptic="medium" onPress={() => {
              if (!chestReady) {
                router.push('/missions');
                return;
              }
              const reward = claimDailyChest();
              showToast(`🎁 Arcón diario: +${reward} monedas`, 'success');
            }}>
              <LinearGradient colors={gradients.royal} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chest}>
                <Text style={styles.chestEmoji}>{chestReady ? '🎁' : '✅'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.chestTitle}>{chestReady ? '¡Tu arcón diario está listo!' : 'Arcón reclamado hoy'}</Text>
                  <Text style={styles.chestSub}>{chestReady ? 'Toca para abrirlo y ganar monedas' : 'Completa misiones para ganar más'}</Text>
                </View>
              </LinearGradient>
            </PressableScale>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {FILTERS.map((f) => (
                <Chip key={f.id} label={f.label} active={filter === f.id} onPress={() => setFilter(f.id)} />
              ))}
              <Chip label="👨‍👩‍👧 Familias" onPress={() => router.push('/families')} />
              <Chip label="🏢 Agencias" onPress={() => router.push('/agencies')} />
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
  brand: { color: colors.gold, fontSize: 26, fontWeight: '900', letterSpacing: 4 },
  brandSub: { color: colors.purpleLight, fontSize: 11, fontWeight: '800', letterSpacing: 5, marginTop: -4 },
  wallet: { backgroundColor: 'rgba(245,197,66,0.12)', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: colors.glassGoldBorder },
  greeting: { ...typography.h3, marginTop: -4 },
  skeletons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  mock: { ...typography.tiny, color: colors.warning },
  chest: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg },
  chestEmoji: { fontSize: 34 },
  chestTitle: { color: '#fff', fontWeight: '900', fontSize: 15 },
  chestSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
});
