import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Avatar, Button, GlassView, IconButton } from '@/components/ui';
import type { EntranceBanner as EntranceBannerData } from '@/hooks/roomReducer';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import type { ChannelStatus } from '@/services/realtimeService';
import { colors, radius } from '@/theme/dark';
import type { ConnectionState, Room, SeatInvite, TopDonor } from '@/types';
import { formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

// ======================== Cabecera de la sala ========================

interface RoomHeaderProps {
  room: Room;
  memberCount: number;
  topDonors: TopDonor[];
  onHostPress: () => void;
  onMembersPress: () => void;
  onDonorsPress: () => void;
  onClose: () => void;
}

export const RoomHeader = ({ room, memberCount, topDonors, onHostPress, onMembersPress, onDonorsPress, onClose }: RoomHeaderProps) => (
  <View style={styles.header}>
    <Pressable onPress={onHostPress} style={styles.hostPill}>
      <Avatar uri={room.host.avatarUrl} size={30} frameId={room.host.frameId} style={{ margin: -5 }} />
      <View style={{ maxWidth: 140 }}>
        <Text style={styles.roomTitle} numberOfLines={1}>
          {room.title}
        </Text>
        <Text style={styles.roomSub}>ID {room.id.slice(-6).toUpperCase()}</Text>
      </View>
    </Pressable>
    <View style={styles.headerRight}>
      <Pressable onPress={onDonorsPress} style={styles.donors} accessibilityLabel="Top donantes">
        {topDonors.slice(0, 3).map((d, i) => (
          <Image key={d.user.id} source={{ uri: d.user.avatarUrl }} style={[styles.donorAvatar, { marginLeft: i === 0 ? 0 : -8, borderColor: [colors.gold, '#C0C0C0', '#CD7F32'][i] }]} />
        ))}
        {topDonors.length === 0 ? <Ionicons name="trophy" size={18} color={colors.gold} /> : null}
      </Pressable>
      <Pressable onPress={onMembersPress} style={styles.viewers} accessibilityLabel="Usuarios en la sala">
        <Ionicons name="people" size={14} color="#fff" />
        <Text style={styles.viewersText}>{formatNumber(memberCount)}</Text>
      </Pressable>
      <IconButton icon="close" size={32} label="Salir de la sala" onPress={onClose} />
    </View>
  </View>
);

// ======================== Banner de conexión ========================

export const ConnectionBanner = ({ channelStatus, rtcState }: { channelStatus: ChannelStatus; rtcState: ConnectionState }) => {
  const network = useNetworkStatus();
  let message: string | null = null;
  let tone: 'warn' | 'error' = 'warn';
  if (!network.isOnline) {
    message = 'Sin conexión a internet. Reintentando…';
    tone = 'error';
  } else if (rtcState === 'failed') {
    message = 'No se pudo conectar el audio/vídeo.';
    tone = 'error';
  } else if (channelStatus === 'connecting' || rtcState === 'connecting') {
    message = 'Conectando a la sala…';
  } else if (channelStatus === 'reconnecting' || rtcState === 'reconnecting') {
    message = 'Conexión inestable. Reconectando…';
  } else if (channelStatus === 'disconnected') {
    message = 'Desconectado del chat en tiempo real.';
    tone = 'error';
  }
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: tone === 'error' ? 'rgba(239,68,68,0.9)' : 'rgba(245,158,11,0.9)' }]}>
      <Ionicons name={tone === 'error' ? 'cloud-offline' : 'sync'} size={14} color="#fff" />
      <Text style={styles.bannerText}>{message}</Text>
    </View>
  );
};

// ======================== Entrada (efecto de entrada) ========================

export const EntranceBanner = ({ entrance, onDone }: { entrance: EntranceBannerData | null; onDone: () => void }) => {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!entrance) return;
    x.setValue(0);
    Animated.sequence([
      Animated.timing(x, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.delay(1800),
      Animated.timing(x, { toValue: 2, duration: 500, useNativeDriver: true }),
    ]).start(() => onDone());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entrance?.id]);

  if (!entrance) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.entrance, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1, 2], outputRange: [width, 0, -width] }) }] }]}
    >
      <LinearGradient colors={['rgba(245,197,66,0.95)', 'rgba(217,70,239,0.85)', 'rgba(139,92,246,0.2)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.entranceInner}>
        {entrance.imageUrl ? (
          <Image source={{ uri: entrance.imageUrl }} style={{ width: 54, height: 54 }} resizeMode="contain" />
        ) : (
          <Glyph e={entrance.emoji} style={styles.entranceEmoji} />
        )}
        <Image source={{ uri: entrance.user.avatarUrl }} style={styles.entranceAvatar} />
        <Text style={styles.entranceText} numberOfLines={1}>
          {entrance.user.displayName} {entrance.text}
        </Text>
      </LinearGradient>
    </Animated.View>
  );
};

// ======================== Invitación a asiento ========================

export const InvitePrompt = ({ invite, onAccept, onDecline }: { invite: SeatInvite | undefined; onAccept: (i: SeatInvite) => void; onDecline: (i: SeatInvite) => void }) => {
  if (!invite) return null;
  return (
    <GlassView padded variant="gold" style={styles.invite}>
      <Text style={styles.inviteText}>
        <Glyph e="🎤" /> {invite.from.displayName} te invita a subir al asiento {invite.seatIndex + 1}
      </Text>
      <View style={styles.inviteRow}>
        <Button title="Ahora no" variant="ghost" small onPress={() => onDecline(invite)} />
        <Button title="Subir" small icon="mic" onPress={() => onAccept(invite)} />
      </View>
    </GlassView>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 6 },
  hostPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: radius.pill, paddingRight: 12, paddingVertical: 2, paddingLeft: 2 },
  roomTitle: { color: '#fff', fontWeight: '800', fontSize: 13 },
  roomSub: { color: colors.textMuted, fontSize: 10 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  donors: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  donorAvatar: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5 },
  viewers: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  viewersText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 5, marginHorizontal: 10, borderRadius: radius.sm },
  bannerText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  entrance: { position: 'absolute', top: '30%', left: 0, right: 0, zIndex: 50 },
  entranceInner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, padding: 6, borderRadius: radius.pill },
  entranceEmoji: { fontSize: 30 },
  entranceAvatar: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: '#fff' },
  entranceText: { color: '#fff', fontWeight: '900', fontSize: 14, flex: 1, textShadowColor: '#000', textShadowRadius: 4 },
  invite: { position: 'absolute', left: 12, right: 12, bottom: 90, gap: 10, zIndex: 40 },
  inviteText: { color: colors.text, fontWeight: '700', textAlign: 'center' },
  inviteRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
});
