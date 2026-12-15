import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Sheet, TextField, showToast } from '@/components/ui';
import { REPORT_REASONS } from '@/constants/catalog';
import { reportUser } from '@/services/moderationService';
import { colors, radius } from '@/theme';
import type { PublicUser, ReportReason } from '@/types';

interface ReportModalProps {
  visible: boolean;
  user: PublicUser | null;
  roomId?: string;
  messageId?: string;
  onClose: () => void;
  onReported?: () => void;
}

/**
 * Reporte de usuario. Motivos: contenido para adultos, acoso/insultos, spam/publicidad,
 * suplantación, estafa/pedir dinero u otro (con detalle obligatorio).
 * Tras enviar, el usuario denunciado queda oculto para quien denunció.
 */
export const ReportModal = ({ visible, user, roomId, messageId, onClose, onReported }: ReportModalProps) => {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState('');
  const [sending, setSending] = useState(false);

  const reset = () => {
    setReason(null);
    setDetail('');
  };

  const submit = async () => {
    if (!user || !reason) return;
    setSending(true);
    const result = await reportUser({ reportedUserId: user.id, reason, detail, roomId, messageId });
    setSending(false);
    if (!result.ok) {
      showToast(result.error, 'error');
      return;
    }
    showToast('Reporte enviado. Ya no verás a este usuario.', 'success');
    reset();
    onReported?.();
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={() => { reset(); onClose(); }} title={user ? `Reportar a ${user.displayName}` : 'Reportar'} maxHeight="85%" scroll>
      <View style={{ gap: 8 }}>
        {REPORT_REASONS.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => setReason(r.id)}
            style={[styles.option, reason === r.id && styles.optionActive]}
            accessibilityRole="radio"
            accessibilityState={{ selected: reason === r.id }}
          >
            <Ionicons name={reason === r.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={reason === r.id ? colors.gold : colors.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{r.label}</Text>
              <Text style={styles.desc}>{r.description}</Text>
            </View>
          </Pressable>
        ))}
        {reason ? (
          <TextField
            label={reason === 'other' ? 'Detalle (obligatorio)' : 'Detalle (opcional)'}
            placeholder="Cuéntanos qué pasó…"
            value={detail}
            onChangeText={setDetail}
            multiline
            maxLength={500}
          />
        ) : null}
        <Text style={styles.note}>Tu reporte es anónimo. Revisaremos el caso y ocultaremos a este usuario para ti.</Text>
        <Button
          title="Enviar reporte"
          variant="danger"
          onPress={submit}
          loading={sending}
          disabled={!reason || (reason === 'other' && detail.trim().length < 10)}
        />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.05)' },
  optionActive: { backgroundColor: 'rgba(245,197,66,0.12)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  label: { color: colors.text, fontWeight: '700' },
  desc: { color: colors.textMuted, fontSize: 12 },
  note: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
});
