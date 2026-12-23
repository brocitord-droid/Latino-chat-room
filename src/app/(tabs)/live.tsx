import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraGrid } from '@/components/room/CameraGrid';
import { GiftCounterContext } from '@/components/room/GiftCounter';
import { SeatGrid } from '@/components/room/SeatGrid';
import { showToast } from '@/components/ui';
import { CAMERA_DESIGNS, cameraRects, seatCountLabel, type CameraDesign } from '@/constants/cameraLayouts';
import { computeLayout, layoutFits, type SeatLayout, type SeatShape } from '@/constants/seatLayouts';
import { toPublicUser } from '@/services/authService';
import { ensurePermission, pickImage } from '@/services/deviceService';
import { setRoomPassword } from '@/services/roomAccessService';
import { createRoom, emptySeat, updateRoomConfig } from '@/services/roomService';
import { uploadImage } from '@/services/socialService';
import { leaveMinimizedRoomFor } from '@/services/roomNavigation';
import { trackMission, useApp } from '@/store/appStore';
import { colors, ForceDarkPalette, radius } from '@/theme/dark';
import { coverFor } from '@/utils';
import { DriftingLayer } from '@/components/room/DriftingLayer';
import { TEXTURES } from '@/constants/textures';
import type { RoomMode, Seat } from '@/types';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const noop = () => undefined;
const EMPTY_TOTALS: Record<string, number> = {};
const TITLE_MAX = 30;

const MODES: { id: RoomMode; title: string; icon: IconName; counts: number[] }[] = [
  { id: 'multi_audio', title: 'Audio en vivo', icon: 'mic', counts: [5, 10, 15, 20] },
  { id: 'multi_camera', title: 'Multi-cámara', icon: 'videocam', counts: [4, 8, 12, 15] },
  { id: 'vertical_live', title: 'Solo en vivo', icon: 'play', counts: [1] },
];

/** Tarjetas del carrusel de diseños (colores e iconos propios de cada una). */
type DesignCard = { key: string; label: string; icon: IconName; colors: [string, string] };
const AUDIO_CARDS: (DesignCard & { layout: SeatLayout; shape: SeatShape })[] = [
  { key: 'grid', layout: 'grid', shape: 'circle', label: 'Clásico', icon: 'grid', colors: ['#7C3AED', '#3B82F6'] },
  { key: 'heart', layout: 'circle', shape: 'heart', label: 'Sala de cita', icon: 'heart', colors: ['#F472B6', '#BE185D'] },
  { key: 'circle', layout: 'circle', shape: 'circle', label: 'Círculo', icon: 'ellipse-outline', colors: ['#F59E0B', '#B45309'] },
  { key: 'pyramid', layout: 'pyramid', shape: 'circle', label: 'Pirámide', icon: 'triangle', colors: ['#22C55E', '#15803D'] },
  { key: 'stage', layout: 'stage', shape: 'circle', label: 'Escenario', icon: 'musical-notes', colors: ['#06B6D4', '#1E40AF'] },
  { key: 'arc', layout: 'arc', shape: 'circle', label: 'Arco', icon: 'radio', colors: ['#EF4444', '#7F1D1D'] },
  { key: 'heart-grid', layout: 'grid', shape: 'heart', label: 'Corazones', icon: 'heart-circle', colors: ['#E879F9', '#7E22CE'] },
];
const CAMERA_CARDS: Record<CameraDesign, { icon: IconName; colors: [string, string] }> = {
  grid: { icon: 'apps', colors: ['#7C3AED', '#3B82F6'] },
  spotlight: { icon: 'person', colors: ['#F59E0B', '#B45309'] },
  mosaic: { icon: 'albums', colors: ['#EC4899', '#7E22CE'] },
};

