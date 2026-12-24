import { appAlert } from '@/components/ui/AppAlert';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { enterRoom } from '@/services/roomNavigation';
import { useEffect, useState } from 'react';
import { FlatList, Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, EmptyState, FadeIn, PressableScale, Screen, SkeletonList, showToast } from '@/components/ui';
import { REPORT_REASONS } from '@/constants/catalog';
import { HELP_CATEGORIES, REPORTS_ROOM_ID, SUSPENSION_OPTIONS, TEAM_ROLE_LABEL, isTeam } from '@/constants/reports';
import { useAsync } from '@/hooks/useAsync';
import {
  dismissUserReport,
  fetchHelpReports,
  fetchUserReports,
  markHelpReviewed,
  reportsChanged,
  suspendUser,
  type HelpReport,
  type UserReport,
} from '@/services/helpReportService';
import { useApp } from '@/store/appStore';
import { colors, radius } from '@/theme';
import { timeAgo } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

type Tab = 'reportes' | 'denuncias';

/** Panel del equipo: pestaña Reportes (sala Reportes y ayuda) y pestaña Denuncias (a personas). Solo equipo. */
export default function TeamPanelScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const me = useApp((s) => s.user);
  const [tab, setTab] = useState<Tab>(params.tab === 'denuncias' ? 'denuncias' : 'reportes');
  const help = useAsync(fetchHelpReports, []);
  const users = useAsync(fetchUserReports, []);

  useEffect(
    () =>
      reportsChanged.on('changed', () => {
        void help.reload();
        void users.reload();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (!isTeam(me?.teamRole)) {
    return (
      <Screen back title="Panel del equipo">
        <EmptyState icon="lock-closed" title="Solo para el equipo" subtitle="Esta sección la ven el dueño, la administración y los moderadores." />
      </Screen>
    );
  }

  const pendingHelp = (help.data ?? []).filter((r) => !r.reviewedAt).length;
  const openUsers = (users.data ?? []).filter((r) => r.status === 'open').length;

  const confirm = (title: string, body: string, onYes: () => void) => {
    if (Platform.OS === 'web') return onYes();
    appAlert(title, body, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', style: 'destructive', onPress: onYes },
    ]);
  };

  const review = async (r: HelpReport) => {
    const res = await markHelpReviewed(r.id);
    showToast(res.ok ? 'Reporte marcado como revisado' : res.error, res.ok ? 'success' : 'error');
  };

  const suspend = (r: UserReport, days: number | null) => {
    const label = SUSPENSION_OPTIONS.find((o) => o.days === days)?.label ?? '';
    confirm('Suspender', `¿Suspender a ${r.reported.displayName} (${label})?`, async () => {
      const res = await suspendUser(r.id, r.reported.id, days);
      showToast(res.ok ? `${r.reported.displayName} suspendido · ${label}` : res.error, res.ok ? 'success' : 'error');
    });
  };

  const dismiss = async (r: UserReport) => {
    const res = await dismissUserReport(r.id);
    showToast(res.ok ? 'Denuncia descartada' : res.error, res.ok ? 'info' : 'error');
  };

  const active = tab === 'reportes' ? help : users;

  return (
    <Screen
      back
      title="Panel del equipo"
      right={
        <PressableScale onPress={() => void enterRoom(REPORTS_ROOM_ID)} accessibilityLabel="Abrir sala Reportes y ayuda" style={styles.headerBtn}>
          <Ionicons name="chatbubbles" size={20} color={colors.gold} />
        </PressableScale>
      }
    >
      <View style={styles.roleRow}>
        <Ionicons name="shield-checkmark" size={14} color={colors.gold} />
        <Text style={styles.roleText}>
          {me?.teamRole ? TEAM_ROLE_LABEL[me.teamRole] : ''}
          {me?.supportBadge ? ' · Atención al cliente' : ''}
        </Text>
      </View>
      <View style={styles.tabs}>
        <TabButton label="Reportes" count={pendingHelp} active={tab === 'reportes'} onPress={() => setTab('reportes')} />
        <TabButton label="Denuncias" count={openUsers} active={tab === 'denuncias'} onPress={() => setTab('denuncias')} />
      </View>
      {active.loading && !active.data ? (
        <SkeletonList rows={4} />
      ) : tab === 'reportes' ? (
        <FlatList
          data={help.data ?? []}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={help.loading} onRefresh={() => void help.reload()} tintColor={colors.gold} />}
          ListEmptyComponent={<EmptyState icon="checkmark-done" title="Sin reportes" subtitle="Cuando alguien deje un reporte aparecerá aquí." />}
          renderItem={({ item, index }) => {
            const cat = HELP_CATEGORIES.find((c) => c.id === item.category);
            return (
              <FadeIn index={index}>
                <View style={[styles.card, !item.reviewedAt && styles.cardPending]}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cat}>
                      {cat?.icon} {cat?.label}
                    </Text>
                    <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
                  </View>
                  <Text style={styles.desc}>{item.description}</Text>
                  {item.reference ? <Text style={styles.ref}><Glyph e="📎" /> {item.reference}</Text> : null}
                  <View style={styles.cardFoot}>
                    <Avatar uri={item.author.avatarUrl} size={22} />
                    <Text style={styles.author} numberOfLines={1}>
                      {item.author.displayName}
                    </Text>
                    {item.reviewedAt ? (
                      <Text style={styles.reviewed}>✓ Revisado{item.reviewedBy ? ` por ${item.reviewedBy}` : ''}</Text>
                    ) : (
                      <Button title="Marcar revisado" small icon="checkmark" onPress={() => void review(item)} />
                    )}
                  </View>
                </View>
              </FadeIn>
            );
          }}
        />
      ) : (
        <FlatList
          data={users.data ?? []}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={users.loading} onRefresh={() => void users.reload()} tintColor={colors.gold} />}
          ListEmptyComponent={<EmptyState icon="checkmark-done" title="Sin denuncias" subtitle="Las denuncias a personas aparecerán aquí." />}
          renderItem={({ item, index }) => {
            const reason = REPORT_REASONS.find((r) => r.id === item.reason);
            const open = item.status === 'open' || item.status === 'reviewing';
            return (
              <FadeIn index={index}>
                <View style={[styles.card, open && styles.cardPending]}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cat}><Glyph e="🚩" /> {reason?.label}</Text>
                    <Text style={styles.time}>{timeAgo(item.createdAt)}</Text>
                  </View>
                  <PressableScale style={styles.person} onPress={() => router.push(`/user/${item.reported.id}`)}>
                    <Avatar uri={item.reported.avatarUrl} size={34} frameId={item.reported.frameId} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.personName}>{item.reported.displayName}</Text>
                      <Text style={styles.time}>Denunciado por {item.reporter.displayName}</Text>
                    </View>
                  </PressableScale>
                  {item.detail ? <Text style={styles.desc}>{item.detail}</Text> : null}
                  {open ? (
                    <>
                      <Text style={styles.suspendLabel}>Suspender</Text>
                      <View style={styles.suspendRow}>
                        {SUSPENSION_OPTIONS.map((o) => (
                          <PressableScale key={o.label} style={[styles.suspendBtn, o.days === null && styles.suspendForever]} onPress={() => suspend(item, o.days)}>
                            <Text style={styles.suspendText}>{o.label}</Text>
                          </PressableScale>
                        ))}
                      </View>
                      <PressableScale onPress={() => void dismiss(item)} style={styles.dismiss}>
                        <Text style={styles.dismissText}>Descartar denuncia</Text>
                      </PressableScale>
                    </>
                  ) : (
                    <Text style={styles.reviewed}>{item.status === 'actioned' ? 'Suspendido' : '✓ Descartada'}</Text>
                  )}
                </View>
              </FadeIn>
            );
          }}
        />
      )}
    </Screen>
  );
}

