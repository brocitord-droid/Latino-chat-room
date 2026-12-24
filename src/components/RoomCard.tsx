import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { enterRoom } from '@/services/roomNavigation';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { CountryFlag, PressableScale } from '@/components/ui';
import { colors, gradients, radius } from '@/theme';
import type { RoomSummary } from '@/types';
import { formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

const MODE_LABEL: Record<RoomSummary['mode'], { label: string; icon: 'mic' | 'videocam' | 'phone-portrait' }> = {
  multi_audio: { label: 'Voz', icon: 'mic' },
  multi_camera: { label: 'Cámaras', icon: 'videocam' },
  vertical_live: { label: 'LIVE', icon: 'phone-portrait' },
};

export const RoomCard = ({ room, width }: { room: RoomSummary; width: number }) => {
  const mode = MODE_LABEL[room.mode];
  return (
    <PressableScale
      onPress={() => void enterRoom(room.id)}
      style={[styles.card, { width }]}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={`Entrar a ${room.title}`}
    >
      <Image source={{ uri: room.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} cachePolicy="memory-disk" recyclingKey={room.id} />
      {/* Brillo superior tipo cristal */}
      <LinearGradient colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} style={styles.sheen} pointerEvents="none" />
      <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(11,6,20,0.9)']} style={StyleSheet.absoluteFill} />
      <View style={styles.top}>
        {room.kind === 'reports' ? (
          <LinearGradient colors={gradients.gold} style={styles.mode}>
            <Ionicons name="flag" size={11} color="#2A1A00" />
            <Text style={[styles.modeText, styles.reportsText]}>REPORTES</Text>
          </LinearGradient>
        ) : (
          <LinearGradient colors={room.mode === 'vertical_live' ? gradients.live : gradients.purple} style={styles.mode}>
            <Ionicons name={mode.icon} size={11} color="#fff" />
            <Text style={styles.modeText}>{mode.label}</Text>
          </LinearGradient>
        )}
        {room.isHouse ? (
          <View style={styles.house}>
            <Text style={styles.houseText}><Glyph e="🏠" /> Oficial</Text>
          </View>
        ) : null}
        {room.isPkActive ? (
          <View style={styles.pk}>
            <Text style={styles.pkText}><Glyph e="⚔" /> PK</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.bottom}>
        <Text style={styles.title} numberOfLines={1}>
          {room.title}
        </Text>
        <View style={styles.meta}>
          <Image source={{ uri: room.host.avatarUrl }} style={styles.hostAvatar} contentFit="cover" cachePolicy="memory-disk" />
          <Text style={styles.host} numberOfLines={1}>
            {room.host.displayName}
          </Text>
          <CountryFlag code={room.country} />
          <View style={{ flex: 1 }} />
          <Ionicons name="people" size={12} color={colors.goldLight} />
          <Text style={styles.viewers}>{formatNumber(room.viewerCount)}</Text>
        </View>
      </View>
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  card: { height: 200, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.surface },
  sheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '38%' },
  top: { flexDirection: 'row', justifyContent: 'space-between', padding: 8 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  modeText: { color: '#fff', fontWeight: '800', fontSize: 10 },
  reportsText: { color: '#2A1A00', letterSpacing: 0.5 },
  house: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: colors.glassGoldBorder },
  houseText: { color: colors.goldLight, fontWeight: '800', fontSize: 10 },
  pk: { backgroundColor: 'rgba(244,63,94,0.9)', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  pkText: { color: '#fff', fontWeight: '900', fontSize: 10 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, gap: 6 },
  title: { color: '#fff', fontWeight: '800', fontSize: 14 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hostAvatar: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.gold },
  host: { color: colors.textSecondary, fontSize: 11, maxWidth: 70 },
  viewers: { color: colors.goldLight, fontSize: 11, fontWeight: '700' },
});
