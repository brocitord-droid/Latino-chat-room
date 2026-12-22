import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, IconButton, Sheet } from '@/components/ui';
import { colors, radius } from '@/theme/dark';
import type { DjState, PublicUser } from '@/types';
import { formatDuration } from '@/utils';

interface DjSheetProps {
  visible: boolean;
  onClose: () => void;
  dj: DjState;
  me: PublicUser;
  djUser: PublicUser | null;
  onBecomeDj: () => void;
  onLeaveDj: () => void;
  onPlayTrack: (index: number) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onVolume: (volume: number) => void;
}

/** Reproductor DJ: la música se mezcla en el canal RTC para que toda la sala la escuche. */
export const DjSheet = ({ visible, onClose, dj, me, djUser, onBecomeDj, onLeaveDj, onPlayTrack, onTogglePlay, onNext, onVolume }: DjSheetProps) => {
  const isDj = dj.djUserId === me.id;
  const track = dj.queue[dj.currentIndex];
  const progress = track ? Math.min(1, dj.positionSec / track.durationSec) : 0;

  return (
    <Sheet visible={visible} onClose={onClose} title="🎧 DJ de la sala">
      <View style={styles.now}>
        <Text style={styles.label}>{djUser ? `DJ: ${djUser.displayName}` : 'Nadie está pinchando'}</Text>
        <Text style={styles.title} numberOfLines={1}>
          {track ? track.title : 'Sin canción'}
        </Text>
        <Text style={styles.artist}>{track?.artist ?? '—'}</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.times}>
          <Text style={styles.time}>{formatDuration(dj.positionSec)}</Text>
          <Text style={styles.time}>{formatDuration(track?.durationSec ?? 0)}</Text>
        </View>
        {isDj ? (
          <View style={styles.controls}>
            <IconButton icon="volume-low" label="Bajar volumen" onPress={() => onVolume(Math.max(0, Math.round((dj.volume - 0.1) * 10) / 10))} />
            <IconButton icon={dj.isPlaying ? 'pause' : 'play'} size={56} active label="Reproducir o pausar" onPress={onTogglePlay} />
            <IconButton icon="play-skip-forward" label="Siguiente" onPress={onNext} />
            <IconButton icon="volume-high" label="Subir volumen" onPress={() => onVolume(Math.min(1, Math.round((dj.volume + 0.1) * 10) / 10))} />
          </View>
        ) : null}
        {isDj ? <Text style={styles.volume}>Volumen {Math.round(dj.volume * 100)}%</Text> : null}
      </View>

      {isDj ? (
        <ScrollView style={styles.queue}>
          {dj.queue.map((t, i) => (
            <Pressable key={t.id} onPress={() => onPlayTrack(i)} style={[styles.track, i === dj.currentIndex && styles.trackActive]}>
              <Ionicons name={i === dj.currentIndex && dj.isPlaying ? 'musical-notes' : 'musical-note'} size={18} color={colors.gold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.trackTitle}>{t.title}</Text>
                <Text style={styles.trackArtist}>{t.artist}</Text>
              </View>
              <Text style={styles.time}>{formatDuration(t.durationSec)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={{ marginTop: 12 }}>
        {isDj ? (
          <Button title="Dejar de ser DJ" variant="ghost" onPress={onLeaveDj} />
        ) : (
          <Button title={dj.djUserId ? 'Tomar el control del DJ' : 'Ser DJ'} icon="disc" onPress={onBecomeDj} />
        )}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  now: { alignItems: 'center', gap: 4 },
  label: { color: colors.purpleLight, fontWeight: '700', fontSize: 12 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  artist: { color: colors.textSecondary },
  progressBar: { alignSelf: 'stretch', height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', marginTop: 10 },
  progressFill: { height: 5, borderRadius: 3, backgroundColor: colors.gold },
  times: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: colors.textMuted, fontSize: 11 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 },
  volume: { color: colors.textMuted, fontSize: 12 },
  queue: { maxHeight: 200, marginTop: 10 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md },
  trackActive: { backgroundColor: 'rgba(245,197,66,0.12)' },
  trackTitle: { color: colors.text, fontWeight: '700' },
  trackArtist: { color: colors.textMuted, fontSize: 12 },
});