const TabButton = ({ label, count, active, onPress }: { label: string; count: number; active: boolean; onPress: () => void }) => (
  <PressableScale style={[styles.tab, active && styles.tabActive]} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: active }}>
    <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    {count > 0 ? (
      <View style={styles.count} accessibilityLabel={`${count} sin revisar`}>
        <Text style={styles.countText}>{count > 99 ? '99+' : count}</Text>
      </View>
    ) : null}
  </PressableScale>
);

const styles = StyleSheet.create({
  headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginBottom: 8 },
  roleText: { color: colors.goldLight, fontSize: 12, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 8, marginHorizontal: 16, padding: 4, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.06)' },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: radius.pill },
  tabActive: { backgroundColor: 'rgba(245,197,66,0.18)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  tabText: { color: colors.textSecondary, fontWeight: '800' },
  tabTextActive: { color: colors.goldLight },
  count: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  list: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { padding: 14, gap: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.glassBorder },
  cardPending: { borderColor: colors.glassGoldBorder },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cat: { color: colors.goldLight, fontWeight: '800', fontSize: 13 },
  time: { color: colors.textMuted, fontSize: 11 },
  desc: { color: colors.text, fontSize: 14, lineHeight: 20 },
  ref: { color: colors.textSecondary, fontSize: 12 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  author: { color: colors.textSecondary, fontSize: 12, flex: 1 },
  reviewed: { color: colors.success, fontSize: 12, fontWeight: '700' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  personName: { color: colors.text, fontWeight: '800' },
  suspendLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 2 },
  suspendRow: { flexDirection: 'row', gap: 6 },
  suspendBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md, backgroundColor: 'rgba(239,68,68,0.16)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)' },
  suspendForever: { backgroundColor: 'rgba(239,68,68,0.32)' },
  suspendText: { color: '#FCA5A5', fontSize: 12, fontWeight: '800' },
  dismiss: { alignSelf: 'center', paddingVertical: 6 },
  dismissText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
});
