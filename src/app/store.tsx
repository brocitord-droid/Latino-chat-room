import { appAlert } from '@/components/ui/AppAlert';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, CoinAmount, GlassView, Screen, showToast } from '@/components/ui';
import { SeatThemeList } from '@/components/room/SeatThemePicker';
import { purchaseStoreItem, storeItems } from '@/services/economyService';
import { useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import type { StoreItem } from '@/types';
import { cameraFrameImage, isCameraFrameRef } from '@/constants/cameraFrames';
import { Glyph } from '@/components/ui/Glyph';

export default function StoreScreen() {
  const coins = useApp((s) => s.wallet.coins);
  const ownedFrames = useApp((s) => s.ownedFrames);
  const ownedEntrances = useApp((s) => s.ownedEntrances);
  const cameraFrameId = useApp((s) => s.user?.cameraFrameId ?? null);
  const [kind, setKind] = useState<StoreItem['kind'] | 'camera'>('frame');
  const items = storeItems().filter((i) =>
    kind === 'camera' ? i.kind === 'frame' && isCameraFrameRef(i.refId) : i.kind === kind && !(i.kind === 'frame' && isCameraFrameRef(i.refId)),
  );

  const owned = (item: StoreItem) =>
    item.kind === 'frame' && isCameraFrameRef(item.refId)
      ? cameraFrameId === item.refId
      : item.kind === 'frame'
        ? (ownedFrames as string[]).includes(item.refId)
        : (ownedEntrances as string[]).includes(item.refId);

  const buy = (item: StoreItem) =>
    appAlert(item.name, `¿Comprar por ${item.priceCoins.toLocaleString()} monedas (${item.durationDays} días)?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Comprar',
        onPress: async () => {
          const result = await purchaseStoreItem(item);
          if (result.ok) showToast(`${item.emoji} ${item.name} equipado`, 'success');
          else showToast(result.error, 'error');
        },
      },
    ]);

  return (
    <Screen back title="Tienda" scroll right={<CoinAmount amount={coins.toLocaleString()} size={13} />}>
      <View style={styles.tabs}>
        <Chip label="Marcos" active={kind === 'frame'} onPress={() => setKind('frame')} />
        <Chip label="Entradas" active={kind === 'entrance'} onPress={() => setKind('entrance')} />
        <Chip label="Burbujas" active={kind === 'bubble'} onPress={() => setKind('bubble')} />
        <Chip label="Asientos" active={kind === 'seat_theme'} onPress={() => setKind('seat_theme')} />
        <Chip label="Cámara" active={kind === 'camera'} onPress={() => setKind('camera')} />
      </View>
      {kind === 'camera' ? <Text style={typography.caption}>Marcos para tu recuadro en las salas de multi-cámara.</Text> : null}
      {kind === 'seat_theme' ? <SeatThemeList canApply={false} /> : null}
      <View style={styles.grid}>
        {items.map((item) => (
          <Pressable key={item.id} style={styles.cell} onPress={() => (owned(item) ? showToast('Ya lo tienes. Equípalo en Entradas y marcos.') : buy(item))}>
            <GlassView padded variant={owned(item) ? 'gold' : 'default'} style={styles.card}>
              {cameraFrameImage(item.refId) ? (
                <Image source={cameraFrameImage(item.refId)!} style={{ width: 96, height: 96 }} contentFit="contain" />
              ) : item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={{ width: 56, height: 56 }} contentFit="contain" />
              ) : item.color ? (
                <View style={{ backgroundColor: item.color, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ color: '#fff', fontWeight: '800' }}>¡Hola! <Glyph e="💬" /></Text>
                </View>
              ) : (
                <Glyph e={item.emoji} style={styles.emoji} />
              )}
              <Text style={typography.bodyBold} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.price}>{owned(item) ? '✓ Comprado' : `${item.priceCoins.toLocaleString()} monedas`}</Text>
              <Text style={typography.tiny}>{item.durationDays} días</Text>
            </GlassView>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%' },
  card: { alignItems: 'center', gap: 4 },
  emoji: { fontSize: 42 },
  price: { color: colors.gold, fontWeight: '800' },
});
