import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { AnimatedSticker } from '@/components/room/AnimatedSticker';
import { RtcVideoView } from '@/components/room/RtcVideoView';
import { SEAT_STICKERS } from '@/constants/catalog';
import { Avatar } from '@/components/ui';
import { fetchSeats, getRoom } from '@/services/roomService';
import { colors } from '@/theme/dark';
import type { PublicUser, Seat } from '@/types';

/** Asientos de la sala rival (se actualizan cada pocos segundos durante el PK). */
const useOpponentSeats = (roomId: string | null) => {
  const [seats, setSeats] = useState<Seat[]>([]);
  useEffect(() => {
    if (!roomId) return undefined;
    let alive = true;
    const load = async () => {
      try {
        const room = await getRoom(roomId);
        if (!room || !alive) return;
        const s = await fetchSeats(room);
        if (alive) setSeats(s);
      } catch {
        // seguimos con lo último que tengamos
      }
    };
    void load();
    const t = setInterval(() => void load(), 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [roomId]);
  return seats;
};

type Video = { roomId: string; meId: string; exChannelId?: string | null } | null;

const SeatTile = ({ seat, w, h, big, hostLabel, onPress, video }: { seat: Seat | undefined; w: number; h: number; big?: boolean; hostLabel?: boolean; onPress?: () => void; video?: Video }) => {
  const u: PublicUser | null = seat?.user ?? null;
  const showVideo = !!(video && u && seat?.cameraOn);
  const sticker = seat?.stickerId ? SEAT_STICKERS.find((x) => x.id === seat.stickerId) : null;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.tile, { width: w, height: h }, big && styles.bigTile]} accessibilityLabel={u ? u.displayName : 'Asiento libre'}>
      {showVideo && u && video ? <RtcVideoView roomId={video.roomId} user={u} isLocal={!video.exChannelId && u.id === video.meId} cameraOn exChannelId={video.exChannelId} style={StyleSheet.absoluteFill} /> : null}
      {seat && !big ? <Text style={styles.num}>{seat.index}</Text> : null}
      {u ? (
        <>
          {showVideo ? <View style={{ flex: 1 }} /> : <Avatar uri={u.avatarUrl} size={Math.min(w, h) * (big ? 0.62 : 0.56)} frameId={u.frameId} />}
          <Text style={[styles.name, big && { fontSize: 12 }]} numberOfLines={1}>
            
            {u.displayName}
          </Text>
          {seat && (seat.isMuted || !seat.micOn) ? <Ionicons name="mic-off" size={11} color={colors.danger} style={styles.mic} /> : null}
        </>
      ) : (
        <View style={styles.plus}>
          <Ionicons name={seat?.isLocked ? 'lock-closed' : 'add'} size={16} color={colors.goldLight} />
        </View>
      )}
      {sticker ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', zIndex: 30 }]}><AnimatedSticker sticker={sticker} size={Math.min(w, h) * 0.6} key={`${seat?.stickerExpiresAt}`} /></View> : null}
    </Pressable>
  );
};

const emptyAt = (i: number): Seat => ({ index: i, user: null, isLocked: false, isMuted: false, micOn: false, cameraOn: false, stickerId: null, stickerExpiresAt: null, reaction: null, reactionExpiresAt: null } as unknown as Seat);

/** Una mitad: anfitrión grande (2×2) + 2 asientos a su lado + filas de 3. */
const Half = ({ seats, width, tint, onSeatPress, video, hostOnlyVideo }: { seats: Seat[]; width: number; tint: readonly [string, string]; onSeatPress?: (s: Seat) => void; video?: Video; hostOnlyVideo?: boolean }) => {
  const t = Math.floor(width / 3);
  const rest = [3, 4, 5, 6, 7, 8];
  return (
    <View style={{ width }}>
      <LinearGradient colors={tint} style={StyleSheet.absoluteFill} />
      <View style={{ flexDirection: 'row' }}>
        <SeatTile seat={seats[0]} video={video} w={t * 2} h={t * 2} big hostLabel onPress={seats[0] && onSeatPress ? () => onSeatPress(seats[0]) : undefined} />
        <View>
          <SeatTile seat={seats[1]} video={hostOnlyVideo ? null : video} w={t} h={t} onPress={seats[1] && onSeatPress ? () => onSeatPress(seats[1]) : undefined} />
          <SeatTile seat={seats[2]} video={hostOnlyVideo ? null : video} w={t} h={t} onPress={seats[2] && onSeatPress ? () => onSeatPress(seats[2]) : undefined} />
        </View>
      </View>
      <View style={styles.wrap}>
        {rest.map((i) => (
          <SeatTile key={i} seat={seats[i] ?? emptyAt(i)} video={hostOnlyVideo ? null : video} w={t} h={t} onPress={seats[i] && onSeatPress ? () => onSeatPress(seats[i]) : undefined} />
        ))}
      </View>
    </View>
  );
};

/** PK: las dos salas unidas, mi equipo a la izquierda y el adversario a la derecha. Chat y regalos siguen separados. */
export const PkStage = ({ seats, roomId, meId, opponentRoomId, onSeatPress, controls }: { seats: Seat[]; roomId: string; meId: string; opponentRoomId: string | null; onSeatPress: (s: Seat) => void; controls?: ReactNode }) => {
  const { width } = useWindowDimensions();
  const w = Math.min(width, 720);
  const half = Math.floor(w / 2) - 2;
  const theirs = useOpponentSeats(opponentRoomId);
  return (
    <View style={[styles.stage, { width: w }]}>
      <View style={styles.labels}>
        <Text style={[styles.team, { color: '#FFD27A' }]}>Mi equipo</Text>
        {controls}
        <Text style={[styles.team, { color: '#7DD3FC' }]}>Adversario</Text>
      </View>
      <View style={styles.row}>
        <Half seats={seats} width={half} tint={['rgba(180,90,20,0.55)', 'rgba(120,40,10,0.45)']} onSeatPress={onSeatPress} video={{ roomId, meId }} />
        <View style={styles.divider} />
        {/* Del rival llega la imagen de su anfitrión (si su sala es multi-cámara y tiene la cámara encendida). */}
        <Half seats={theirs} width={half} tint={['rgba(20,90,200,0.55)', 'rgba(10,40,120,0.45)']} video={{ roomId, meId, exChannelId: opponentRoomId }} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stage: { alignSelf: 'center', marginTop: 4 },
  labels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, marginBottom: 4 },
  team: { fontWeight: '900', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'center' },
  divider: { width: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' },
  bigTile: { borderColor: 'rgba(255,210,122,0.8)', borderWidth: 1.5 },
  num: { position: 'absolute', top: 3, left: 5, color: '#fff', fontSize: 10.5, fontWeight: '900' },
  name: { color: '#fff', fontSize: 10, fontWeight: '700', maxWidth: '92%', marginTop: 2 },
  mic: { position: 'absolute', top: 4, right: 4 },
  plus: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
});
