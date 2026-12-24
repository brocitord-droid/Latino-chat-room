import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Screen } from '@/components/ui';
import { VIP_PLANS, vipRank } from '@/constants/catalog';
import { useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import { Glyph } from '@/components/ui/Glyph';

const LEVEL_PRIVILEGES = [
  { level: 1, perk: 'Chat en salas y Momentos' },
  { level: 5, perk: 'Enviar pegatinas en asientos' },
  { level: 10, perk: 'Crear salas multi-cámara' },
  { level: 20, perk: 'Burbuja de chat morada' },
  { level: 30, perk: 'Insignia de nivel dorada' },
  { level: 40, perk: 'Crear familia sin coste extra' },
];

export default function PrivilegesScreen() {
  const user = useApp((s) => s.user);
  if (!user) return null;
  const myRank = vipRank(user.vipTier);

  return (
    <Screen back title="Privilegios" scroll>
      <GlassView padded variant="purple" style={{ gap: 6 }}>
        <Text style={typography.h3}>Por nivel (eres Lv.{user.level})</Text>
        {LEVEL_PRIVILEGES.map((p) => (
          <View key={p.level} style={styles.row}>
            <Glyph e={user.level >= p.level ? '✅' : '🔒'} style={styles.icon} color={user.level >= p.level ? colors.success : colors.textMuted} />
            <Text style={[typography.body, user.level < p.level && { color: colors.textMuted }]}>
              Lv.{p.level} · {p.perk}
            </Text>
          </View>
        ))}
      </GlassView>

      {VIP_PLANS.map((plan) => {
        const unlocked = myRank >= vipRank(plan.tier);
        return (
          <GlassView key={plan.tier} padded variant={unlocked ? 'gold' : 'default'} style={{ gap: 6 }}>
            <Text style={[typography.h3, { color: plan.color }]}>
              {unlocked ? '✓ ' : <><Glyph e="🔒" size={12} />{' '}</>}
              {plan.name}
            </Text>
            {plan.perks.map((perk) => (
              <Text key={perk} style={[typography.caption, !unlocked && { color: colors.textMuted }]}>
                • {perk}
              </Text>
            ))}
          </GlassView>
        );
      })}
      <Button title="Mejorar a VIP / SVIP" onPress={() => router.push('/vip')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  icon: { width: 20, fontWeight: '900' },
});
