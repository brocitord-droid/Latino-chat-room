import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, PressableScale, Sheet, TextField, showToast } from '@/components/ui';
import {
  HELP_CATEGORIES,
  HELP_DESCRIPTION_MAX,
  HELP_DESCRIPTION_MIN,
  HELP_REFERENCE_MAX,
  type HelpCategory,
} from '@/constants/reports';
import { submitHelpReport } from '@/services/helpReportService';
import { colors, radius } from '@/theme/dark';
import { Glyph } from '@/components/ui/Glyph';

type Step = 1 | 2 | 3 | 'done';

/** Formulario "Dejar un reporte" de la sala Reportes y ayuda: categoría → qué pasó → dato opcional. */
export const HelpReportSheet = ({ visible, onClose }: { visible: boolean; onClose: () => void }) => {
  const [step, setStep] = useState<Step>(1);
  const [category, setCategory] = useState<HelpCategory | null>(null);
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [sending, setSending] = useState(false);

  const reset = () => {
    setStep(1);
    setCategory(null);
    setDescription('');
    setReference('');
  };
  const close = () => {
    onClose();
    setTimeout(reset, 300);
  };

  const len = description.trim().length;
  const descOk = len >= HELP_DESCRIPTION_MIN && len <= HELP_DESCRIPTION_MAX;

  const send = async () => {
    setSending(true);
    const result = await submitHelpReport({ category, description, reference });
    setSending(false);
    if (!result.ok) {
      showToast(result.error, 'error');
      return;
    }
    setStep('done');
  };

  const current = HELP_CATEGORIES.find((c) => c.id === category);

  return (
    <Sheet visible={visible} onClose={close} title={step === 'done' ? undefined : 'Dejar un reporte'} scroll maxHeight="88%">
      {step !== 'done' ? (
        <View style={styles.steps} accessibilityLabel={`Paso ${step} de 3`}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[styles.stepBar, (step as number) >= n && styles.stepBarOn]} />
          ))}
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.body}>
          <Text style={styles.q}>1. ¿De qué se trata?</Text>
          <View style={styles.grid}>
            {HELP_CATEGORIES.map((c) => {
              const on = c.id === category;
              return (
                <PressableScale
                  key={c.id}
                  style={[styles.cat, on && styles.catOn]}
                  onPress={() => setCategory(c.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={c.label}
                >
                  <Glyph e={c.icon} style={styles.catIcon} />
                  <Text style={[styles.catLabel, on && styles.catLabelOn]}>{c.label}</Text>
                </PressableScale>
              );
            })}
          </View>
          {current ? <Text style={styles.hint}>{current.hint}</Text> : null}
          <Button title="Siguiente" disabled={!category} onPress={() => setStep(2)} />
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.body}>
          <Text style={styles.q}>2. Cuéntanos qué pasó</Text>
          <Text style={styles.hint}>Qué intentaste hacer, qué viste en la pantalla y a qué hora pasó.</Text>
          <TextField
            value={description}
            onChangeText={(t) => setDescription(t.slice(0, HELP_DESCRIPTION_MAX))}
            placeholder="Ej.: Quise subir al asiento 3 a las 21:40 y el micrófono no se activó…"
            multiline
            maxLength={HELP_DESCRIPTION_MAX}
            style={styles.area}
            accessibilityLabel="Qué pasó"
          />
          <Text style={[styles.counter, !descOk && len > 0 && styles.counterBad]}>
            {len < HELP_DESCRIPTION_MIN ? `Mínimo ${HELP_DESCRIPTION_MIN} letras · ` : ''}
            {len}/{HELP_DESCRIPTION_MAX}
          </Text>
          <View style={styles.row}>
            <Button title="Atrás" variant="ghost" onPress={() => setStep(1)} style={styles.flex} />
            <Button title="Siguiente" disabled={!descOk} onPress={() => setStep(3)} style={styles.flex} />
          </View>
        </View>
      ) : null}

      {step === 3 ? (
        <View style={styles.body}>
          <Text style={styles.q}>3. ¿Algún dato que nos ayude? (opcional)</Text>
          <Text style={styles.hint}>Un nombre, un ID de 7 cifras o el enlace de la sala.</Text>
          <TextField
            value={reference}
            onChangeText={(t) => setReference(t.slice(0, HELP_REFERENCE_MAX))}
            placeholder="Ej.: ID 4821937 o Sala Karaoke Latino"
            maxLength={HELP_REFERENCE_MAX}
            accessibilityLabel="Dato opcional"
          />
          <Text style={styles.counter}>
            {reference.length}/{HELP_REFERENCE_MAX}
          </Text>
          <View style={styles.summary}>
            <Text style={styles.summaryTitle}>
              <Glyph e={current?.icon} size={14} /> {current?.label}
            </Text>
            <Text style={styles.summaryText} numberOfLines={3}>
              {description.trim()}
            </Text>
          </View>
          <Text style={styles.private}>
            <Ionicons name="lock-closed" size={11} color={colors.textMuted} /> Solo el equipo ve tu reporte.
          </Text>
          <View style={styles.row}>
            <Button title="Atrás" variant="ghost" onPress={() => setStep(2)} style={styles.flex} />
            <Button title="Enviar reporte" icon="send" loading={sending} onPress={() => void send()} style={styles.flex} />
          </View>
        </View>
      ) : null}

      {step === 'done' ? (
        <View style={[styles.body, styles.done]}>
          <View style={styles.doneIcon}>
            <Ionicons name="checkmark" size={38} color="#2A1A00" />
          </View>
          <Text style={styles.doneTitle}>Gracias por avisarnos</Text>
          <Text style={styles.doneText}>El equipo ya recibió tu reporte y lo va a revisar.</Text>
          <Button title="Listo" onPress={close} />
        </View>
      ) : null}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  stepBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)' },
  stepBarOn: { backgroundColor: colors.gold },
  body: { gap: 12 },
  q: { color: colors.text, fontSize: 16, fontWeight: '800' },
  hint: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  catOn: { borderColor: colors.gold, backgroundColor: 'rgba(245,197,66,0.14)' },
  catIcon: { fontSize: 20 },
  catLabel: { color: colors.textSecondary, fontWeight: '700', fontSize: 13, flexShrink: 1 },
  catLabelOn: { color: colors.goldLight },
  area: { minHeight: 120, textAlignVertical: 'top' },
  counter: { color: colors.textMuted, fontSize: 11, textAlign: 'right', marginTop: -6 },
  counterBad: { color: colors.warning },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  summary: { padding: 12, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.05)', gap: 4 },
  summaryTitle: { color: colors.goldLight, fontWeight: '800', fontSize: 13 },
  summaryText: { color: colors.textSecondary, fontSize: 12 },
  private: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
  done: { alignItems: 'center', paddingVertical: 12 },
  doneIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { color: colors.text, fontSize: 20, fontWeight: '900' },
  doneText: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', marginBottom: 6 },
});
