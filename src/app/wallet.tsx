import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, GlassView, Screen, SectionTitle, TextField, showToast } from '@/components/ui';
import { exchangeDiamondsServer, hasRecharged, purchaseCoins, rechargePackages, syncWalletFromServer } from '@/services/economyService';
import { initStore, restorePending, storePrice } from '@/services/iapService';
import { supabase } from '@/services/supabase';
import { WITHDRAW_METHODS, WITHDRAW_MIN, myWithdrawals, requestWithdrawal, usdForDiamonds, type WithdrawMethod } from '@/services/withdrawalService';
import { useAsync } from '@/hooks/useAsync';
import { useApp } from '@/store/appStore';
import { colors, gradients, radius, typography } from '@/theme';
import type { RechargePackage, TransactionType } from '@/types';
import { timeAgo } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

const TX_LABEL: Record<TransactionType, string> = {
  recharge: 'Recarga',
  gift_sent: 'Regalo enviado',
  gift_received: 'Regalo recibido',
  vip: 'VIP',
  mission: 'Recompensa',
  exchange: 'Cambio',
  store: 'Tienda',
  global_chat: 'Mensaje global',
};

export default function WalletScreen() {
  const wallet = useApp((s) => s.wallet);
  const transactions = useApp((s) => s.transactions);
  const [buying, setBuying] = useState<string | null>(null);
  const [exchange, setExchange] = useState('');
  const [tab, setTab] = useState<'recharge' | 'history'>('recharge');

  const [, setPricesReady] = useState(0);
  // Primera recarga: monedas x2 (lo decide el servidor).
  const [firstBonus, setFirstBonus] = useState(false);
  useEffect(() => {
    void hasRecharged().then((r) => setFirstBonus(!r));
  }, []);
  const [wdAmount, setWdAmount] = useState('');
  const [wdMethod, setWdMethod] = useState<WithdrawMethod>('paypal');
  const [wdAccount, setWdAccount] = useState('');
  const [wdBusy, setWdBusy] = useState(false);
  const withdrawals = useAsync(() => myWithdrawals(), []);
  // Conecta con Google Play / App Store: precios en tu moneda y recupera compras pagadas sin acreditar.
  useEffect(() => {
    if (!supabase) return;
    void initStore(rechargePackages()).then(async (ok) => {
      if (!ok) return;
      setPricesReady((n) => n + 1);
      const got = await restorePending();
      if (got > 0) {
        await syncWalletFromServer();
        showToast(`Recuperamos una compra: +${got} monedas`, 'success');
      }
    });
  }, []);

  const buy = async (pkg: RechargePackage) => {
    setBuying(pkg.id);
    const result = await purchaseCoins(pkg);
    setBuying(null);
    if (result.ok) {
      showToast(`+${pkg.coins + pkg.bonus + (firstBonus ? pkg.coins : 0)} monedas`, 'success');
      setFirstBonus(false);
    }
    else showToast(result.error, 'error');
  };

  return (
    <Screen back title="Billetera" scroll>
      <LinearGradient colors={gradients.gold} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balance}>
        <Text style={styles.balanceLabel}>Saldo de monedas</Text>
        <Text style={styles.balanceValue}><Glyph e="🪙" /> {wallet.coins.toLocaleString()}</Text>
        <Text style={styles.balanceSub}><Glyph e="💎" /> {wallet.diamonds.toLocaleString()} diamantes · {wallet.totalRecharged.toLocaleString()} recargadas</Text>
      </LinearGradient>

      <View style={styles.tabs}>
        <Chip label="Recargar" active={tab === 'recharge'} onPress={() => setTab('recharge')} />
        <Chip label="Historial" active={tab === 'history'} onPress={() => setTab('history')} />
      </View>

      {tab === 'recharge' ? (
        <>
          {firstBonus ? (
            <LinearGradient colors={['#F43F5E', '#D946EF', '#8B5CF6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.promo}>
              <Text style={styles.promoTitle}><Glyph e="🎁" /> ¡Primera recarga x2!</Text>
              <Text style={styles.promoSub}>Tu primera compra te da el doble de monedas.</Text>
            </LinearGradient>
          ) : null}
          <View style={styles.grid}>
            {rechargePackages().map((pkg) => (
              <Pressable key={pkg.id} onPress={() => void buy(pkg)} disabled={buying !== null} style={styles.pkgWrap}>
                <GlassView padded variant={pkg.popular ? 'gold' : 'default'} style={styles.pkg}>
                  {pkg.popular ? <Text style={styles.popular}>POPULAR</Text> : null}
                  <Text style={styles.pkgCoins}><Glyph e="🪙" /> {(firstBonus ? pkg.coins * 2 : pkg.coins).toLocaleString()}</Text>
                  {firstBonus ? <Text style={styles.x2}>x2 primera recarga</Text> : null}
                  {pkg.bonus ? <Text style={styles.bonus}>+{pkg.bonus} bonus</Text> : <Text style={styles.bonus}> </Text>}
                  <Text style={styles.price}>{buying === pkg.id ? 'Procesando…' : storePrice(pkg.productId) ?? `US$ ${pkg.priceUsd.toFixed(2)}`}</Text>
                </GlassView>
              </Pressable>
            ))}
          </View>
          <Text style={typography.tiny}>Los pagos se procesan de forma segura con Google Play o App Store. Las monedas se acreditan cuando la tienda confirma el pago.</Text>

          <SectionTitle title="Cambiar diamantes por monedas" />
          <GlassView padded style={{ gap: 10 }}>
            <Text style={typography.caption}>Recibes el 90% del valor en monedas. Disponibles: <Glyph e="💎" /> {wallet.diamonds}</Text>
            <TextField keyboardType="number-pad" placeholder="Cantidad de diamantes" value={exchange} onChangeText={(t) => setExchange(t.replace(/\D/g, ''))} />
            <Button
              title="Cambiar"
              variant="purple"
              onPress={() => {
                const amount = Number(exchange);
                void exchangeDiamondsServer(amount).then((r) => {
                  if (r.ok) {
                    showToast(`Cambiaste ${amount} diamantes por ${r.got} monedas`, 'success');
                    setExchange('');
                  } else showToast(r.error, 'error');
                });
              }}
            />
          </GlassView>
        </>
      ) : null}

      {tab === 'recharge' && supabase ? (
        <>
          <SectionTitle title="Retirar diamantes a dinero" />
          <GlassView padded style={{ gap: 10 }}>
            <Text style={typography.caption}>
              1,000 <Glyph e="💎" /> = US$ 5.00 · mínimo {WITHDRAW_MIN.toLocaleString()} <Glyph e="💎" />. El equipo revisa y paga en 1 a 3 días hábiles. Disponibles: <Glyph e="💎" /> {wallet.diamonds.toLocaleString()}
            </Text>
            <View style={styles.tabs}>
              {WITHDRAW_METHODS.map((m) => (
                <Chip key={m.id} label={m.label} active={wdMethod === m.id} onPress={() => setWdMethod(m.id)} />
              ))}
            </View>
            <TextField placeholder={WITHDRAW_METHODS.find((m) => m.id === wdMethod)?.placeholder} value={wdAccount} onChangeText={setWdAccount} autoCapitalize="none" />
            <TextField keyboardType="number-pad" placeholder={`Diamantes (mínimo ${WITHDRAW_MIN})`} value={wdAmount} onChangeText={(t) => setWdAmount(t.replace(/\D/g, ''))} />
            {Number(wdAmount) > 0 ? <Text style={typography.bodyBold}>Recibirás US$ {usdForDiamonds(Number(wdAmount)).toFixed(2)}</Text> : null}
            <Button
              title={wdBusy ? 'Enviando…' : 'Solicitar retiro'}
              variant="gold"
              disabled={wdBusy}
              onPress={async () => {
                setWdBusy(true);
                const r = await requestWithdrawal(Number(wdAmount), wdMethod, wdAccount);
                setWdBusy(false);
                if (r.ok) {
                  showToast(`Solicitud enviada: US$ ${r.usd.toFixed(2)}`, 'success');
                  setWdAmount('');
                  await syncWalletFromServer();
                  withdrawals.reload();
                } else showToast(r.error, 'error');
              }}
            />
            {(withdrawals.data ?? []).map((w) => (
              <View key={w.id} style={styles.tx}>
                <View style={{ flex: 1 }}>
                  <Text style={typography.bodyBold}>US$ {w.usd.toFixed(2)} · {WITHDRAW_METHODS.find((m) => m.id === w.method)?.label}</Text>
                  <Text style={typography.caption}>{w.diamonds.toLocaleString()} <Glyph e="💎" /> · {timeAgo(w.createdAt)}{w.note ? ` · ${w.note}` : ''}</Text>
                </View>
                <Text style={{ fontWeight: '800', color: w.status === 'paid' ? colors.success : w.status === 'rejected' ? colors.danger : colors.gold }}>
                  {w.status === 'paid' ? 'Pagado' : w.status === 'rejected' ? 'Rechazado' : 'Pendiente'}
                </Text>
              </View>
            ))}
          </GlassView>
        </>
      ) : null}

      {tab === 'history' ? (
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
                  {tx.amount} <Glyph e={tx.currency === 'coins' ? '🪙' : '💎'} size={14} />
                </Text>
                <Text style={typography.tiny}>{timeAgo(tx.createdAt)}</Text>
              </View>
            </View>
          ))}
        </GlassView>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  promo: { borderRadius: 18, padding: 14, gap: 2, marginBottom: 12 },
  promoTitle: { color: '#fff', fontWeight: '900', fontSize: 17 },
  promoSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13 },
  x2: { color: '#F43F5E', fontWeight: '900', fontSize: 11 },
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
