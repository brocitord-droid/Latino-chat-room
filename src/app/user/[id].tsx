import { appAlert } from '@/components/ui/AppAlert';
import { ProfileHero } from '@/components/profile/ProfileCovers';
import { fetchProfileExtras } from '@/services/authService';
import { shownId } from '@/constants/profileId';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ReportModal } from '@/components/profile/ReportModal';
import { Avatar, Button, CountryFlag, EmptyState, GlassView, LevelBadge, ListRow, Screen, VipBadge, showToast, IconButton } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { block, unblock } from '@/services/moderationService';
import { fetchPublicUser, followUser, recordProfileVisit, sendCoupleRequest } from '@/services/socialService';
import { addNotification, toggleFollow, unhideUser, useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import { HIDDEN_AVATAR } from '@/utils';

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = String(id);
  const me = useApp((s) => s.user);
  const following = useApp((s) => s.followingIds.includes(userId));
  const blocked = useApp((s) => s.blockedIds.includes(userId));
  const hidden = useApp((s) => s.hiddenIds.includes(userId));
  const couple = useApp((s) => s.couple);
  const user = useAsync(() => fetchPublicUser(userId), [userId]);
  const extras = useAsync(() => fetchProfileExtras(userId), [userId]);
  useEffect(() => {
    void recordProfileVisit(userId).catch(() => undefined);
  }, [userId]);
  const [reporting, setReporting] = useState(false);

  if (user.loading) return <Screen back title="Perfil"><View /></Screen>;
  if (!user.data) {
    return (
      <Screen back title="Perfil">
        <EmptyState icon="person" title="Usuario no encontrado" />
      </Screen>
    );
  }
  const u = user.data;
  const isMe = me?.id === u.id;

  return (
    <Screen scroll edges={[]}>
      <ProfileHero
        urls={hidden || blocked ? [] : isMe ? (me?.coverUrls ?? []) : (extras.data?.coverUrls ?? [])}
        left={<IconButton icon="chevron-back" size={38} label="Volver" onPress={() => router.back()} style={styles.glassBtn} />}
      >
        <Avatar uri={hidden || blocked ? HIDDEN_AVATAR : u.avatarUrl} size={100} frameId={u.frameId} />
        <View style={styles.row}>
          <Text style={[typography.h2, styles.shadowText]}>{u.displayName}</Text>
          <CountryFlag code={u.country} />
        </View>
        <Text style={[typography.caption, styles.shadowText]}>ID {shownId({ id: u.id, displayId: isMe ? me?.displayId : extras.data?.displayId })}</Text>
        <View style={styles.row}>
          <LevelBadge level={u.level} />
          <VipBadge tier={u.vipTier} />
        </View>
      </ProfileHero>

      {hidden || blocked ? (
        <GlassView padded variant="gold">
          <Text style={styles.notice}>{blocked ? 'Has bloqueado a este usuario.' : 'Reportaste a este usuario y está oculto para ti.'}</Text>
          <Button
            small
            variant="ghost"
            title={blocked ? 'Desbloquear' : 'Mostrar de nuevo'}
            onPress={() => {
              if (blocked) void unblock(u.id);
              else unhideUser(u.id);
            }}
          />
        </GlassView>
      ) : null}

      {!isMe ? (
        <View style={styles.actions}>
          <Button
            title={following ? 'Siguiendo' : 'Seguir'}
            icon={following ? 'checkmark' : 'person-add'}
            variant={following ? 'ghost' : 'gold'}
            onPress={() => {
              toggleFollow(u.id);
              void followUser(u.id, !following);
            }}
            style={{ flex: 1 }}
          />
          <Button title="Mensaje" icon="chatbubble" variant="purple" onPress={() => router.push(`/chat/${u.id}`)} style={{ flex: 1 }} disabled={blocked || hidden} />
        </View>
      ) : null}

      {!isMe ? (
        <GlassView padded>
          <ListRow
            icon="heart"
            iconColor={colors.magenta}
            title="Proponer ser mi CP"
            subtitle={couple ? `Ya tienes pareja: ${couple.partner.displayName}` : 'Pareja oficial con marco e intimidad'}
            onPress={
              couple
                ? undefined
                : () =>
                    void sendCoupleRequest(u.id)
                      .then(() => {
                        addNotification({ kind: 'couple', title: 'Solicitud de CP enviada', body: `Esperando respuesta de ${u.displayName}` });
                        showToast('Solicitud de CP enviada 💞', 'success');
                      })
                      .catch((e) => showToast(String(e), 'error'))
            }
          />
          <ListRow
            icon="hand-left"
            danger
            title={blocked ? 'Desbloquear' : 'Bloquear'}
            onPress={() =>
              blocked
                ? void unblock(u.id)
                : appAlert('Bloquear', `¿Bloquear a ${u.displayName}?`, [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Bloquear', style: 'destructive', onPress: () => void block(u.id) },
                  ])
            }
          />
          <ListRow icon="flag" danger title="Reportar" onPress={() => setReporting(true)} />
        </GlassView>
      ) : null}

      <ReportModal visible={reporting} user={u} onClose={() => setReporting(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  shadowText: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  glassBtn: { backgroundColor: 'rgba(0,0,0,0.38)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  head: { alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actions: { flexDirection: 'row', gap: 10 },
  notice: { color: colors.text, textAlign: 'center', marginBottom: 8 },
});
