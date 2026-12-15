import { router } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Chip, CountryFlag, LevelBadge, ListRow, RoleBadge, Sheet, VipBadge, showToast } from '@/components/ui';
import { SEAT_INTERACTIONS } from '@/constants/catalog';
import { block } from '@/services/moderationService';
import { followUser } from '@/services/socialService';
import { toggleFollow, useApp } from '@/store/appStore';
import { colors } from '@/theme';
import type { PublicUser, RoomRole, Seat } from '@/types';

export interface UserSheetActions {
  inviteToSeat: (user: PublicUser) => void;
  muteSeat: (index: number, muted: boolean) => void;
  moveUser: (from: number, to: number) => void;
  removeFromSeat: (index: number) => void;
  expel: (userId: string) => void;
  ban: (userId: string) => void;
  setModerator: (userId: string, value: boolean) => void;
  interact: (toIndex: number, emoji: string) => void;
  sendGiftTo: (user: PublicUser) => void;
  report: (user: PublicUser) => void;
}

interface UserActionSheetProps {
  visible: boolean;
  onClose: () => void;
  user: PublicUser | null;
  seat: Seat | null;
  seats: Seat[];
  meId: string;
  myRole: RoomRole;
  targetRole: RoomRole;
  iAmSeated: boolean;
  actions: UserSheetActions;
}

/** Tarjeta de usuario dentro de la sala con interacción, moderación, bloqueo y reporte. */
export const UserActionSheet = ({ visible, onClose, user, seat, seats, meId, myRole, targetRole, iAmSeated, actions }: UserActionSheetProps) => {
  const following = useApp((s) => (user ? s.followingIds.includes(user.id) : false));
  if (!user) return null;
  const isMe = user.id === meId;
  const canModerate = (myRole === 'host' || myRole === 'moderator') && !isMe && targetRole !== 'host';
  const freeSeats = seats.filter((s) => !s.user && !s.isLocked);

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const confirm = (title: string, message: string, fn: () => void) => () =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', style: 'destructive', onPress: run(fn) },
    ]);

  return (
    <Sheet visible={visible} onClose={onClose} maxHeight="85%">
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <Avatar uri={user.avatarUrl} size={72} frameId={user.frameId} />
          <View style={styles.nameRow}>
            <Text style={styles.name}>{user.displayName}</Text>
            <CountryFlag code={user.country} />
          </View>
          <View style={styles.badges}>
            <LevelBadge level={user.level} />
            <VipBadge tier={user.vipTier} />
            <RoleBadge role={targetRole} />
          </View>
        </View>

        {!isMe ? (
          <View style={styles.buttons}>
            <Button
              small
              title={following ? 'Siguiendo' : 'Seguir'}
              icon={following ? 'checkmark' : 'person-add'}
              variant={following ? 'ghost' : 'purple'}
              onPress={() => {
                toggleFollow(user.id);
                void followUser(user.id, !following);
              }}
            />
            <Button small title="Mensaje" icon="chatbubble" variant="ghost" onPress={run(() => router.push(`/chat/${user.id}`))} />
            <Button small title="Regalo" icon="gift" onPress={run(() => actions.sendGiftTo(user))} />
          </View>
        ) : null}

        {!isMe && seat && iAmSeated ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Interacción entre asientos</Text>
            <View style={styles.chips}>
              {SEAT_INTERACTIONS.map((i) => (
                <Chip key={i.emoji} label={`${i.emoji} ${i.label}`} onPress={run(() => actions.interact(seat.index, i.emoji))} />
              ))}
            </View>
          </View>
        ) : null}

        {canModerate ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Moderación</Text>
            {!seat ? <ListRow icon="mic" title="Invitar a un asiento" onPress={run(() => actions.inviteToSeat(user))} /> : null}
            {seat ? (
              <ListRow
                icon={seat.isMuted ? 'mic' : 'mic-off'}
                title={seat.isMuted ? 'Quitar silencio' : 'Silenciar micrófono'}
                onPress={run(() => actions.muteSeat(seat.index, !seat.isMuted))}
              />
            ) : null}
            {seat && freeSeats.length > 0 ? (
              <View style={{ paddingVertical: 6 }}>
                <Text style={styles.caption}>Mover al asiento:</Text>
                <View style={styles.chips}>
                  {freeSeats.map((s) => (
                    <Chip key={s.index} label={`#${s.index + 1}`} onPress={run(() => actions.moveUser(seat.index, s.index))} />
                  ))}
                </View>
              </View>
            ) : null}
            {seat ? <ListRow icon="arrow-down-circle" title="Bajar del asiento" onPress={run(() => actions.removeFromSeat(seat.index))} /> : null}
            {myRole === 'host' ? (
              <ListRow
                icon="shield-checkmark"
                iconColor={colors.info}
                title={targetRole === 'moderator' ? 'Quitar moderador' : 'Hacer moderador'}
                onPress={run(() => actions.setModerator(user.id, targetRole !== 'moderator'))}
              />
            ) : null}
            <ListRow icon="exit" danger title="Expulsar de la sala" onPress={confirm('Expulsar', `¿Expulsar a ${user.displayName}? Podrá volver a entrar.`, () => actions.expel(user.id))} />
            <ListRow icon="ban" danger title="Vetar de la sala" onPress={confirm('Vetar', `¿Vetar a ${user.displayName}? No podrá volver a esta sala.`, () => actions.ban(user.id))} />
          </View>
        ) : null}

        {!isMe ? (
          <View style={styles.section}>
            <ListRow
              icon="hand-left"
              danger
              title="Bloquear"
              subtitle="No verás sus mensajes ni podrá escribirte"
              onPress={confirm('Bloquear', `¿Bloquear a ${user.displayName}?`, () => {
                void block(user.id);
                showToast('Usuario bloqueado', 'success');
              })}
            />
            <ListRow icon="flag" danger title="Reportar" onPress={run(() => actions.report(user))} />
          </View>
        ) : null}
        <ListRow icon="person-circle" title="Ver perfil completo" onPress={run(() => router.push(`/user/${user.id}`))} />
      </ScrollView>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800' },
  badges: { flexDirection: 'row', gap: 6 },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 12 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder, paddingTop: 8, marginTop: 4 },
  sectionTitle: { color: colors.gold, fontWeight: '800', marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  caption: { color: colors.textMuted, fontSize: 12, marginBottom: 4 },
});
