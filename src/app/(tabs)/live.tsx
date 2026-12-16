import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { RoomPreview } from '@/components/live/RoomPreview';
import { Button, Screen, showToast } from '@/components/ui';
import { CAMERA_DESIGNS, seatCountLabel, type CameraDesign } from '@/constants/cameraLayouts';
import { ROOM_TAGS } from '@/constants/catalog';
import { SEAT_LAYOUTS, SEAT_SHAPES, layoutFits, type SeatLayout, type SeatShape } from '@/constants/seatLayouts';
import { toPublicUser } from '@/services/authService';
import { ensurePermission, pickImage } from '@/services/deviceService';
import { setRoomPassword } from '@/services/roomAccessService';
import { createRoom, updateRoomConfig } from '@/services/roomService';
import { uploadImage } from '@/services/socialService';
import { trackMission, useApp } from '@/store/appStore';
import { colors, radius } from '@/theme';
import type { RoomMode } from '@/types';

const MODES: { id: RoomMode; title: string; icon: 'mic' | 'videocam' | 'phone-portrait'; counts: number[] }[] = [
  { id: 'multi_audio', title: 'Multi-audio', icon: 'mic', counts: [5, 10, 15, 20] },
  { id: 'multi_camera', title: 'Multi-cámara', icon: 'videocam', counts: [4, 8, 12, 15] },
  { id: 'vertical_live', title: 'Live vertical', icon: 'phone-portrait', counts: [1] },
];

const LAYOUT_ICONS: Record<SeatLayout, React.ComponentProps<typeof Ionicons>['name']> = {
  grid: 'grid-outline',
  circle: 'ellipse-outline',
  pyramid: 'triangle-outline',
  stage: 'podium-outline',
  arc: 'radio-outline',
};
const CAMERA_ICONS: Record<CameraDesign, React.ComponentProps<typeof Ionicons>['name']> = {
  grid: 'apps-outline',
  spotlight: 'tv-outline',
  mosaic: 'albums-outline',
};

/** Fila con un título pequeño a la izquierda y opciones a la derecha. */
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View style={styles.rowWrap}>
    <Text style={styles.rowLabel}>{label}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowItems}>
      {children}
    </ScrollView>
  </View>
);

const Pill = ({ label, active, onPress, icon }: { label: string; active?: boolean; onPress: () => void; icon?: React.ComponentProps<typeof Ionicons>['name'] }) => (
  <Pressable onPress={onPress} style={[styles.pill, active && styles.pillOn]} accessibilityRole="button" accessibilityState={{ selected: active }}>
    {icon ? <Ionicons name={icon} size={14} color={active ? '#2A1A00' : colors.textSecondary} /> : null}
    <Text style={[styles.pillText, active && styles.pillTextOn]}>{label}</Text>
  </Pressable>
);

