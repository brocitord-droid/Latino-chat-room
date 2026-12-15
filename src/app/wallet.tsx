import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, GlassView, Screen, SectionTitle, TextField, showToast } from '@/components/ui';
import { purchaseCoins, rechargePackages } from '@/services/economyService';
import { exchangeDiamonds, useApp } from '@/store/appStore';
import { colors, gradients, radius, typography } from '@/theme';
import type { RechargePackage, TransactionType } from '@/types';
import { timeAgo } from '@/utils';

const TX_LABEL: Record<TransactionType, string> = {
  recharge: 'Recarga',
  gift_sent: 'Regalo enviado',
  gift_received: 'Regalo recibido',
  vip: 'VIP',
  mission: 'Recompensa',
  exchange: 'Cambio',
  store: 'Tienda',
};

export default function WalletScreen() {
  const wallet = useApp((s) => s.wallet);
  const transactions = useApp((s) => s.transactions);
  const [buying, setBuying] = useState<string | null>(null);
  const [exchange, setExchange] = useState('');
  const [tab, setTab] = useState<'recharge' | 'history'>('recharge');

  const buy = async (pkg: RechargePackage) => {
    setBuying(pkg.id);
    const result = await purchaseCoins(pkg);
    setBuying(null);
    if (result.ok) showToast(`+${pkg.coins + pkg.bonus} monedas 🪙`, 'success');
    else showToast(result.error, 'error');
  };

  return (
    <Screen back title="Billetera" scroll>
      <LinearGradient colors={gradients.gold} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balance}>
        <Text style={styles.balanceLabel}>Saldo de monedas</Text>
        <Text style={styles.balanceValue}>🪙 {wallet.coins.toLocaleString()}</Text>
        <Text style={styles.balanceSub}>💎 {wallet.diamonds.toLocaleString()} diamantes · {wallet.totalRecharged.toLocaleString()} recargadas</Text>
      </LinearGradient>

      <View style={styles.tabs}>
        <Chip label="Recargar" active={tab === 'recharge'} onPress={() => setTab('recharge')} />
        <Chip label="Historial" active={tab === 'history'} onPress={() => setTab('history')} />
      </View>

      {tab === 'recharge' ? (
        <>
          <View style={styles.grid}>
            {rechargePackages().map((pkg) => (
              <Pressable key={pkg.id} onPress={() => void buy(pkg)} disabled={buying !== null} style={styles.pkgWrap}>
                <GlassView padded variant={pkg.popular ? 'gold' : 'default'} style={styles.pkg}>
                  {pkg.popular ? <Text style={styles.popular}>POPULAR</Text> : null}
                  <Text style={styles.pkgCoins}>🪙 {pkg.coins.toLocaleString()}</Text>
                  {pkg.bonus ? <Text style={styles.bonus}>+{pkg.bonus} bonus</Text> : <Text style={styles.bonus}> </Text>}
                  <Text style={styles.price}>{buying === pkg.id ? 'Procesando…' : `US$ ${pkg.priceUsd.toFixed(2)}`}</Text>
                </GlassView>
              </Pressable>
            ))}
          </View>
          <Text style={typography.tiny}>Los pagos se procesan con App Store / Google Play. En modo demo las monedas se acreditan al instante.</Text>

          <SectionTitle title="Cambiar diamantes por monedas" />
          <GlassView padded style={{ gap: 10 }}>
            <Text style={typography.caption}>Recibes el 90% del valor en monedas. Disponibles: 💎 {wallet.diamonds}</Text>
            <TextField keyboardType="number-pad" placeholder="Cantidad de diamantes" value={exchange} onChangeText={(t) => setExchange(t.replace(/\D/g, ''))} />
            <Button
              title="Cambiar"
              variant="purple"
              onPress={() => {
                const amount = Number(exchange);
                if (exchangeDiamonds(amount)) {
                  showToast(`Cambiaste ${amount} 💎 por ${Math.floor(amount * 0.9)} 🪙`, 'success');
                  setExchange('');
                } else showToast('Cantidad inválida o diamantes insuficientes', 'error');
              }}
            />
          </GlassView>
        </>
      ) : (
        <GlassView padded>
          {transactions.length === 0 ? <Text style={typography.caption}>Sin movimientos todavía.</Text> : null}
          {transactions.map((tx) => (
            <View key={tx.id} style={styles.tx}>
              <View style={{ flex: 1 }}>
                <Text style={typography.bodyBold}>{TX_LABEL[tx.type]}</Text>
                <Text style={typography.caption} numberOfLines={1}>
                  {tx.description}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: tx.amount >= 0 ? colors.success : colors.danger, fontWeight: '800' }}>
                  {tx.amount >= 0 ? '+' : ''}
                  {tx.amount} {tx.currency === 'coins' ? '🪙' : '💎'}
                </Text>
                <Text style={typography.tiny}>{timeAgo(tx.createdAt)}</Text>
              </View>
            </View>
          ))}
        </GlassView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  balance: { padding: 20, borderRadius: radius.xl, gap: 4 },
  balanceLabel: { color: '#4A3200', fontWeight: '700' },
  balanceValue: { color: '#2A1A00', fontWeight: '900', fontSize: 32 },
  balanceSub: { color: '#4A3200', fontSize: 12 },
  tabs: { flexDirection: 'row', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pkgWrap: { width: '48%' },
  pkg: { alignItems: 'center', gap: 4 },
  popular: { position: 'absolute', top: 6, right: 8, color: colors.gold, fontSize: 9, fontWeight: '900' },
  pkgCoins: { color: colors.text, fontWeight: '900', fontSize: 18, marginTop: 6 },
  bonus: { color: colors.success, fontSize: 12, fontWeight: '700' },
  price: { color: colors.gold, fontWeight: '800' },
  tx: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.glassBorder },
});
