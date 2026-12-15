import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Button, GlassView, Screen } from '@/components/ui';
import { POLICY_SECTIONS, POLICY_UPDATED } from '@/constants/policy';
import { REPORTS_ROOM_ID } from '@/constants/reports';
import { colors, typography } from '@/theme';

export default function PrivacyScreen() {
  return (
    <Screen back title="Privacidad y seguridad" scroll>
      <Text style={typography.caption}>Última actualización: {POLICY_UPDATED}</Text>
      {POLICY_SECTIONS.map((s) => (
        <GlassView key={s.title} padded style={{ gap: 6 }}>
          <Text style={styles.h}>{s.title}</Text>
          {s.body.map((b) => (
            <Text key={b} style={styles.p}>
              • {b}
            </Text>
          ))}
        </GlassView>
      ))}
      <Button title="Ir a Reportes y ayuda" onPress={() => router.push(`/room/${REPORTS_ROOM_ID}`)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { color: colors.goldLight, fontWeight: '800', fontSize: 15 },
  p: { color: colors.text, lineHeight: 20 },
});
