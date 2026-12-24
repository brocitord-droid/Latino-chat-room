import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Screen, Sheet, TextField, showToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { applyToAgency, fetchAgencies } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import type { Agency } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

export default function AgenciesScreen() {
  const profile = useApp((s) => s.user);
  const application = useApp((s) => s.agencyApplication);
  const agencies = useAsync(fetchAgencies, []);
  const [applying, setApplying] = useState<Agency | null>(null);
  const [message, setMessage] = useState('');

  const submit = async () => {
    if (!profile || !applying) return;
    try {
      await applyToAgency(applying.id, profile.id, message.trim());
      showToast('Solicitud enviada. La agencia te contactará.', 'success');
      setApplying(null);
      setMessage('');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al enviar', 'error');
    }
  };

  return (
    <Screen back title="Agencias">
      <FlatList
        data={agencies.data ?? []}
        keyExtractor={(a) => a.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <GlassView padded variant="purple" style={{ marginBottom: 12, gap: 4 }}>
            <Text style={typography.h3}>Conviértete en anfitrión oficial</Text>
            <Text style={typography.caption}>
              Las agencias te ayudan a crecer, organizar PK y cobrar los diamantes que recibes como regalos.
            </Text>
            {application ? (
              <Text style={styles.status}>Estado de tu solicitud: {application.status === 'pending' ? 'Pendiente' : 'Aprobada'}</Text>
            ) : null}
          </GlassView>
        }
        renderItem={({ item }) => (
          <GlassView padded style={styles.card}>
            <Glyph e={item.logo} style={styles.logo} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={typography.bodyBold}>{item.name}</Text>
              <Text style={typography.caption}>{item.description}</Text>
              <Text style={typography.tiny}>
                {item.country} · {item.hostCount} anfitriones · comisión {Math.round(item.commissionRate * 100)}%
              </Text>
            </View>
            <Button
              small
              title={application?.agencyId === item.id ? 'Enviada' : 'Unirme'}
              disabled={!!application}
              onPress={() => setApplying(item)}
            />
          </GlassView>
        )}
      />
      <Sheet visible={!!applying} onClose={() => setApplying(null)} title={applying ? `Solicitud a ${applying.name}` : ''}>
        <View style={{ gap: 12 }}>
          <TextField label="Preséntate" placeholder="Horario, idioma, tipo de contenido…" value={message} onChangeText={setMessage} multiline maxLength={300} />
          <Button title="Enviar solicitud" onPress={() => void submit()} />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, paddingBottom: 60 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { fontSize: 36 },
  status: { color: colors.goldLight, fontWeight: '700', marginTop: 6 },
});
