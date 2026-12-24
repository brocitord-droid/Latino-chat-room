import { createContext, useContext } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

/** Totales de regalos por usuario. null = el contador está apagado en esta sala. */
export const GiftCounterContext = createContext<Record<string, number> | null>(null);

/** Pastilla con el total de regalos recibido. Se dibuja encima del borde inferior del asiento (no cambia su tamaño). */
export const GiftCountPill = ({ userId, style }: { userId: string; style?: StyleProp<ViewStyle> }) => {
  const totals = useContext(GiftCounterContext);
  if (!totals) return null;
  return (
    <View pointerEvents="none" style={[styles.pill, style]}>
      <Text style={styles.text} numberOfLines={1}>
        <Glyph e="💗" /> {formatNumber(totals[userId] ?? 0)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 5, height: 14, borderRadius: 7, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: 0.5, borderColor: 'rgba(249,168,212,0.6)' },
  text: { color: '#fff', fontSize: 9, fontWeight: '800' },
});
