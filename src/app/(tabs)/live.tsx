import { seatCountLabel } from '@/constants/cameraLayouts';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { RoomPreview } from '@/components/live/RoomPreview';
import { Button, Card, Chip, Screen, TextField, showToast } from '@/components/ui';
import { ROOM_TAGS } from '@/constants/catalog';
import { SEAT_LAYOUTS, SEAT_SHAPES, layoutFits, type SeatLayout, type SeatShape } from '@/constants/seatLayouts';
import { toPublicUser } from '@/services/authService';
import { ensurePermission, pickImage } from '@/services/deviceService';
import { setRoomPassword } from '@/services/roomAccessService';
import { createRoom, updateRoomConfig } from '@/services/roomService';
import { uploadImage } from '@/services/socialService';
import { trackMission, useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import type { RoomMode } from '@/types';

const MODES: { id: RoomMode; title: string; desc: string; icon: 'mic' | 'videocam' | 'phone-portrait'; counts: number[] }[] = [
  { id: 'multi_audio', title: 'Multi-audio', desc: 'Sala de voz con asientos, ideal para charlar y karaoke.', icon: 'mic', counts: [5, 10, 15, 20] },
  { id: 'multi_camera', title: 'Multi-cámara', desc: 'Varias cámaras a la vez en cuadrícula.', icon: 'videocam', counts: [4, 8, 12, 15] },
  { id: 'vertical_live', title: 'Live vertical', desc: 'Transmisión a pantalla completa con chat superpuesto.', icon: 'phone-portrait', counts: [1] },
];

export default function GoLiveScreen() {
  const profile = useApp((s) => s.user);
  const [mode, setMode] = useState<RoomMode>('multi_audio');
  const [seatCount, setSeatCount] = useState(10);
  const [title, setTitle] = useState('');
  const [announcement, setAnnouncement] = useState('¡Bienvenidos! Respeta a todos 💛');
  const [tags, setTags] = useState<string[]>(['Charla']);
  const [loading, setLoading] = useState(false);
  const [layout, setLayout] = useState<SeatLayout>('grid');
  const [shape, setShape] = useState<SeatShape>('circle');
  const [bgUri, setBgUri] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(false);
  const [code, setCode] = useState('');

  const current = MODES.find((m) => m.id === mode)!;
  const count = current.counts.includes(seatCount) ? seatCount : current.counts[current.counts.length > 1 ? 1 : 0];
  // Si el diseño elegido no sirve para ese número de asientos, se usa el clásico.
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
      });
      // Ajustes de la pre-sala que se guardan después de crearla.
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
      <Text style={typography.caption}>Elige cómo quieres transmitir</Text>
      {MODES.map((m) => (
        <Pressable key={m.id} onPress={() => setMode(m.id)}>
          <Card variant={mode === m.id ? 'gold' : 'default'} style={styles.mode}>
            <View style={[styles.modeIcon, mode === m.id && { backgroundColor: colors.gold }]}>
              <Ionicons name={m.icon} size={22} color={mode === m.id ? '#2A1A00' : colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={typography.bodyBold}>{m.title}</Text>
              <Text style={typography.caption}>{m.desc}</Text>
            </View>
            <Ionicons name={mode === m.id ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={mode === m.id ? colors.gold : colors.textMuted} />
          </Card>
        </Pressable>
      ))}

      {current.counts.length > 1 ? (
        <>
          <Text style={styles.label}>{mode === 'multi_audio' ? 'Número de asientos' : 'Espacios de cámara'}</Text>
          <View style={styles.row}>
            {current.counts.map((c) => (
              <Chip key={c} label={seatCountLabel(current.id, c)} active={count === c} onPress={() => setSeatCount(c)} />
            ))}
          </View>
        </>
      ) : null}

      {mode === 'multi_audio' ? (
        <>
          <Text style={styles.label}>Diseño de asientos</Text>
          <View style={styles.row}>
            {SEAT_LAYOUTS.filter((l) => l.counts.includes(count)).map((l) => (
              <Chip key={l.id} label={l.label} active={effLayout === l.id} onPress={() => setLayout(l.id)} />
            ))}
          </View>
          <Text style={styles.label}>Forma de los asientos</Text>
          <View style={styles.row}>
            {SEAT_SHAPES.map((sh) => (
              <Chip key={sh.id} label={sh.id === 'heart' ? '💗 Corazones' : '⚪ Redondos'} active={shape === sh.id} onPress={() => setShape(sh.id)} />
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.label}>Vista previa</Text>
      <RoomPreview
        mode={mode}
        count={count}
        layout={effLayout}
        shape={shape}
        title={roomTitle}
        hostName={profile?.displayName ?? ''}
        hostAvatar={profile?.avatarUrl}
        backgroundUri={bgUri}
        isPrivate={isPrivate}
      />

      <Text style={styles.label}>Fondo de la sala</Text>
      <View style={styles.row}>
        <Chip
          label={bgUri ? '🖼️ Cambiar fondo' : '🖼️ Elegir fondo'}
          active={!!bgUri}
          onPress={async () => {
            const uri = await pickImage();
            if (uri) setBgUri(uri);
          }}
        />
        {bgUri ? <Chip label="Quitar" onPress={() => setBgUri(null)} /> : null}
        {bgUri ? <Image source={{ uri: bgUri }} style={styles.bgThumb} /> : null}
      </View>

      <View style={styles.privateRow}>
        <View style={{ flex: 1 }}>
          <Text style={typography.bodyBold}>🔒 Sala privada</Text>
          <Text style={typography.caption}>Solo entra quien tenga la contraseña de 6 dígitos.</Text>
        </View>
        <Switch value={isPrivate} onValueChange={setIsPrivate} trackColor={{ true: colors.gold, false: 'rgba(255,255,255,0.2)' }} thumbColor="#fff" />
      </View>
      {isPrivate ? (
        <TextField label="Contraseña (6 dígitos)" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} placeholder="123456" />
      ) : null}

      <TextField label="Título de la sala" placeholder={`Sala de ${profile?.displayName ?? ''}`} value={title} onChangeText={setTitle} maxLength={40} />
      <TextField label="Anuncio" value={announcement} onChangeText={setAnnouncement} maxLength={200} multiline />

      <Text style={styles.label}>Etiquetas</Text>
      <View style={styles.row}>
        {ROOM_TAGS.map((t) => (
          <Chip
            key={t}
            label={t}
            active={tags.includes(t)}
            onPress={() => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t].slice(0, 3)))}
          />
        ))}
      </View>

      <Button title="¡Comenzar transmisión!" icon="radio" onPress={start} loading={loading} style={{ marginTop: 8 }} />
      <Text style={styles.rules}>Al transmitir aceptas las normas de la comunidad: nada de contenido para adultos, acoso, spam ni pedir dinero.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  mode: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modeIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  label: { color: colors.gold, fontWeight: '800', marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bgThumb: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: colors.gold },
  privateRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  rules: { ...typography.tiny, textAlign: 'center' },
});