export default function GoLiveScreen() {
  const profile = useApp((s) => s.user);
  const host = useMemo(() => (profile ? toPublicUser(profile) : null), [profile]);
  const [mode, setMode] = useState<RoomMode>('multi_audio');
  const [seatCount, setSeatCount] = useState(10);
  const [title, setTitle] = useState('');
  const [announcement, setAnnouncement] = useState('¡Bienvenidos! Respeta a todos 💛');
  const [tags, setTags] = useState<string[]>(['Charla']);
  const [loading, setLoading] = useState(false);
  const [layout, setLayout] = useState<SeatLayout>('grid');
  const [shape, setShape] = useState<SeatShape>('circle');
  const [camDesign, setCamDesign] = useState<CameraDesign>('grid');
  const [bgUri, setBgUri] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [code, setCode] = useState('');

  const current = MODES.find((m) => m.id === mode)!;
  const count = current.counts.includes(seatCount) ? seatCount : current.counts[current.counts.length > 1 ? 1 : 0];
  // Si el diseño no sirve para ese número de asientos, se usa el clásico.
  const effLayout: SeatLayout = mode === 'multi_audio' && layoutFits(layout, count) ? layout : 'grid';
  const roomTitle = title.trim() || `Sala de ${profile?.displayName ?? ''}`;

  const start = async () => {
    if (!profile) return;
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
        tags,
        host: toPublicUser(profile),
        announcement: announcement.trim() || 'Bienvenidos',
        seatLayout: effLayout,
        seatShape: shape,
        cameraLayout: camDesign,
      });
      if (isPrivate) {
        const r = await setRoomPassword(room.id, code);
        if (!r.ok) showToast(r.error ?? 'No se pudo poner la contraseña', 'error');
      }
      if (bgUri) {
        try {
          const url = await uploadImage('rooms', bgUri, profile.id);
          await updateRoomConfig(room.id, { backgroundUrl: url });
        } catch {
          showToast('No se pudo subir el fondo; puedes ponerlo dentro de la sala.', 'error');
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

  return (
    <Screen title="Iniciar LIVE" scroll>
      {/* Vista previa en tiempo real: cambia al instante con cada opción. */}
      <RoomPreview
        mode={mode}
        count={count}
        layout={effLayout}
        shape={shape}
        cameraDesign={camDesign}
        title={roomTitle}
        announcement={announcement}
        host={host}
        backgroundUri={bgUri}
        isPrivate={isPrivate}
      />

      <View style={styles.card}>
        <View style={styles.modes}>
          {MODES.map((m) => (
            <Pressable key={m.id} onPress={() => setMode(m.id)} style={[styles.mode, mode === m.id && styles.modeOn]} accessibilityRole="button" accessibilityState={{ selected: mode === m.id }}>
              <Ionicons name={m.icon} size={18} color={mode === m.id ? '#2A1A00' : colors.text} />
              <Text style={[styles.modeText, mode === m.id && { color: '#2A1A00' }]} numberOfLines={1}>
                {m.title}
              </Text>
            </Pressable>
          ))}
        </View>

        {current.counts.length > 1 ? (
          <Row label={mode === 'multi_audio' ? 'Asientos' : 'Cámaras'}>
            {current.counts.map((c) => (
              <Pill key={c} label={seatCountLabel(current.id, c)} active={count === c} onPress={() => setSeatCount(c)} />
            ))}
          </Row>
        ) : null}

        {mode === 'multi_audio' ? (
          <>
            <Row label="Diseño">
              {SEAT_LAYOUTS.filter((l) => l.counts.includes(count)).map((l) => (
                <Pill key={l.id} label={l.label} icon={LAYOUT_ICONS[l.id]} active={effLayout === l.id} onPress={() => setLayout(l.id)} />
              ))}
            </Row>
            <Row label="Forma">
              {SEAT_SHAPES.map((sh) => (
                <Pill key={sh.id} label={sh.label} icon={sh.id === 'heart' ? 'heart' : 'ellipse'} active={shape === sh.id} onPress={() => setShape(sh.id)} />
              ))}
            </Row>
          </>
        ) : mode === 'multi_camera' ? (
          <Row label="Diseño">
            {CAMERA_DESIGNS.map((d) => (
              <Pill key={d.id} label={d.label} icon={CAMERA_ICONS[d.id]} active={camDesign === d.id} onPress={() => setCamDesign(d.id)} />
            ))}
          </Row>
        ) : null}
      </View>

      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder={`Título: Sala de ${profile?.displayName ?? ''}`}
          placeholderTextColor={colors.textMuted}
          value={title}
          onChangeText={setTitle}
          maxLength={40}
        />
        <TextInput
          style={styles.input}
          placeholder="Anuncio de la sala"
          placeholderTextColor={colors.textMuted}
          value={announcement}
          onChangeText={setAnnouncement}
          maxLength={120}
        />
        <Row label="Etiquetas">
          {ROOM_TAGS.map((t) => (
            <Pill key={t} label={t} active={tags.includes(t)} onPress={() => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t].slice(0, 3)))} />
          ))}
        </Row>
        <View style={styles.inline}>
          <Pressable
            onPress={async () => {
              const uri = await pickImage();
              if (uri) setBgUri(uri);
            }}
            onLongPress={() => setBgUri(null)}
            style={styles.bgBtn}
            accessibilityRole="button"
            accessibilityLabel="Elegir fondo de la sala"
          >
            {bgUri ? <Image source={{ uri: bgUri }} style={styles.bgThumb} /> : <Ionicons name="image" size={18} color={colors.goldLight} />}
            <Text style={styles.bgText}>{bgUri ? 'Cambiar fondo' : 'Fondo'}</Text>
          </Pressable>
          <View style={styles.privateBox}>
            <Ionicons name="lock-closed" size={15} color={isPrivate ? colors.gold : colors.textMuted} />
            <Text style={styles.bgText}>Privada</Text>
            <Switch value={isPrivate} onValueChange={setIsPrivate} trackColor={{ true: colors.gold, false: 'rgba(255,255,255,0.2)' }} thumbColor="#fff" />
          </View>
        </View>
        {isPrivate ? (
          <TextInput
            style={[styles.input, { letterSpacing: 6, textAlign: 'center', fontWeight: '900' }]}
            placeholder="Contraseña de 6 dígitos"
            placeholderTextColor={colors.textMuted}
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
          />
        ) : null}
      </View>

      <Button title="¡Comenzar transmisión!" icon="radio" onPress={start} loading={loading} />
      <Text style={styles.rules}>Al transmitir aceptas las normas: nada de contenido para adultos, acoso, spam ni pedir dinero.</Text>
      <View style={{ height: 90 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 12, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modes: { flexDirection: 'row', gap: 6 },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  modeOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  modeText: { color: colors.text, fontWeight: '800', fontSize: 12 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { width: 64, color: colors.gold, fontWeight: '800', fontSize: 12 },
  rowItems: { gap: 6, alignItems: 'center', paddingRight: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  pillOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  pillText: { color: colors.textSecondary, fontWeight: '700', fontSize: 12 },
  pillTextOn: { color: '#2A1A00', fontWeight: '900' },
  input: { height: 42, borderRadius: 12, paddingHorizontal: 12, color: colors.text, fontSize: 14, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  inline: { flexDirection: 'row', gap: 8 },
  bgBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  bgThumb: { width: 26, height: 26, borderRadius: 6, borderWidth: 1, borderColor: colors.gold },
  bgText: { color: colors.text, fontWeight: '700', fontSize: 13 },
  privateBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingLeft: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', justifyContent: 'space-between' },
  rules: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
});
