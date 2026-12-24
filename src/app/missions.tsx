import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Screen, SectionTitle, showToast } from '@/components/ui';
import { canClaimDailyChest, claimDailyChest } from '@/services/economyService';
import { claimMission, useApp } from '@/store/appStore';
import { colors, gradients, radius, typography } from '@/theme';
import { Glyph } from '@/components/ui/Glyph';

export default function MissionsScreen() {
  const missions = useApp((s) => s.missions);
  const chest = useApp((s) => s.dailyChest);
  const ready = canClaimDailyChest();

  return (
    <Screen back title="Misiones" scroll>
      <LinearGradient colors={gradients.royal} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chest}>
        <Text style={styles.chestTitle}><Glyph e="🎁" /> Arcón diario</Text>
        <Text style={styles.chestSub}>Entra cada día para aumentar tu racha. ¡El día 7 da el premio mayor!</Text>
        <View style={styles.days}>
          {chest.rewards.map((reward, i) => {
            const claimed = i < chest.streak;
            const isNext = ready && i === (chest.streak % 7);
            return (
              <View key={i} style={[styles.day, claimed && styles.dayClaimed, isNext && styles.dayNext]}>
                <Text style={styles.dayLabel}>Día {i + 1}</Text>
                <Glyph e={i === 6 ? '💰' : claimed ? '✅' : '🪙'} style={styles.dayEmoji} />
                <Text style={styles.dayReward}>{reward}</Text>
              </View>
            );
          })}
        </View>
        <Button
          title={ready ? 'Abrir arcón' : 'Vuelve mañana'}
          disabled={!ready}
          onPress={() => {
            const reward = claimDailyChest();
            if (reward) showToast(`+${reward} monedas`, 'success');
          }}
        />
      </LinearGradient>

      {(['daily', 'weekly'] as const).map((type) => (
        <View key={type} style={{ gap: 8 }}>
          <SectionTitle title={type === 'daily' ? 'Misiones diarias' : 'Misiones semanales'} />
          {missions
            .filter((m) => m.type === type)
            .map((m) => {
              const done = m.progress >= m.target;
              return (
                <GlassView key={m.id} padded style={styles.mission}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={typography.bodyBold}>{m.title}</Text>
                    <Text style={typography.caption}>{m.description}</Text>
                    <View style={styles.bar}>
                      <View style={[styles.fill, { width: `${(m.progress / m.target) * 100}%` }]} />
                    </View>
                    <Text style={typography.tiny}>
                      {m.progress}/{m.target} · <Glyph e="🪙" /> {m.reward}
                    </Text>
                  </View>
                  <Button
                    small
                    title={m.claimed ? 'Hecho' : done ? 'Reclamar' : 'En curso'}
                    variant={done && !m.claimed ? 'gold' : 'ghost'}
                    disabled={!done || m.claimed}
                    onPress={() => {
                      const reward = claimMission(m.id);
                      if (reward) showToast(`+${reward} monedas`, 'success');
                    }}
                  />
                </GlassView>
              );
            })}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chest: { borderRadius: radius.xl, padding: 16, gap: 10 },
  chestTitle: { color: '#fff', fontSize: 20, fontWeight: '900' },
  chestSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: '13%', alignItems: 'center', paddingVertical: 6, borderRadius: radius.sm, backgroundColor: 'rgba(0,0,0,0.25)' },
  dayClaimed: { backgroundColor: 'rgba(34,197,94,0.35)' },
  dayNext: { borderWidth: 2, borderColor: colors.goldLight },
  dayLabel: { color: '#fff', fontSize: 8, fontWeight: '700' },
  dayEmoji: { fontSize: 16 },
  dayReward: { color: colors.goldLight, fontSize: 10, fontWeight: '900' },
  mission: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.gold },
});
