import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { VIP_PLANS } from '@/constants/catalog';
import { colors, gradients } from '@/theme';
import type { VipTier } from '@/types';
import { Glyph } from './Glyph';

export const LevelBadge = ({ level }: { level: number }) => (
  <LinearGradient
    colors={level >= 30 ? gradients.gold : gradients.purple}
    start={{ x: 0, y: 0 }}
    end={{ x: 1, y: 0 }}
    style={styles.badge}
  >
    <Text style={[styles.text, { color: level >= 30 ? '#2A1A00' : '#fff' }]}>Lv.{level}</Text>
  </LinearGradient>
);

export const VipBadge = ({ tier }: { tier: VipTier }) => {
  if (tier === 'none') return null;
  const plan = VIP_PLANS.find((p) => p.tier === tier);
  const isSvip = tier.startsWith('svip');
  return (
    <View style={[styles.badge, { backgroundColor: isSvip ? colors.gold : colors.purple }]}>
      <Text style={[styles.text, { color: isSvip ? '#2A1A00' : '#fff' }]}><Glyph e={isSvip ? '💎' : '👑'} size={11} color={isSvip ? '#2A1A00' : '#fff'} /> {plan?.name ?? tier.toUpperCase()}</Text>
    </View>
  );
};

export const RoleBadge = ({ role }: { role: 'host' | 'moderator' | 'member' }) => {
  if (role === 'member') return null;
  return (
    <View style={[styles.badge, { backgroundColor: role === 'host' ? colors.gold : colors.info }]}>
      <Text style={[styles.text, { color: role === 'host' ? '#2A1A00' : '#002033' }]}>{role === 'host' ? 'Anfitrión' : 'Mod'}</Text>
    </View>
  );
};

export const CountryFlag = ({ code }: { code: string }) => {
  if (code.length !== 2) return null;
  const flag = code
    .toUpperCase()
    .split('')
    .map((c) => String.fromCodePoint(127397 + c.charCodeAt(0)))
    .join('');
  return <Text style={styles.flag}>{flag}</Text>;
};

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, alignSelf: 'flex-start' },
  text: { fontSize: 10, fontWeight: '800' },
  flag: { fontSize: 13 },
});
