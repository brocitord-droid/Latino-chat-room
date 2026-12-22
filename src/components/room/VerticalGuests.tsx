import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GiftCountPill } from '@/components/room/GiftCounter';
import { RtcVideoView } from '@/components/room/RtcVideoView';
import { colors } from '@/theme/dark';
import type { Seat } from '@/types';

/**
 * Live vertical: hasta 2 invitados en recuadros pequeños a la derecha (sobre el vídeo del anfitrión).
 * Cada invitado enciende o apaga su cámara y micrófono con los botones de la barra de abajo.
 */
export const VerticalGuests = ({
  roomId,
  seats,
  meId,
  canInvite,
  onSeatPress,
  onSeatLongPress,
}: {
  roomId: string;
  seats: Seat[];
  meId: string;
  canInvite: boolean;
  onSeatPress: (seat: Seat) => void;
  onSeatLongPress: (seat: Seat) => void;
}) => {
  const guests = seats.slice(1, 3);
  const iAmSeated = seats.some((s) => s.user?.id === meId);
  return (
    <View style={styles.col} pointerEvents="box-none">
      {guests.map((seat) => {
        const user = seat.user;
        if (!user) {
          // Recuadro vacío: el anfitrión invita (mantener presionado) y los demás piden unirse.
          if (iAmSeated && !canInvite) return null;
          return (
            <Pressable
              key={seat.index}
              onPress={() => (canInvite ? onSeatLongPress(seat) : onSeatPress(seat))}
              onLongPress={() => onSeatLongPress(seat)}
              style={[styles.tile, styles.empty]}
              accessibilityRole="button"
              accessibilityLabel={seat.isLocked ? 'Lugar de invitado bloqueado' : 'Unirse como invitado'}
            >
              <Ionicons name={seat.isLocked ? 'lock-closed' : 'person-add'} size={22} color={colors.goldLight} />
              <Text style={styles.emptyText}>{seat.isLocked ? 'Bloqueado' : canInvite ? 'Invitar' : 'Unirse'}</Text>
            </Pressable>
          );
        }
        const isMe = user.id === meId;
        return (
          <Pressable
            key={seat.index}
            onPress={() => onSeatPress(seat)}
            onLongPress={() => onSeatLongPress(seat)}
            style={[styles.tile, styles.filled]}
            accessibilityRole="button"
            accessibilityLabel={`Invitado ${user.displayName}`}
          >
            <RtcVideoView roomId={roomId} user={user} isLocal={isMe} cameraOn={seat.cameraOn} overlay style={StyleSheet.absoluteFill} />
            <GiftCountPill userId={user.id} style={styles.gift} />
            <View style={styles.label}>
              <Ionicons name={seat.isMuted || !seat.micOn ? 'mic-off' : 'mic'} size={11} color={seat.isMuted || !seat.micOn ? colors.danger : '#fff'} />
              <Text style={styles.name} numberOfLines={1}>
                {user.displayName}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  col: { position: 'absolute', right: 10, bottom: 72, gap: 10, zIndex: 20 },
  tile: { width: 100, height: 132, borderRadius: 14, overflow: 'hidden', borderWidth: 2 },
  filled: { borderColor: '#A78BFA', backgroundColor: '#1F1235' },
  empty: { borderColor: 'rgba(255,255,255,0.35)', borderStyle: 'dashed', backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', gap: 4 },
  emptyText: { color: colors.goldLight, fontSize: 12, fontWeight: '800' },
  gift: { position: 'absolute', top: 5, right: 5 },
  label: { position: 'absolute', left: 5, right: 5, bottom: 5, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  name: { color: '#fff', fontSize: 11, fontWeight: '700', flex: 1 },
});
