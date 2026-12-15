import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Avatar, EmptyState, FadeIn, GlassView, IconButton, ListRow, PressableScale, Screen, SkeletonList } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { fetchConversations } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import { timeAgo } from '@/utils';

export default function MessagesScreen() {
  const unread = useApp((s) => s.notifications.filter((n) => !n.read).length);
  const hiddenCount = useApp((s) => s.hiddenIds.length + s.blockedIds.length);
  const conversations = useAsync(fetchConversations, [hiddenCount]);

  useFocusEffect(
    useCallback(() => {
      void conversations.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  return (
    <Screen title="Mensajes" right={<IconButton icon="search" size={36} label="Buscar" onPress={() => router.push('/search')} />}>
      <FlatList
        data={conversations.data ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={conversations.loading && !!conversations.data} onRefresh={conversations.reload} tintColor={colors.gold} />}
        ListHeaderComponent={
          <GlassView padded style={{ marginBottom: 8 }}>
            <ListRow icon="notifications" title="Notificaciones" subtitle="Regalos, seguidores e invitaciones" value={unread ? `${unread} nuevas` : undefined} onPress={() => router.push('/notifications')} />
            <ListRow icon="people" title="Familias" subtitle="Chatea con tu familia" onPress={() => router.push('/families')} />
          </GlassView>
        }
        ListEmptyComponent={conversations.loading ? <SkeletonList rows={6} /> : <EmptyState icon="chatbubbles" title="Sin conversaciones" subtitle="Saluda a alguien desde una sala o desde su perfil." />}
        renderItem={({ item, index }) => (
          <FadeIn index={index}>
          <PressableScale
            style={styles.row}
            scaleTo={0.98}
            onPress={() => router.push(`/chat/${item.peer.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Chat con ${item.peer.displayName}${item.unread ? `, ${item.unread} sin leer` : ''}`}
          >
            <Avatar uri={item.peer.avatarUrl} size={48} frameId={item.peer.frameId} />
            <View style={{ flex: 1 }}>
              <Text style={typography.bodyBold}>{item.peer.displayName}</Text>
              <Text style={typography.caption} numberOfLines={1}>
                {item.lastMessage}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={typography.tiny}>{timeAgo(item.lastMessageAt)}</Text>
              {item.unread ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{item.unread}</Text>
                </View>
              ) : null}
            </View>
          </PressableScale>
          </FadeIn>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 120 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  badge: { backgroundColor: colors.magenta, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});
