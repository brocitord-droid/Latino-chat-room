import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, EmptyState, FadeIn, GlassView, Screen } from '@/components/ui';
import { MOCK_NOTIFICATIONS } from '@/services/mockData';
import { isMockBackend } from '@/services/supabase';
import { notifyLocal, requestPermission } from '@/services/deviceService';
import { markNotificationsRead, updateSettings, useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import type { AppNotification, NotificationKind } from '@/types';
import { timeAgo } from '@/utils';

const ICONS: Record<NotificationKind, { icon: 'gift' | 'person-add' | 'heart' | 'chatbubble' | 'information-circle' | 'mic' | 'heart-circle' | 'flag'; color: string }> = {
  gift: { icon: 'gift', color: colors.gold },
  follow: { icon: 'person-add', color: colors.purpleLight },
  like: { icon: 'heart', color: colors.magenta },
  comment: { icon: 'chatbubble', color: colors.info },
  system: { icon: 'information-circle', color: colors.goldLight },
  invite: { icon: 'mic', color: colors.success },
  couple: { icon: 'heart-circle', color: colors.magenta },
  report: { icon: 'flag', color: colors.gold },
};

export default function NotificationsScreen() {
  const stored = useApp((s) => s.notifications);
  const enabled = useApp((s) => s.settings.notificationsEnabled);
  const list: AppNotification[] = useMemo(() => (isMockBackend ? [...stored, ...MOCK_NOTIFICATIONS] : stored), [stored]);

  useEffect(() => {
    const t = setTimeout(markNotificationsRead, 1200);
    return () => clearTimeout(t);
  }, []);

  return (
    <Screen back title="Notificaciones">
      <FlatList
        data={list}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          !enabled ? (
            <GlassView padded variant="gold" style={{ gap: 8, marginBottom: 10 }}>
              <Text style={typography.bodyBold}>Activa las notificaciones</Text>
              <Text style={typography.caption}>Entérate cuando te envíen regalos o te inviten a un asiento.</Text>
              <Button
                small
                title="Activar"
                onPress={async () => {
                  const status = await requestPermission('notifications');
                  updateSettings({ notificationsEnabled: status === 'granted' });
                  if (status === 'granted') void notifyLocal('LATINO CHAT ROOM', '¡Notificaciones activadas! 🔔');
                }}
              />
            </GlassView>
          ) : undefined
        }
        ListEmptyComponent={<EmptyState icon="notifications" title="Sin notificaciones" subtitle="Aquí verás regalos, seguidores e invitaciones." />}
        renderItem={({ item, index }) => {
          const meta = ICONS[item.kind];
          return (
            <FadeIn index={index}>
            <Pressable style={[styles.row, !item.read && styles.unread]} onPress={() => item.link && router.push(item.link as never)}>
              {item.actor ? (
                <Avatar uri={item.actor.avatarUrl} size={40} frameId={item.actor.frameId} />
              ) : (
                <View style={styles.iconWrap}>
                  <Ionicons name={meta.icon} size={22} color={meta.color} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={typography.bodyBold}>{item.title}</Text>
                <Text style={typography.caption}>{item.body}</Text>
              </View>
              <Text style={typography.tiny}>{timeAgo(item.createdAt)}</Text>
            </Pressable>
            </FadeIn>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14 },
  unread: { backgroundColor: 'rgba(139,92,246,0.15)' },
  iconWrap: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
});