/** Dibujo en miniatura del diseño (los puntos se colocan igual que en la sala). */
const MiniSeats = ({ layout, shape, count, accent }: { layout: SeatLayout; shape: SeatShape; count: number; accent: string }) => {
  const W = 300;
  const MW = 66;
  const MH = 40;
  let pts: { x: number; y: number; host?: boolean }[] = [];
  let r = 5;
  if (layout === 'grid') {
    const cols = 5;
    const rows = Math.ceil(count / cols);
    const step = Math.min(MW / cols, MH / rows);
    r = Math.max(2.5, step * 0.34);
    pts = Array.from({ length: count }, (_, i) => ({ x: (MW - step * cols) / 2 + step * ((i % cols) + 0.5), y: (MH - step * rows) / 2 + step * (Math.floor(i / cols) + 0.5), host: i === 0 }));
  } else {
    const lay = computeLayout(layout, count, W);
    const k = Math.min(MW / W, MH / Math.max(lay.height, 1));
    r = Math.max(2.5, (lay.size / 2) * k);
    const offY = (MH - lay.height * k) / 2;
    const offX = (MW - W * k) / 2;
    pts = lay.points.map((p, i) => ({ x: offX + p.x * k, y: offY + p.y * k, host: i === 0 }));
  }
  return (
    <View style={{ width: MW, height: MH }}>
      {pts.map((p, i) => {
        const rr = p.host ? r * 1.35 : r;
        return shape === 'heart' && !p.host ? (
          <Ionicons key={i} name="heart" size={rr * 2.3} color={accent} style={{ position: 'absolute', left: p.x - rr * 1.15, top: p.y - rr * 1.15 }} />
        ) : (
          <View key={i} style={{ position: 'absolute', left: p.x - rr, top: p.y - rr, width: rr * 2, height: rr * 2, borderRadius: rr, backgroundColor: p.host ? colors.gold : 'rgba(255,255,255,0.15)', borderWidth: 1, borderColor: p.host ? '#FFF3C4' : accent }} />
        );
      })}
    </View>
  );
};

const MiniCams = ({ design, count, accent }: { design: CameraDesign; count: number; accent: string }) => {
  const { rects, height } = cameraRects(design, count, 300, 400);
  const k = Math.min(66 / 300, 40 / Math.max(height, 1));
  const offX = (66 - 300 * k) / 2;
  const offY = (40 - height * k) / 2;
  return (
    <View style={{ width: 66, height: 40 }}>
      {rects.map((r, i) => (
        <View key={i} style={{ position: 'absolute', left: offX + r.x * k, top: offY + r.y * k, width: Math.max(2, r.w * k - 1.5), height: Math.max(2, r.h * k - 1.5), borderRadius: 2, backgroundColor: i === 0 ? 'rgba(245,197,66,0.55)' : 'rgba(255,255,255,0.14)', borderWidth: 0.8, borderColor: i === 0 ? colors.gold : accent }} />
      ))}
    </View>
  );
};

/** Tarjeta de cristal (glass) con el dibujo del diseño. */
const DesignTile = ({ label, accent, active, disabled, onPress, children }: { label: string; accent: string; active: boolean; disabled?: boolean; onPress: () => void; children: React.ReactNode }) => (
  <Pressable onPress={onPress} disabled={disabled} style={[styles.tile, active && styles.tileOn, disabled && { opacity: 0.35 }]} accessibilityRole="button" accessibilityState={{ selected: active, disabled }} accessibilityLabel={label}>
    <LinearGradient colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.02)']} style={styles.tileSheen} pointerEvents="none" />
    <LinearGradient colors={[accent + '55', 'transparent']} start={{ x: 0.5, y: 1 }} end={{ x: 0.5, y: 0 }} style={styles.tileGlow} pointerEvents="none" />
    {children}
    <Text style={[styles.tileText, active && { color: colors.goldLight }]} numberOfLines={1}>
      {label}
    </Text>
    {disabled ? <Ionicons name="lock-closed" size={11} color="#fff" style={styles.tileLock} /> : null}
  </Pressable>
);

