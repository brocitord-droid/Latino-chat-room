import { appAlert } from '@/components/ui/AppAlert';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Chip, GlassView, CountryFlag, LevelBadge, ListRow, RoleBadge, Sheet, VipBadge, showToast } from '@/components/ui';
import { SEAT_INTERACTIONS } from '@/constants/catalog';
import { shownId } from '@/constants/profileId';
import { useAsync } from '@/hooks/useAsync';
import { block } from '@/services/moderationService';
import { fetchProfileCard, followUser } from '@/services/socialService';
import { toggleFollow, useApp } from '@/store/appStore';
import { colors, radius, spacing } from '@/theme/dark';
import { formatNumber } from '@/utils';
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
  const insets = useSafeAreaInsets();
  const [more, setMore] = useState(false);
  const following = useApp((s) => (user ? s.followingIds.includes(user.id) : false));
  const card = useAsync(() => (user && visible ? fetchProfileCard(user.id) : Promise.resolve(null)), [user?.id, visible]);
  useEffect(() => {
    if (!visible) setMore(false);
  }, [visible]);
  if (!user) return null;
  const c = card.data;
  const g = GENDER[c?.gender ?? 'other'];
  const isMe = user.id === meId;
  const canModerate = (myRole === 'host' || myRole === 'moderator') && !isMe && targetRole !== 'host';
  const freeSeats = seats.filter((s) => !s.user && !s.isLocked);

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const confirm = (title: string, message: string, fn: () => void) => () =>
    appAlert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', style: 'destructive', onPress: run(fn) },
    ]);

  return (
    <Sheet visible={visible} onClose={onClose} maxHeight="88%" bare>
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        {/* Cabecera: GIF/imagen de fondo que pone el equipo desde el panel (o el degradado de la app). */}
        <Pressable style={styles.cover} onPress={onClose} accessible={false}>
          {/* Sin GIF, esta franja es 100% transparente y se ve la sala detrás. */}
          {c?.cardBgUrl ? <Image source={{ uri: c.cardBgUrl }} style={StyleSheet.absoluteFill} contentFit="cover" autoplay /> : null}
        </Pressable>

        <View>
        <GlassView intensity={70} variant="purple" style={[styles.body, { paddingBottom: insets.bottom + spacing.md }]}>
        {/* Dentro de la tarjeta: Reportar a la izquierda y (?) con más opciones a la derecha. */}
        <View style={styles.topBar}>
          {!isMe ? (
            <Pressable onPress={run(() => actions.report(user))} style={styles.chipBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reportar">
              <Ionicons name="flag" size={13} color="#fff" />
              <Text style={styles.chipTxt}>Reportar</Text>
            </Pressable>
          ) : <View />}
          <Pressable onPress={() => setMore((v) => !v)} style={styles.qBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Más opciones">
            <Text style={styles.qTxt}>?</Text>
          </Pressable>
        </View>
        {more ? (
          <View style={styles.moreMenu}>
            {!isMe ? (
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
            ) : null}
            <ListRow icon="person-circle" title="Ver perfil completo" onPress={run(() => router.push(`/user/${user.id}`))} />
          </View>
        ) : null}
        <View style={styles.head}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {user.displayName}
            </Text>
            <CountryFlag code={user.country} />
          </View>
          <Text style={styles.idTxt}>ID: {shownId({ id: user.id, displayId: c?.displayId })}</Text>
          <View style={styles.badges}>
            <View style={[styles.gender, { backgroundColor: g.bg }]}>
              <Ionicons name={g.icon} size={12} color="#fff" />
              <Text style={styles.genderTxt}>{g.label}</Text>
            </View>
            <LevelBadge level={user.level} />
            <VipBadge tier={user.vipTier} />
            <RoleBadge role={targetRole} />
          </View>
          {c?.badges.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.special}>
              {c.badges.map((b) => (
                <View key={b.name} style={styles.specialChip}>
                  <Image source={{ uri: b.imageUrl }} style={{ width: 22, height: 22 }} contentFit="contain" />
                  <Text style={styles.specialTxt}>{b.name}</Text>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View style={styles.stats}>
          {[
            ['Seguidores', c?.followers],
            ['Siguiendo', c?.following],
            ['Recibido 💎', c?.received],
            ['Enviado 🪙', c?.sent],
          ].map(([label, value]) => (
            <View key={String(label)} style={styles.stat}>
              <Text style={styles.statNum}>{value == null ? '—' : formatNumber(Number(value))}</Text>
              <Text style={styles.statLbl}>{label}</Text>
            </View>
          ))}
        </View>

        {!isMe ? (
          <View style={styles.buttons}>
            <Pressable
              style={{ flex: 1 }}
              onPress={() => {
                toggleFollow(user.id);
                void followUser(user.id, !following);
              }}
              accessibilityRole="button"
            >
              <LinearGradient colors={following ? ['#4B3A6B', '#3A2C55'] : [colors.goldLight, colors.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.pill}>
                <Ionicons name={following ? 'checkmark' : 'add'} size={20} color={following ? '#fff' : '#2A1A00'} />
                <Text style={[styles.pillTxt, { color: following ? '#fff' : '#2A1A00' }]}>{following ? 'Siguiendo' : 'Seguir'}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable style={[styles.pill, styles.pillOutline]} onPress={run(() => router.push(`/chat/${user.id}`))} accessibilityRole="button">
              <Ionicons name="chatbubble-ellipses" size={18} color={colors.goldLight} />
              <Text style={[styles.pillTxt, { color: colors.goldLight }]}>Chat</Text>
            </Pressable>
            <Pressable style={styles.giftBtn} onPress={run(() => actions.sendGiftTo(user))} accessibilityRole="button" accessibilityLabel="Enviar regalo">
              <Ionicons name="gift" size={22} color="#fff" />
            </Pressable>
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

        </GlassView>
        <View style={styles.avatarWrap} pointerEvents="none">
          <Avatar uri={user.avatarUrl} size={96} frameId={user.frameId} />
        </View>
        </View>
      </ScrollView>
    </Sheet>
  );
};

const GENDER = {
  male: { label: 'Hombre', icon: 'male' as const, bg: '#3B82F6' },
  female: { label: 'Mujer', icon: 'female' as const, bg: '#EC4899' },
  other: { label: 'Ambos', icon: 'male-female' as const, bg: '#8B5CF6' },
};

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  chipBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  chipTxt: { color: '#fff', fontSize: 11, fontWeight: '700' },
  qBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  qTxt: { color: '#fff', fontSize: 17, fontWeight: '900' },
  moreMenu: { position: 'absolute', top: 50, right: 12, width: 260, zIndex: 3, borderRadius: radius.lg, padding: 6, backgroundColor: '#22103F', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  gender: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  genderTxt: { color: '#fff', fontSize: 12, fontWeight: '800' },
  cover: { height: 110, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden', marginBottom: -radius.xl },
  body: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingHorizontal: spacing.lg, paddingTop: 58, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(30,12,60,0.82)' },
  reportBtn: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  reportTxt: { color: '#fff', fontSize: 11, fontWeight: '700' },
  head: { alignItems: 'center', gap: 5 },
  avatarWrap: { position: 'absolute', top: -51, alignSelf: 'center', borderRadius: 60, padding: 3, backgroundColor: 'rgba(20,7,38,0.6)' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '90%' },
  name: { color: colors.text, fontSize: 21, fontWeight: '900', flexShrink: 1 },
  idTxt: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  special: { gap: 8, paddingHorizontal: 4, paddingTop: 4 },
  specialChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(245,197,66,0.14)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  specialTxt: { color: colors.goldLight, fontWeight: '800', fontSize: 12 },
  stats: { flexDirection: 'row', marginTop: 14, paddingVertical: 10, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: colors.glassBorder },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statNum: { color: colors.text, fontSize: 19, fontWeight: '900' },
  statLbl: { color: colors.textMuted, fontSize: 11 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 23, paddingHorizontal: 16 },
  pillOutline: { flex: 1, borderWidth: 1.5, borderColor: colors.gold, backgroundColor: 'rgba(245,197,66,0.08)' },
  pillTxt: { fontSize: 16, fontWeight: '900' },
  giftBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D946EF' },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder, paddingTop: 8, marginTop: 4 },
  sectionTitle: { color: colors.gold, fontWeight: '800', marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  caption: { color: colors.textMuted, fontSize: 12, marginBottom: 4 },
});
