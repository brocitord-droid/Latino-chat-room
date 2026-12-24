import { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Button, Chip, CoinAmount, Sheet, showToast } from '@/components/ui';
import { GIFT_COUNTS, GIFTS, meetsVip } from '@/constants/catalog';
import { useApp } from '@/store/appStore';
import { colors, radius } from '@/theme/dark';

import { GiftIcon } from './GiftIcon';
import type { Gift, GiftCategory, PublicUser } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

const CATEGORIES: { id: GiftCategory; label: string }[] = [
  { id: 'popular', label: 'Popular' },
  { id: 'comida', label: 'Comida' },
  { id: 'navidad', label: 'Navidad' },
  { id: 'pais', label: 'Latino' },
  { id: 'lujo', label: 'Lujo' },
  { id: 'vip', label: 'VIP' },
  { id: 'pk', label: 'PK' },
];

interface GiftSheetProps {
  visible: boolean;
  onClose: () => void;
  recipients: PublicUser[];
  defaultRecipientId?: string;
  onSend: (gift: Gift, count: number, receiver: PublicUser) => Promise<{ ok: true } | { ok: false; error: string }>;
}

/** Tienda de regalos de la sala con categorías, destinatario y combo. */
export const GiftSheet = ({ visible, onClose, recipients, defaultRecipientId, onSend }: GiftSheetProps) => {
  const coins = useApp((s) => s.wallet.coins);
  const vipTier = useApp((s) => s.user?.vipTier ?? 'none');
  const [category, setCategory] = useState<GiftCategory>('popular');
  const [selected, setSelected] = useState<Gift | null>(null);
  const [count, setCount] = useState<number>(1);
  const [receiverId, setReceiverId] = useState<string | undefined>(defaultRecipientId);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (visible) setReceiverId(defaultRecipientId);
  }, [visible, defaultRecipientId]);

  const gifts = useMemo(() => GIFTS.filter((g) => g.category === category), [category]);
  const receiver = recipients.find((r) => r.id === (receiverId ?? defaultRecipientId)) ?? recipients[0];
  const total = (selected?.price ?? 0) * count;

  const send = async () => {
    if (!selected || !receiver) return;
    setSending(true);
    const result = await onSend(selected, count, receiver);
    setSending(false);
    if (!result.ok) {
      showToast(result.error, 'error');
      return;
    }
    showToast(`Enviaste ${selected.name} x${count} a ${receiver.displayName}`, 'success');
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Regalos" maxHeight="80%">
      {recipients.length === 0 ? <Text style={styles.noOne}>No hay nadie más en la sala para recibir regalos. No puedes enviarte regalos a ti mismo.</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recipients}>
        {recipients.map((r) => (
          <Pressable key={r.id} onPress={() => setReceiverId(r.id)} style={[styles.recipient, receiver?.id === r.id && styles.recipientActive]}>
            <Image source={{ uri: r.avatarUrl }} style={styles.recipientAvatar} />
            <Text style={styles.recipientName} numberOfLines={1}>
              {r.displayName}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.tabs}>
        {CATEGORIES.map((c) => (
          <Chip key={c.id} label={c.label} active={category === c.id} onPress={() => setCategory(c.id)} />
        ))}
      </View>

      <FlatList
        data={gifts}
        keyExtractor={(g) => g.id}
        numColumns={4}
        style={styles.grid}
        columnWrapperStyle={{ gap: 8 }}
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item }) => {
          const locked = !meetsVip(vipTier, item.vipOnly);
          return (
            <Pressable onPress={() => setSelected(item)} style={[styles.gift, selected?.id === item.id && styles.giftActive, locked && { opacity: 0.45 }]}>
              <GiftIcon gift={item} size={40} />
              <Text style={styles.giftName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.giftPrice}><Glyph e="🪙" /> {item.price}</Text>
              {item.vipOnly ? <Text style={styles.vipTag}>{item.vipOnly.toUpperCase()}</Text> : null}
            </Pressable>
          );
        }}
      />

      <View style={styles.counts}>
        {GIFT_COUNTS.map((c) => (
          <Chip key={c} label={`x${c}`} active={count === c} onPress={() => setCount(c)} />
        ))}
      </View>

      <View style={styles.footer}>
        <Pressable onPress={() => { onClose(); router.push('/wallet'); }}>
          <CoinAmount amount={coins} />
          <Text style={styles.recharge}>Recargar ›</Text>
        </Pressable>
        <Button title={selected ? `Enviar · ${total}` : 'Elige un regalo'} onPress={send} disabled={!selected || !receiver} loading={sending} />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  recipients: { gap: 10, paddingBottom: 8 },
  noOne: { color: colors.textSecondary, textAlign: 'center', marginBottom: 8 },
  recipient: { alignItems: 'center', width: 58, padding: 4, borderRadius: radius.md },
  recipientActive: { backgroundColor: 'rgba(245,197,66,0.2)' },
  recipientAvatar: { width: 40, height: 40, borderRadius: 20 },
  recipientName: { color: colors.textSecondary, fontSize: 10, marginTop: 2 },
  tabs: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 },
  grid: { maxHeight: 240 },
  gift: { flex: 1, maxWidth: '24%', alignItems: 'center', paddingVertical: 8, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'transparent' },
  giftActive: { borderColor: colors.gold, backgroundColor: 'rgba(245,197,66,0.15)' },
  giftName: { color: colors.text, fontSize: 11, fontWeight: '600' },
  giftPrice: { color: colors.gold, fontSize: 11, fontWeight: '700' },
  vipTag: { position: 'absolute', top: 2, right: 4, fontSize: 8, color: colors.goldLight, fontWeight: '800' },
  counts: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginVertical: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recharge: { color: colors.textMuted, fontSize: 12 },
});
