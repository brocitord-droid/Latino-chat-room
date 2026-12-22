import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { memo, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Chip, Sheet, showToast } from '@/components/ui';
import { SUGGESTED_VIDEOS, clearRoomVideo, fetchSuggestedVideos, searchVideos, setRoomVideo, type VideoFilter } from '@/services/videoService';
import { colors, radius } from '@/theme/dark';
import { VIDEO_SEAT_COUNTS, type RoomVideo, type VideoItem } from '@/types';

const FILTERS: { id: VideoFilter; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'live', label: 'En vivo' },
  { id: 'music', label: 'Música' },
];

/** Fila de resultado (componente fijo: no se vuelve a montar en cada render, así el toque nunca se pierde). */
const VideoRow = memo(({ item, busy, disabled, onPick }: { item: VideoItem; busy: boolean; disabled: boolean; onPick: (item: VideoItem) => void }) => (
  <Pressable
    onPress={() => onPick(item)}
    disabled={disabled}
    style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}
    accessibilityRole="button"
    accessibilityLabel={`Poner ${item.title}${item.isLive ? ', en vivo' : ''}`}
  >
    <View style={styles.thumb}>
      {item.thumbnail ? <Image source={{ uri: item.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Ionicons name="radio" size={26} color={colors.textMuted} />}
      {item.isLive ? (
        <View style={styles.live}>
          <Text style={styles.liveText}>EN VIVO</Text>
        </View>
      ) : item.durationText ? (
        <View style={styles.dur}>
          <Text style={styles.durText}>{item.durationText}</Text>
        </View>
      ) : null}
    </View>
    <View style={styles.meta}>
      <Text style={styles.title} numberOfLines={2}>
        {item.title}
      </Text>
      <Text style={styles.channel} numberOfLines={1}>
        {item.channel}
      </Text>
    </View>
    <View style={styles.put}>{busy ? <ActivityIndicator color="#2A1A00" size="small" /> : <Text style={styles.putText}>Poner</Text>}</View>
  </Pressable>
));
VideoRow.displayName = 'VideoRow';

/** Elegir video de YouTube para la sala (solo anfitrión o moderador). Se busca por nombre, sin pegar enlaces. */
export const VideoPickerSheet = ({
  visible,
  onClose,
  roomId,
  current,
  roomSeatCount,
  meId,
}: {
  visible: boolean;
  onClose: () => void;
  roomId: string;
  current: RoomVideo | null;
  roomSeatCount: number;
  meId: string;
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<VideoFilter>('all');
  const [results, setResults] = useState<VideoItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [suggested, setSuggested] = useState<VideoItem[]>(SUGGESTED_VIDEOS);
  const [seats, setSeats] = useState<number>(current?.seatCount ?? 8);
  const [busyId, setBusyId] = useState<string | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    if (!visible) return;
    setSeats(current?.seatCount ?? 8);
    void fetchSuggestedVideos().then((items) => {
      if (items.length) setSuggested(items);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const run = async (q = query, f = filter) => {
    if (!q.trim()) {
      setResults(null);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    try {
      const items = await searchVideos(q, f);
      if (id === reqId.current) setResults(items);
    } catch {
      if (id === reqId.current) {
        setResults([]);
        showToast('No se pudo buscar. Revisa tu conexión e inténtalo otra vez.', 'error');
      }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  };

  const onPick = (item: VideoItem) => {
    void pick(item).catch((e: unknown) => {
      setBusyId(null);
      showToast(`No se pudo poner el video: ${e instanceof Error ? e.message : 'error'}`, 'error');
    });
  };

  const pick = async (item: VideoItem) => {
    let chosen = item;
    if (!chosen.videoId) {
      // Sugerido sin ID fijo: buscamos la transmisión en vivo ahora.
      setBusyId(item.title);
      const found = (await searchVideos(`${item.channel} ${item.title}`, 'live').catch(() => []))[0];
      if (!found) {
        setBusyId(null);
        showToast('Esa transmisión no está en vivo ahora mismo.', 'info');
        return;
      }
      chosen = found;
    }
    setBusyId(chosen.videoId);
    showToast('Poniendo el video…', 'info');
    const err = await setRoomVideo(roomId, chosen, seats, roomSeatCount, meId);
    setBusyId(null);
    if (err) return showToast(err, 'error');
    showToast('🎬 Video puesto para toda la sala', 'success');
    onClose();
  };

  const remove = async () => {
    setBusyId('__clear');
    const r = await clearRoomVideo(roomId);
    setBusyId(null);
    if (r.error) return showToast(r.error, 'error');
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Video para la sala" scroll maxHeight="90%">
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Busca por nombre: canción, artista, radio…"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          returnKeyType="search"
          onSubmitEditing={() => void run()}
          maxLength={100}
        />
        {query ? (
          <Pressable onPress={() => { setQuery(''); setResults(null); }} hitSlop={8} accessibilityLabel="Borrar búsqueda">
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            active={filter === f.id}
            onPress={() => {
              setFilter(f.id);
              if (query.trim()) void run(query, f.id);
            }}
          />
        ))}
        <View style={{ flex: 1 }} />
        <Button small title="Buscar" icon="search" onPress={() => void run()} disabled={!query.trim()} />
      </View>

      <Text style={styles.label}>Asientos de audio con video</Text>
      <View style={styles.chips}>
        {VIDEO_SEAT_COUNTS.map((n) => (
          <Chip key={n} label={`${n}`} active={seats === n} onPress={() => setSeats(n)} />
        ))}
      </View>
      <Text style={styles.note}>Los asientos de más se quitan. Al quitar el video vuelve a sala de voz.</Text>

      {current ? (
        <View style={styles.now}>
          <Ionicons name="tv" size={16} color={colors.gold} />
          <Text style={styles.nowText} numberOfLines={1}>
            Ahora: {current.title}
          </Text>
          <Button small variant="danger" title="Quitar video" loading={busyId === '__clear'} onPress={() => void remove()} />
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.gold} style={{ marginVertical: 16 }} /> : null}
      {results && !loading ? (
        <>
          <Text style={styles.label}>Resultados</Text>
          {results.length ? results.map((r) => <VideoRow key={r.videoId} item={r} busy={busyId === r.videoId} disabled={busyId !== null} onPick={onPick} />) : <Text style={styles.note}>No encontramos nada. Prueba con otras palabras.</Text>}
        </>
      ) : null}

      <Text style={styles.label}>Sugeridos para ti</Text>
      {suggested.map((s, i) => (
        <VideoRow key={s.videoId || `s${i}`} item={s} busy={busyId !== null && (busyId === s.videoId || busyId === s.title)} disabled={busyId !== null} onPick={onPick} />
      ))}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: colors.glassBorder },
  input: { flex: 1, color: colors.text, fontSize: 15 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  label: { color: colors.gold, fontWeight: '800', marginTop: 14, marginBottom: 6 },
  note: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  now: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 10, borderRadius: radius.md, backgroundColor: 'rgba(245,197,66,0.1)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  nowText: { flex: 1, color: colors.text, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  thumb: { width: 120, height: 68, borderRadius: 10, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  live: { position: 'absolute', left: 5, bottom: 5, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: '#E11D2E' },
  liveText: { color: '#fff', fontSize: 9.5, fontWeight: '900' },
  dur: { position: 'absolute', right: 5, bottom: 5, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.8)' },
  durText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  meta: { flex: 1, gap: 2 },
  title: { color: colors.text, fontWeight: '700', fontSize: 13.5 },
  channel: { color: colors.textSecondary, fontSize: 12 },
  put: { minWidth: 58, height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  putText: { color: '#2A1A00', fontWeight: '900', fontSize: 12.5 },
});
