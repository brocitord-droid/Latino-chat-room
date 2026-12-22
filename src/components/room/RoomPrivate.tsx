import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, GlassView, Sheet, showToast } from '@/components/ui';
import { canEnterRoom, enterRoomPassword, setRoomPassword } from '@/services/roomAccessService';
import { colors, radius } from '@/theme/dark';

/** Seis casillas para los dígitos (un solo campo invisible detrás). */
const CodeBoxes = ({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) => {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable onPress={() => ref.current?.focus()} style={styles.boxes} accessibilityLabel="Contraseña de 6 dígitos">
      {Array.from({ length: 6 }).map((_, i) => (
        <View key={i} style={[styles.box, value.length === i && styles.boxOn]}>
          <Text style={styles.boxText}>{value[i] ? '•' : ''}</Text>
        </View>
      ))}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        autoFocus={autoFocus}
        style={styles.hidden}
        caretHidden
      />
    </Pressable>
  );
};

/** Antes de entrar: comprueba si la sala es privada y, si hace falta, pide la contraseña. */
export const RoomGate = ({ roomId, children }: { roomId: string; children: ReactNode }) => {
  const [status, setStatus] = useState<'checking' | 'locked' | 'open'>('checking');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void canEnterRoom(roomId).then((ok) => alive && setStatus(ok ? 'open' : 'locked'));
    return () => {
      alive = false;
    };
  }, [roomId]);

  const submit = async (c = code) => {
    setBusy(true);
    const r = await enterRoomPassword(roomId, c);
    setBusy(false);
    if (r.ok) setStatus('open');
    else {
      setCode('');
      showToast(r.error ?? 'Contraseña incorrecta.', 'error');
    }
  };

  if (status === 'open') return <>{children}</>;
  return (
    <View style={styles.gate}>
      <SafeAreaView style={styles.gateInner}>
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel="Volver">
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        {status === 'checking' ? (
          <ActivityIndicator color={colors.gold} size="large" />
        ) : (
          <GlassView padded intensity={50} style={styles.card}>
            <View style={styles.lock}>
              <Ionicons name="lock-closed" size={30} color={colors.goldLight} />
            </View>
            <Text style={styles.title}>Sala privada</Text>
            <Text style={styles.sub}>Escribe la contraseña de 6 dígitos que te dio el anfitrión.</Text>
            <CodeBoxes
              value={code}
              autoFocus
              onChange={(v) => {
                setCode(v);
                if (v.length === 6) void submit(v);
              }}
            />
            <Button title="Entrar" icon="enter" loading={busy} disabled={code.length !== 6} onPress={() => void submit()} />
          </GlassView>
        )}
      </SafeAreaView>
    </View>
  );
};

/** El anfitrión pone, cambia o quita la contraseña de la sala. */
export const RoomPasswordSheet = ({
  visible,
  onClose,
  roomId,
  isPrivate,
  onChanged,
}: {
  visible: boolean;
  onClose: () => void;
  roomId: string;
  isPrivate: boolean;
  onChanged: (on: boolean) => void;
}) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setCode('');
  }, [visible]);

  const save = async (next: string | null) => {
    setBusy(true);
    const r = await setRoomPassword(roomId, next);
    setBusy(false);
    if (!r.ok) return showToast(r.error ?? 'No se pudo guardar.', 'error');
    onChanged(!!next);
    showToast(next ? `🔒 Sala privada. Contraseña: ${next}` : '🔓 La sala ahora es pública', 'success');
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Sala privada">
      <Text style={styles.sheetText}>
        {isPrivate
          ? 'Tu sala es privada. Puedes cambiar la contraseña o quitarla. Al cambiarla, los demás tendrán que escribir la nueva.'
          : 'Elige una contraseña de 6 dígitos. Solo entrará quien la escriba (tú, tus moderadores y el equipo entran sin ella).'}
      </Text>
      <CodeBoxes value={code} onChange={setCode} />
      <Button title={isPrivate ? 'Cambiar contraseña' : 'Hacer privada'} icon="lock-closed" loading={busy} disabled={code.length !== 6} onPress={() => void save(code)} />
      {isPrivate ? <Button title="Quitar contraseña (pública)" icon="lock-open" variant="ghost" disabled={busy} onPress={() => void save(null)} style={{ marginTop: 10 }} /> : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  gate: { flex: 1, backgroundColor: colors.background },
  gateInner: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  back: { position: 'absolute', top: 50, left: 16, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: 380, alignItems: 'center', gap: 12, borderRadius: radius.lg },
  lock: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,197,66,0.14)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  title: { color: colors.text, fontSize: 20, fontWeight: '900' },
  sub: { color: colors.textSecondary, textAlign: 'center' },
  boxes: { flexDirection: 'row', gap: 8, marginVertical: 12, alignSelf: 'center' },
  box: { width: 42, height: 52, borderRadius: 12, borderWidth: 1.5, borderColor: colors.glassBorder, backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: colors.gold },
  boxText: { color: colors.text, fontSize: 26, fontWeight: '900' },
  hidden: { position: 'absolute', opacity: 0.01, width: 1, height: 1 },
  sheetText: { color: colors.textSecondary, lineHeight: 20 },
});
