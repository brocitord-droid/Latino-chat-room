import { appAlert } from '@/components/ui/AppAlert';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, CoinAmount, GlassView, Screen } from '@/components/ui';
import { VIP_PLANS, vipRank } from '@/constants/catalog';
import { purchaseVip } from '@/services/economyService';
import { useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import type { VipTier } from '@/types';
import { showToast } from '@/components/ui';
import { Glyph } from '@/components/ui/Glyph';

export default function VipScreen() {
  const current = useApp((s) => s.user?.vipTier ?? 'none');
  const coins = useApp((s) => s.wallet.coins);
  const vipExpiresAt = useApp((s) => s.vipExpiresAt);
  const [selected, setSelected] = useState<VipTier>(current === 'none' ? 'vip1' : current);
  const [loading, setLoading] = useState(false);
  const plan = VIP_PLANS.find((p) => p.tier === selected)!;
  const isSvip = selected.startsWith('svip');

  const buy = () =>
    appAlert('Confirmar compra', `${plan.name} por ${plan.priceCoins.toLocaleString()} monedas (${plan.durationDays} días)`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Comprar',
        onPress: async () => {
          setLoading(true);
          const result = await purchaseVip(selected);
          setLoading(false);
          if (result.ok) showToast(`¡Ahora eres ${plan.name}!`, 'success');
          else showToast(result.error, 'error');
        },
      },
    ]);

  return (
    <Screen back title="VIP / SVIP" scroll>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {VIP_PLANS.map((p) => (
          <Chip key={p.tier} label={p.name} active={selected === p.tier} onPress={() => setSelected(p.tier)} />
        ))}
      </ScrollView>

      <LinearGradient
        colors={isSvip ? ['#FFE08A', '#F5C542', '#8B5CF6'] : ['#C4B5FD', '#8B5CF6', '#3B0764']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <Glyph e={isSvip ? '💎' : '👑'} style={styles.heroEmoji} />
        <Text style={[styles.heroTitle, isSvip && { color: '#2A1A00' }]}>{plan.name}</Text>
        <Text style={[styles.heroSub, isSvip && { color: '#4A3200' }]}>
          {plan.priceCoins.toLocaleString()} monedas · {plan.durationDays} días
        </Text>
      </LinearGradient>

      <GlassView padded variant={isSvip ? 'gold' : 'purple'} style={{ gap: 10 }}>
        <Text style={typography.h3}>Beneficios</Text>
        {plan.perks.map((perk) => (
          <View key={perk} style={styles.perk}>
            <Glyph e="✦" style={{ color: plan.color }} />
            <Text style={typography.body}>{perk}</Text>
          </View>
        ))}
      </GlassView>

      {current !== 'none' ? (
        <Text style={styles.current}>
          Nivel actual: {current.toUpperCase()}
          {vipExpiresAt ? ` · vence ${new Date(vipExpiresAt).toLocaleDateString()}` : ''}
        </Text>
      ) : null}

      <View style={styles.footer}>
        <CoinAmount amount={coins.toLocaleString()} />
        <Button
          title={vipRank(current) > vipRank(selected) ? 'Ya tienes un nivel superior' : current === selected ? 'Renovar' : 'Activar'}
          onPress={buy}
          loading={loading}
          disabled={vipRank(current) > vipRank(selected)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: 24, alignItems: 'center', gap: 4 },
  heroEmoji: { fontSize: 56 },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '900' },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontWeight: '700' },
  perk: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  current: { color: colors.goldLight, textAlign: 'center', fontWeight: '700' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
