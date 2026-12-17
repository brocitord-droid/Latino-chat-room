import { appAlert } from '@/components/ui/AppAlert';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { MomentCard } from '@/components/moments/MomentCard';
import { ReportModal } from '@/components/profile/ReportModal';
import { Button, EmptyState, FadeIn, IconButton, Screen, Skeleton, SkeletonRow, showToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { toPublicUser } from '@/services/authService';
import { block } from '@/services/moderationService';
import { commentMoment, fetchMoments, toggleMomentLike } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors } from '@/theme';
import type { Moment, PublicUser } from '@/types';

export default function MomentsScreen() {
  const profile = useApp((s) => s.user);
  const hiddenCount = useApp((s) => s.hiddenIds.length + s.blockedIds.length);
  const moments = useAsync(fetchMoments, [hiddenCount]);
  const [reportUser, setReportUser] = useState<PublicUser | null>(null);

  useFocusEffect(
    useCallback(() => {
      void moments.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const like = async (m: Moment) => {
    if (!profile) return;
    moments.setData((prev) =>
      (prev ?? []).map((x) => (x.id === m.id ? { ...x, likedByMe: !x.likedByMe, likes: x.likes + (x.likedByMe ? -1 : 1) } : x)),
    );
    await toggleMomentLike(m, profile.id);
  };

  const comment = async (m: Moment, text: string) => {
    if (!profile) return;
    const c = await commentMoment(m.id, toPublicUser(profile), text);
    moments.setData((prev) => (prev ?? []).map((x) => (x.id === m.id ? { ...x, comments: [...x.comments, c] } : x)));
  };

  const more = (m: Moment) => {
    if (m.author.id === profile?.id) return;
    appAlert(m.author.displayName, undefined, [
      { text: 'Ver perfil', onPress: () => router.push(`/user/${m.author.id}`) },
      { text: 'Reportar', style: 'destructive', onPress: () => setReportUser(m.author) },
      {
        text: 'Bloquear',
        style: 'destructive',
        onPress: () => {
          void block(m.author.id);
          showToast('Usuario bloqueado', 'success');
        },
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  return (
    <Screen title="Momentos" right={<IconButton icon="add" size={36} active label="Publicar" onPress={() => router.push('/moments/create')} />}>
      <FlatList
        data={moments.data ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={moments.loading && !!moments.data} onRefresh={moments.reload} tintColor={colors.gold} />}
        ListEmptyComponent={
          moments.loading ? (
            <View style={{ gap: 14 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ gap: 8 }}>
                  <SkeletonRow />
                  <Skeleton width="100%" height={180} radius={16} />
                </View>
              ))}
            </View>
          ) : (
            <>
              <EmptyState icon="aperture" title="Aún no hay Momentos" subtitle="Comparte una foto o un pensamiento con tus seguidores." />
              <Button title="Publicar mi primer Momento" onPress={() => router.push('/moments/create')} />
            </>
          )
        }
        renderItem={({ item, index }) => (
          <FadeIn index={index}>
            <MomentCard moment={item} onLike={() => void like(item)} onComment={(t) => void comment(item, t)} onMore={() => more(item)} />
          </FadeIn>
        )}
      />
      <ReportModal visible={!!reportUser} user={reportUser} onClose={() => setReportUser(null)} onReported={() => void moments.reload()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 120, gap: 12 },
});
