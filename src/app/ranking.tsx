import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { RankingAvatar } from '@/components/RankingAvatar';
import { Chip, CountryFlag, EmptyState, FadeIn, LevelBadge, PressableScale, Screen, Skeleton, SkeletonList, VipBadge } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { fetchRanking, type RankingEntry, type RankingKind, type RankingPeriod } from '@/services/rankingService';
import { isMockBackend } from '@/services/supabase';
import { useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import { formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

const KINDS: { id: RankingKind; label: string; unit: string; glyph: string }[] = [
  { id: 'riqueza', label: 'Riqueza', unit: '🪙', glyph: '💰' },
  { id: 'carisma', label: 'Carisma', unit: '💎', glyph: '✨' },
];
const PERIODS: { id: RankingPeriod; label: string }[] = [
  { id: 'dia', label: 'Hoy' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
];

export default function RankingScreen() {
  const { width } = useWindowDimensions();
  const me = useApp((s) => s.user);
  const [kind, setKind] = useState<RankingKind>('riqueza');
  const [period, setPeriod] = useState<RankingPeriod>('semana');
  const ranking = useAsync(() => fetchRanking(kind, period), [kind, period]);
  const unit = KINDS.find((k) => k.id === kind)!.unit;
  const list = ranking.data ?? [];
  const podium = [list[1], list[0], list[2]]; // 2 · 1 · 3
  const myEntry = list.find((e) => e.user.id === me?.id);

  return (
    <Screen back title="Ranking">
      <FlatList
        data={ranking.loading ? [] : list.slice(3)}
        keyExtractor={(e) => e.user.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={ranking.loading && !!ranking.data} onRefresh={ranking.reload} tintColor={colors.gold} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <View style={styles.row}>
              {KINDS.map((k) => (
                <Chip key={k.id} glyph={k.glyph} label={k.label} active={kind === k.id} onPress={() => setKind(k.id)} />
              ))}
            </View>
            <View style={styles.row}>
              {PERIODS.map((p) => (
                <Chip key={p.id} label={p.label} active={period === p.id} onPress={() => setPeriod(p.id)} />
              ))}
            </View>
            {isMockBackend ? <Text style={styles.demo}>Datos de demostración</Text> : null}

            {list.length >= 3 && !ranking.loading ? (
              <LinearGradient colors={['rgba(139,92,246,0.35)', 'rgba(245,197,66,0.08)', 'transparent']} style={styles.podium}>
                {podium.map((entry, i) => {
                  if (!entry) return <View key={i} style={{ flex: 1 }} />;
                  const first = entry.rank === 1;
                  const size = first ? Math.min(width * 0.44, 190) : Math.min(width * 0.32, 140);
                  return (
                    <Pressable
                      key={entry.user.id}
                      style={[styles.podiumItem, { marginTop: first ? 0 : 34 }]}
                      onPress={() => router.push(`/user/${entry.user.id}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`Puesto ${entry.rank}: ${entry.user.displayName}`}
                    >
                      <RankingAvatar uri={entry.user.avatarUrl} rank={entry.rank} size={size} />
                      <Text style={[styles.podiumName, first && { color: colors.goldLight }]} numberOfLines={1}>
                        {entry.user.displayName}
                      </Text>
                      <Text style={styles.podiumScore}>
                        <Glyph e={unit} size={13} /> {formatNumber(entry.score)}
                      </Text>
                    </Pressable>
                  );
                })}
              </LinearGradient>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          ranking.loading ? (
            <View style={{ gap: 12 }}>
              <Skeleton width="100%" height={220} radius={28} />
              <SkeletonList rows={5} />
            </View>
          ) : list.length > 0 ? undefined : (
            <EmptyState icon="trophy" title="Sin datos todavía" subtitle="Envía regalos en las salas para aparecer aquí." />
          )
        }
        renderItem={({ item, index }) => (
          <FadeIn index={index}>
            <Row entry={item} unit={unit} isMe={item.user.id === me?.id} />
          </FadeIn>
        )}
      />
      {me ? (
        <View style={styles.mine}>
          <Text style={styles.mineRank}>{myEntry ? myEntry.rank : '—'}</Text>
          <RankingAvatar uri={me.avatarUrl} rank={myEntry?.rank ?? 99} size={44} />
          <Text style={[typography.bodyBold, { flex: 1 }]} numberOfLines={1}>
            {me.displayName}
          </Text>
          <Text style={styles.score}>{myEntry ? <><Glyph e={unit} size={13} /> {formatNumber(myEntry.score)}</> : 'Sin clasificar'}</Text>
        </View>
      ) : null}
    </Screen>
  );
}

const Row = ({ entry, unit, isMe }: { entry: RankingEntry; unit: string; isMe: boolean }) => (
  <PressableScale
    style={[styles.item, isMe && styles.itemMe]}
    scaleTo={0.98}
    onPress={() => router.push(`/user/${entry.user.id}`)}
    accessibilityRole="button"
    accessibilityLabel={`Puesto ${entry.rank}: ${entry.user.displayName}`}
  >
    <Text style={styles.rank}>{entry.rank}</Text>
    <RankingAvatar uri={entry.user.avatarUrl} rank={entry.rank} size={46} />
    <View style={{ flex: 1, gap: 2 }}>
      <View style={styles.nameRow}>
        <Text style={typography.bodyBold} numberOfLines={1}>
          {entry.user.displayName}
        </Text>
        <CountryFlag code={entry.user.country} />
      </View>
      <View style={styles.nameRow}>
        <LevelBadge level={entry.user.level} />
        <VipBadge tier={entry.user.vipTier} />
      </View>
    </View>
    <Text style={styles.score}>
      <Glyph e={unit} size={13} /> {formatNumber(entry.score)}
    </Text>
  </PressableScale>
);

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 100, gap: 6 },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  demo: { ...typography.tiny, textAlign: 'center' },
  podium: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', borderRadius: radius.xl, paddingVertical: 10, marginBottom: 6 },
  podiumItem: { flex: 1, alignItems: 'center' },
  podiumName: { color: colors.text, fontWeight: '800', fontSize: 13, maxWidth: 110, marginTop: -6 },
  podiumScore: { color: colors.gold, fontWeight: '800', fontSize: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.05)' },
  itemMe: { borderWidth: 1, borderColor: colors.glassGoldBorder },
  rank: { width: 26, textAlign: 'center', color: colors.textMuted, fontWeight: '900', fontSize: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  score: { color: colors.gold, fontWeight: '800', fontSize: 13 },
  mine: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(26,16,48,0.95)',
    borderWidth: 1,
    borderColor: colors.glassGoldBorder,
  },
  mineRank: { width: 26, textAlign: 'center', color: colors.gold, fontWeight: '900', fontSize: 16 },
});
