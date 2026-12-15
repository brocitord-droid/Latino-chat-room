import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Chip, EmptyState, LevelBadge, Screen } from '@/components/ui';
import { MOCK_USERS } from '@/services/mockData';
import { followUser } from '@/services/socialService';
import { toggleFollow, useApp } from '@/store/appStore';
import { typography } from '@/theme';
import type { PublicUser } from '@/types';

type Tab = 'followers' | 'following' | 'friends';

export default function ConnectionsScreen() {
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab ?? 'following');
  const followingIds = useApp((s) => s.followingIds);
  const hiddenIds = useApp((s) => s.hiddenIds);
  const blockedIds = useApp((s) => s.blockedIds);

  // En modo demo, los seguidores son usuarios simulados; con Supabase se leerían de `follows`.
  const followers = useMemo(() => MOCK_USERS.slice(2, 9), []);
  const data: PublicUser[] = useMemo(() => {
    const following = MOCK_USERS.filter((u) => followingIds.includes(u.id));
    const list = tab === 'followers' ? followers : tab === 'following' ? following : following.filter((u) => followers.some((f) => f.id === u.id));
    return list.filter((u) => !hiddenIds.includes(u.id) && !blockedIds.includes(u.id));
  }, [tab, followingIds, followers, hiddenIds, blockedIds]);

  return (
    <Screen back title="Conexiones">
      <View style={styles.tabs}>
        <Chip label="Seguidores" active={tab === 'followers'} onPress={() => setTab('followers')} />
        <Chip label="Siguiendo" active={tab === 'following'} onPress={() => setTab('following')} />
        <Chip label="Amigos" active={tab === 'friends'} onPress={() => setTab('friends')} />
      </View>
      <FlatList
        data={data}
        keyExtractor={(u) => u.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <EmptyState icon="people" title="Nadie por aquí todavía" subtitle={tab === 'friends' ? 'Los amigos son personas que se siguen mutuamente.' : undefined} />
        }
        renderItem={({ item }) => {
          const isFollowing = followingIds.includes(item.id);
          return (
            <Pressable style={styles.row} onPress={() => router.push(`/user/${item.id}`)}>
              <Avatar uri={item.avatarUrl} size={44} frameId={item.frameId} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={typography.bodyBold}>{item.displayName}</Text>
                <LevelBadge level={item.level} />
              </View>
              <Button
                small
                variant={isFollowing ? 'ghost' : 'purple'}
                title={isFollowing ? 'Siguiendo' : 'Seguir'}
                onPress={() => {
                  toggleFollow(item.id);
                  void followUser(item.id, !isFollowing);
                }}
              />
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  list: { padding: 16, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
});
