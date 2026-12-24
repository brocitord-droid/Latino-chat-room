import { appAlert } from '@/components/ui/AppAlert';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Sheet, showToast } from '@/components/ui';
import { SEAT_THEMES, type SeatTheme } from '@/constants/seatImages';
import { purchaseSeatTheme, seatThemeExpiry } from '@/services/economyService';
import { useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme/dark';
import type { SeatThemeId } from '@/types';

const formatDate = (ts: number) => new Date(ts).toLocaleDateString('es', { day: 'numeric', month: 'short' });

const confirm = (title: string, message: string, onOk: () => void) => {
  if (Platform.OS === 'web') {
    onOk();
    return;
  }
  appAlert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Comprar', onPress: onOk },
  ]);
};

interface SeatThemeListProps {
  /** Tema aplicado ahora mismo en la sala (si estás en una). */
  appliedId?: SeatThemeId;
  /** Solo el anfitrión de la sala puede aplicar. */
  canApply: boolean;
  onApply?: (id: SeatThemeId) => void;
}

/** Lista de temas de asiento con vista previa, compra por 15 días, renovación y aplicación. */
export const SeatThemeList = ({ appliedId, canApply, onApply }: SeatThemeListProps) => {
  useApp((s) => s.ownedSeatThemes); // re-render tras comprar
  const coins = useApp((s) => s.wallet.coins);

  const buy = (theme: SeatTheme) =>
    confirm(theme.name, `¿Comprar por ${theme.priceCoins.toLocaleString()} monedas durante ${theme.durationDays} días?`, async () => {
      const result = await purchaseSeatTheme(theme.id);
      if (!result.ok) {
        showToast(result.error, 'error');
        return;
      }
      showToast(`${theme.name} activo hasta el ${formatDate(result.expiresAt)}`, 'success');
      if (canApply) onApply?.(theme.id);
    });

  return (
    <View style={{ gap: 10 }}>
      {SEAT_THEMES.map((theme) => {
        const expiry = seatThemeExpiry(theme.id);
        const owned = theme.priceCoins === 0 || expiry !== null;
        const applied = appliedId === theme.id;
        return (
          <GlassView key={theme.id} padded variant={applied ? 'gold' : 'default'} style={styles.card}>
            <View style={styles.previews}>
              <Image source={theme.open} style={styles.icon} resizeMode="contain" accessibilityLabel="Asiento abierto" />
              <Image source={theme.locked} style={styles.icon} resizeMode="contain" accessibilityLabel="Asiento cerrado" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={typography.bodyBold}>{theme.name}</Text>
              <Text style={typography.caption} numberOfLines={2}>
                {theme.description}
              </Text>
              <Text style={[styles.status, applied && { color: colors.success }]}>
                {applied
                  ? '✓ Aplicado en tu sala'
                  : theme.priceCoins === 0
                    ? 'Gratis'
                    : expiry
                      ? `Tuyo hasta el ${formatDate(expiry)}`
                      : `${theme.priceCoins.toLocaleString()} monedas · ${theme.durationDays} días`}
              </Text>
            </View>
            <View style={styles.actions}>
              {owned && canApply && !applied ? <Button small title="Aplicar" onPress={() => onApply?.(theme.id)} /> : null}
              {theme.priceCoins > 0 ? (
                <Button
                  small
                  variant={owned ? 'ghost' : 'gold'}
                  title={owned ? '+15 días' : 'Comprar'}
                  disabled={coins < theme.priceCoins}
                  onPress={() => buy(theme)}
                />
              ) : null}
            </View>
          </GlassView>
        );
      })}
      <Text style={styles.note}>
        Los temas de pago duran {SEAT_THEMES.find((t) => t.durationDays > 0)?.durationDays ?? 15} días desde la compra. Al caducar, tu sala vuelve al tema Normal.
        {canApply ? '' : ' Aplícalos desde tu sala: Más > Tema de asientos.'}
      </Text>
    </View>
  );
};

export const SeatThemeSheet = ({
  visible,
  onClose,
  appliedId,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  appliedId: SeatThemeId;
  onApply: (id: SeatThemeId) => void;
}) => (
  <Sheet visible={visible} onClose={onClose} title="Tema de asientos" maxHeight="85%" scroll>
    <SeatThemeList appliedId={appliedId} canApply onApply={onApply} />
  </Sheet>
);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.lg },
  previews: { flexDirection: 'row', gap: 2 },
  icon: { width: 48, height: 48 },
  status: { color: colors.gold, fontWeight: '800', fontSize: 12 },
  actions: { gap: 6, alignItems: 'stretch' },
  note: { ...typography.tiny, textAlign: 'center' },
});
