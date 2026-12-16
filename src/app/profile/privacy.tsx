
import { enterRoom } from '@/services/roomNavigation';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Screen } from '@/components/ui';
import { POLICY_SECTIONS, POLICY_UPDATED } from '@/constants/policy';
import { REPORTS_ROOM_ID } from '@/constants/reports';
import { colors, typography } from '@/theme';

export default function PrivacyScreen() {
  return (
    <Screen back title="Privacidad y seguridad" scroll>
      {/* Logo de la app de fondo, fijo detrás del texto. */}
      <View pointerEvents="none" style={styles.bgWrap}>
        <Image source={require('../../../assets/logo.png')} style={styles.bg} resizeMode="contain" />
      </View>
      <View style={styles.head}>
        <Image source={require('../../../assets/logo-256.webp')} style={styles.logo} />
        <Text style={styles.title}>Política de privacidad, seguridad y términos</Text>
      </View>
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
      <Button title="Ir a Reportes y ayuda" onPress={() => void enterRoom(REPORTS_ROOM_ID)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bgWrap: { position: 'absolute', top: 40, left: 0, right: 0, alignItems: 'center' },
  bg: { width: '100%', aspectRatio: 1, opacity: 0.12 },
  head: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  logo: { width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: colors.gold },
  title: { color: colors.goldLight, fontWeight: '900', fontSize: 17, textAlign: 'center' },
  h: { color: colors.goldLight, fontWeight: '800', fontSize: 15 },
  p: { color: colors.text, lineHeight: 20 },
});
