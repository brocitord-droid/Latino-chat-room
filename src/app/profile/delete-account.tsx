import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button, GlassView, Screen, TextField, showToast } from '@/components/ui';
import { deleteMyAccount } from '@/services/authService';
import { resetAppState, useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';

const WORD = 'ELIMINAR';

export default function DeleteAccountScreen() {
  const user = useApp((s) => s.user);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const isOwner = user?.teamRole === 'owner';

  const run = async () => {
    setBusy(true);
    const r = await deleteMyAccount(WORD);
    setBusy(false);
    if (!r.ok) {
      showToast(r.error, 'error');
      return;
    }
    await resetAppState();
    showToast('Tu cuenta fue eliminada.', 'info');
    router.replace('/');
  };

  return (
    <Screen back title="Eliminar cuenta" scroll>
      <GlassView padded style={{ gap: 8 }}>
        <Text style={styles.h}>Esto no se puede deshacer</Text>
        <Text style={styles.p}>Al eliminar tu cuenta se borran para siempre:</Text>
        {['Tu perfil, fotos y fotos de portada', 'Tus monedas, diamantes, compras, marcos y VIP', 'Tus salas, mensajes, momentos y seguidores', 'Tu familia, pareja y progreso de misiones'].map((t) => (
          <Text key={t} style={styles.p}>
            • {t}
          </Text>
        ))}
        <Text style={typography.caption}>No se hacen reembolsos de monedas ni diamantes.</Text>
      </GlassView>
      {isOwner ? (
        <GlassView padded>
          <Text style={styles.p}>La cuenta del dueño no se puede eliminar desde la app.</Text>
        </GlassView>
      ) : (
        <GlassView padded style={{ gap: 10 }}>
          <TextField label={`Escribe ${WORD} para confirmar`} value={text} onChangeText={setText} autoCapitalize="characters" />
          <Button title="Eliminar mi cuenta" variant="danger" disabled={text.trim().toUpperCase() !== WORD} loading={busy} onPress={() => void run()} />
        </GlassView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { color: colors.danger, fontWeight: '900', fontSize: 16 },
  p: { color: colors.text, lineHeight: 20 },
});