export default function GoLiveScreen() {
  const profile = useApp((s) => s.user);
  const host = useMemo(() => (profile ? toPublicUser(profile) : null), [profile]);
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const [mode, setMode] = useState<RoomMode>('multi_audio');
  const [seatCount, setSeatCount] = useState(10);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [cardKey, setCardKey] = useState('grid');
  const [camDesign, setCamDesign] = useState<CameraDesign>('grid');
  const [bgUri, setBgUri] = useState<string | null>(null);
  // Portada: la foto de la sala en la lista de salas.
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [code, setCode] = useState('');

  const current = MODES.find((m) => m.id === mode)!;
  const count = current.counts.includes(seatCount) ? seatCount : current.counts[current.counts.length > 1 ? 1 : 0];
  const card = AUDIO_CARDS.find((c) => c.key === cardKey) ?? AUDIO_CARDS[0];
  // Si el diseño no sirve para ese número de asientos, se usa el clásico (con la misma forma).
  const effLayout: SeatLayout = mode === 'multi_audio' && layoutFits(card.layout, count) ? card.layout : 'grid';
  const shape: SeatShape = card.shape;
  const roomTitle = title.trim() || `Sala de ${profile?.displayName ?? ''}`;

  // Asientos de muestra: tú en el asiento 1 y el resto libres. Se dibujan con los mismos componentes de la sala.
  const seats: Seat[] = useMemo(
    () => Array.from({ length: mode === 'vertical_live' ? 1 : count }, (_, i) => (i === 0 && host ? { ...emptySeat(0), user: host, micOn: true } : emptySeat(i))),
    [count, host, mode],
  );
  const seatsMaxH = Math.round(H * 0.35);

  const start = async () => {
    if (!profile) return;
    // Solo una sala a la vez: si tienes otra minimizada, se cierra (si es tuya) o sales de ella.
    if (!(await leaveMinimizedRoomFor(null))) return;
    if (!(await ensurePermission('microphone'))) {
      showToast('Necesitas permitir el micrófono para transmitir.', 'error');
      return;
    }
    if (mode !== 'multi_audio' && !(await ensurePermission('camera'))) {
      showToast('Necesitas permitir la cámara para este modo.', 'error');
      return;
    }
    if (isPrivate && !/^\d{6}$/.test(code)) {
      showToast('La contraseña de la sala privada debe tener 6 dígitos.', 'error');
      return;
    }
    setLoading(true);
    try {
      const room = await createRoom({
        title: roomTitle,
        mode,
        seatCount: count,
        tags: ['Charla'],
        host: toPublicUser(profile),
        announcement: '¡Bienvenidos! Respeta a todos 💛',
        seatLayout: effLayout,
        seatShape: shape,
        cameraLayout: camDesign,
      });
      if (isPrivate) {
        const r = await setRoomPassword(room.id, code);
        if (!r.ok) showToast(r.error ?? 'No se pudo poner la contraseña', 'error');
      }
      if (bgUri || coverUri) {
        try {
          const [bgUrl, coverUrl] = await Promise.all([
            bgUri ? uploadImage('rooms', bgUri, profile.id) : Promise.resolve(null),
            coverUri ? uploadImage('rooms', coverUri, profile.id) : Promise.resolve(null),
          ]);
          await updateRoomConfig(room.id, { ...(bgUrl ? { backgroundUrl: bgUrl } : {}), ...(coverUrl ? { coverUrl } : {}) });
        } catch {
          showToast('No se pudo subir la foto; puedes cambiarla dentro de la sala.', 'error');
        }
      }
      trackMission('m-live', 1);
      router.push(`/room/${room.id}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo crear la sala', 'error');
    } finally {
      setLoading(false);
    }
  };

  const chooseCover = async () => {
    const uri = await pickImage();
    if (uri) setCoverUri(uri);
  };

  const chooseBg = async () => {
    const uri = await pickImage();
    if (uri) setBgUri(uri);
  };

  return (
    <ForceDarkPalette>
    <View style={styles.root}>
      {/* Fondo: exactamente el mismo que tendrá la sala. */}
      {bgUri ? (
        <View style={StyleSheet.absoluteFill}>
          <Image source={{ uri: bgUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient colors={['rgba(5,2,12,0.45)', 'rgba(5,2,12,0.15)', 'rgba(5,2,12,0.75)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
        </View>
      ) : (
        <>
          <Image source={{ uri: coverFor(roomTitle) }} style={[StyleSheet.absoluteFill, { opacity: 0.25 }]} blurRadius={20} />
          <LinearGradient colors={['rgba(26,11,51,0.85)', 'rgba(11,6,20,0.95)', '#05020C']} style={StyleSheet.absoluteFill} />
          <DriftingLayer source={TEXTURES.roomBokeh} opacity={0.45} />
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'transparent', 'rgba(0,0,0,0.55)']} locations={[0, 0.18, 0.7, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        </>
      )}

      <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 100 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Cabecera igual a la de la sala, pero editable: toca la foto para poner el fondo y escribe el título. */}
        <View style={styles.header}>
          <View style={styles.hostPill}>
            <Pressable onPress={chooseCover} onLongPress={() => setCoverUri(null)} style={styles.cover} accessibilityRole="button" accessibilityLabel="Elegir la foto de portada de la sala">
              <View style={styles.coverClip}>
                {coverUri || host?.avatarUrl ? <Image source={{ uri: coverUri ?? host?.avatarUrl ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              </View>
              <View style={styles.camBadge}>
                <Ionicons name="camera" size={10} color="#fff" />
              </View>
            </Pressable>
            <View style={{ width: 150 }}>
              <TextInput
                style={styles.titleInput}
                placeholder={`Sala de ${profile?.displayName ?? ''}`}
                placeholderTextColor="rgba(255,255,255,0.85)"
                value={title}
                onChangeText={(t) => setTitle(t.slice(0, TITLE_MAX))}
                maxLength={TITLE_MAX}
                accessibilityLabel="Título de la sala"
              />
              <Text style={styles.roomSub}>
                ID ······ · {title.length}/{TITLE_MAX}
              </Text>
            </View>
            {isPrivate ? <Ionicons name="lock-closed" size={13} color={colors.goldLight} /> : <Ionicons name="pencil" size={12} color="rgba(255,255,255,0.6)" />}
          </View>
          <View style={styles.headerRight}>
            <Ionicons name="trophy" size={18} color={colors.gold} style={{ paddingHorizontal: 4 }} />
            <View style={styles.viewers}>
              <Ionicons name="people" size={14} color="#fff" />
              <Text style={styles.viewersText}>1</Text>
            </View>
            <Pressable onPress={() => router.navigate('/')} hitSlop={10} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Ionicons name="close" size={20} color="#fff" />
            </Pressable>
          </View>
        </View>

        <View style={styles.privRow}>
          <Pressable onPress={() => setIsPrivate((v) => !v)} style={[styles.chip, isPrivate && styles.chipOn]} accessibilityRole="switch" accessibilityState={{ checked: isPrivate }}>
            <Ionicons name={isPrivate ? 'lock-closed' : 'lock-open'} size={13} color={isPrivate ? '#2A1A00' : '#fff'} />
            <Text style={[styles.chipText, isPrivate && { color: '#2A1A00' }]}>{isPrivate ? 'Privada' : 'Pública'}</Text>
          </Pressable>
          <Pressable onPress={chooseBg} onLongPress={() => setBgUri(null)} style={[styles.chip, bgUri && styles.chipOn]} accessibilityRole="button" accessibilityLabel="Elegir fondo de la sala (mantén presionado para quitarlo)">
            <Ionicons name="image" size={13} color={bgUri ? '#2A1A00' : '#fff'} />
            <Text style={[styles.chipText, bgUri && { color: '#2A1A00' }]}>{bgUri ? 'Fondo ✓' : 'Fondo'}</Text>
          </Pressable>
          {isPrivate ? (
            <TextInput
              style={styles.codeInput}
              placeholder="Contraseña 6 dígitos"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
            />
          ) : null}
        </View>

        {/* Vista previa real: los mismos asientos/cámaras que verás en la sala. */}
        <View pointerEvents="none" style={[styles.stage, { minHeight: Math.min(seatsMaxH, 260) }]}>
          <GiftCounterContext.Provider value={EMPTY_TOTALS}>
          {mode === 'multi_audio' ? (
            <SeatGrid seats={seats} volumes={{}} hostId={host?.id ?? ''} moderatorIds={[]} interactions={[]} onSeatPress={noop} layout={effLayout} shape={shape} maxHeight={seatsMaxH} />
          ) : mode === 'multi_camera' ? (
            <CameraGrid roomId="preview" seats={seats} meId={host?.id ?? ''} volumes={{}} hostId={host?.id ?? ''} onSeatPress={noop} design={camDesign} maxHeight={seatsMaxH} />
          ) : (
            <View style={[styles.vertical, { height: Math.min(seatsMaxH, 300) }]}>
              {host?.avatarUrl ? <Image source={{ uri: host.avatarUrl }} style={[StyleSheet.absoluteFill, { opacity: 0.45 }]} contentFit="cover" blurRadius={8} /> : null}
              <Ionicons name="videocam" size={46} color="rgba(255,255,255,0.8)" />
              <Text style={styles.verticalText}>Tu cámara a pantalla completa</Text>
            </View>
          )}
          </GiftCounterContext.Provider>
        </View>

        {/* El chat aparece aquí, debajo de los asientos: nunca queda tapado. */}
        <View pointerEvents="none" style={styles.chat}>
          <View style={styles.bubble}>
            <Text style={styles.bubbleText} numberOfLines={1}>📢 ¡Bienvenidos! Respeta a todos 💛</Text>
          </View>
          <View style={styles.bubble}>
            <Text style={[styles.bubbleText, { color: colors.goldLight }]} numberOfLines={1}>👋 {host?.displayName ?? 'Tú'} entró a la sala</Text>
          </View>
        </View>

        {/* Número de asientos / cámaras */}
        {current.counts.length > 1 ? (
          <View style={styles.counts}>
            {current.counts.map((c) => (
              <Pressable key={c} onPress={() => setSeatCount(c)} style={[styles.chip, count === c && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: count === c }}>
                <Ionicons name={mode === 'multi_audio' ? 'mic' : 'videocam'} size={13} color={count === c ? '#2A1A00' : '#fff'} />
                <Text style={[styles.chipText, count === c && { color: '#2A1A00' }]}>{mode === 'multi_audio' ? `${c}` : seatCountLabel(mode, c)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Carrusel de diseños */}
        {mode !== 'vertical_live' ? (
          <View style={styles.carouselBand}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
              {mode === 'multi_audio'
                ? AUDIO_CARDS.map((c) => (
                    <DesignTile key={c.key} label={c.label} accent={c.colors[0]} active={cardKey === c.key} disabled={!layoutFits(c.layout, count)} onPress={() => setCardKey(c.key)}>
                      <MiniSeats layout={layoutFits(c.layout, count) ? c.layout : 'grid'} shape={c.shape} count={count} accent={c.colors[0]} />
                    </DesignTile>
                  ))
                : CAMERA_DESIGNS.map((d) => (
                    <DesignTile key={d.id} label={d.label} accent={CAMERA_CARDS[d.id].colors[0]} active={camDesign === d.id} onPress={() => setCamDesign(d.id)}>
                      <MiniCams design={d.id} count={count} accent={CAMERA_CARDS[d.id].colors[0]} />
                    </DesignTile>
                  ))}
            </ScrollView>
          </View>
        ) : null}

        <Pressable onPress={start} disabled={loading} style={styles.startWrap} accessibilityRole="button">
          <LinearGradient colors={['#C084FC', '#8B5CF6', '#6D28D9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.start, loading && { opacity: 0.6 }]}>
            <Text style={styles.startText}>{loading ? 'Abriendo sala…' : 'Empezar en directo'}</Text>
          </LinearGradient>
        </Pressable>
        <Text style={styles.rules}>
          Al transmitir aceptas las <Text style={{ fontStyle: 'italic', color: '#fff' }}>Normas de la comunidad</Text>
        </Text>

        {/* Tipo de transmisión */}
        <View style={styles.modes}>
          {MODES.map((m) => {
            const on = mode === m.id;
            return (
              <Pressable key={m.id} onPress={() => setMode(m.id)} style={styles.mode} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <View style={[styles.modeIcon, on && styles.modeIconOn]}>
                  <Ionicons name={m.icon} size={24} color={on ? '#fff' : 'rgba(255,255,255,0.55)'} />
                </View>
                <Text style={[styles.modeText, on && { color: '#fff' }]}>{m.title}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
    </ForceDarkPalette>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1E0B4B' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 6 },
  hostPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: radius.pill, paddingRight: 10, paddingVertical: 2, paddingLeft: 2 },
  roomSub: { color: colors.textMuted, fontSize: 10 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  viewers: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  viewersText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  privRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 4 },
  chat: { paddingHorizontal: 12, gap: 6, marginTop: 10 },
  bubble: { alignSelf: 'flex-start', maxWidth: '88%', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(0,0,0,0.4)' },
  bubbleText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, marginTop: 10 },
  cover: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.18)' },
  coverClip: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  camBadge: { position: 'absolute', right: -4, bottom: -4, width: 16, height: 16, borderRadius: 8, backgroundColor: '#1F1235', borderWidth: 1, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  headLabel: { color: '#fff', fontWeight: '900', fontSize: 18 },
  titleLine: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.3)', marginTop: 4 },
  titleInput: { color: '#fff', fontWeight: '800', fontSize: 13, padding: 0, margin: 0 },
  counter: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  codeInput: { width: 150, height: 28, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 0, color: '#fff', fontWeight: '900', letterSpacing: 3, fontSize: 12, backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: 1, borderColor: colors.gold },
  stage: { marginTop: 6, justifyContent: 'center' },
  vertical: { marginHorizontal: 16, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.3)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  verticalText: { color: 'rgba(255,255,255,0.85)', fontWeight: '800' },
  counts: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  carouselBand: { marginTop: 12 },
  carousel: { gap: 10, paddingHorizontal: 14 },
  tile: { width: 92, height: 80, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  tileSheen: { position: 'absolute', left: 0, right: 0, top: 0, height: '50%' },
  tileGlow: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  tileOn: { borderColor: colors.gold, borderWidth: 1.5, backgroundColor: 'rgba(245,197,66,0.12)' },
  tileText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  tileLock: { position: 'absolute', top: 6, right: 6 },
  startWrap: { marginTop: 16, marginHorizontal: 36 },
  start: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  startText: { color: '#fff', fontSize: 19, fontWeight: '800' },
  rules: { color: 'rgba(255,255,255,0.75)', fontSize: 12, textAlign: 'center', marginTop: 10 },
  modes: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 14, paddingHorizontal: 10 },
  mode: { alignItems: 'center', gap: 6, flex: 1 },
  modeIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  modeIconOn: { backgroundColor: 'rgba(139,92,246,0.55)', borderColor: '#C4B5FD' },
  modeText: { color: 'rgba(255,255,255,0.55)', fontWeight: '700', fontSize: 13 },
});
