import { Image } from 'expo-image';
import { useEffect, useState as useStateBadges } from 'react';
import { fetchUserBadges } from '@/services/remoteCatalog';
import { MAX_COVERS, ProfileCovers } from '@/components/profile/ProfileCovers';
import { showToast } from '@/components/ui';
import { saveProfile } from '@/services/authService';
import { pickImage } from '@/services/deviceService';
import { uploadImage } from '@/services/socialService';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, CoinAmount, CountryFlag, GlassView, IconButton, LevelBadge, ListRow, Screen, VipBadge } from '@/components/ui';
import { useApp } from '@/store/appStore';
import { colors, gradients, radius, typography } from '@/theme';

export default function ProfileScreen() {
  const user = useApp((s) => s.user);
  const [coverBusy, setCoverBusy] = useStateBadges(false);
  const [badges, setBadges] = useStateBadges<{ id: string; name: string; imageUrl: string }[]>([]);
  useEffect(() => {
    if (user?.id) void fetchUserBadges(user.id).then(setBadges);
  }, [user?.id]);
  const wallet = useApp((s) => s.wallet);
  const couple = useApp((s) => s.couple);
  const familyId = useApp((s) => s.familyId);
  const vipExpiresAt = useApp((s) => s.vipExpiresAt);
  if (!user) return null;

  return (
    <Screen scroll right={<IconButton icon="settings" size={36} label="Ajustes" onPress={() => router.push('/profile/settings')} />}>
      <ProfileCovers
        urls={user.coverUrls ?? []}
        editable
        busy={coverBusy}
        onAdd={() =>
          void pickImage().then(async (uri) => {
            if (!uri) return;
            setCoverBusy(true);
            try {
              const url = await uploadImage('avatars', uri, user.id);
              await saveProfile({ coverUrls: [...(user.coverUrls ?? []), url].slice(0, MAX_COVERS) });
              showToast('Foto de portada agregada', 'success');
            } catch {
              showToast('No se pudo subir la foto', 'error');
            } finally {
              setCoverBusy(false);
            }
          })
        }
        onRemove={(i) => void saveProfile({ coverUrls: (user.coverUrls ?? []).filter((_, k) => k !== i) })}
      />
      <View style={styles.head}>
        <Avatar uri={user.avatarUrl} size={88} frameId={user.frameId} />
        <View style={styles.nameRow}>
          <Text style={typography.h2}>{user.displayName}</Text>
          <CountryFlag code={user.country} />
        </View>
        <Text style={typography.caption}>
          {user.handle} · ID {user.id.slice(-8).toUpperCase()}
        </Text>
        <View style={styles.badges}>
          <LevelBadge level={user.level} />
          <VipBadge tier={user.vipTier} />
          {user.officialBadge ? (
            <View style={styles.supportBadge}>
              <Text style={styles.supportText}>{user.officialBadge === 'oficial' ? '✅ Oficial' : user.officialBadge === 'agencia' ? `🏢 ${user.agencyName ?? 'Agencia'}` : '🎧 CS'}</Text>
            </View>
          ) : null}
          {badges.map((b) => (
            <Image key={b.id} source={{ uri: b.imageUrl }} style={{ width: 26, height: 26 }} contentFit="contain" accessibilityLabel={b.name} />
          ))}
          {user.supportBadge ? (
            <View style={styles.supportBadge} accessibilityLabel="Atención al cliente">
              <Text style={styles.supportText}>🎧 Atención al cliente</Text>
            </View>
          ) : null}
        </View>
        <Text style={[typography.body, styles.bio]}>{user.bio}</Text>
      </View>

      <View style={styles.stats}>
        <Pressable style={styles.stat} onPress={() => router.push('/profile/connections?tab=followers')}>
          <Text style={styles.statValue}>{user.followers}</Text>
          <Text style={typography.caption}>Seguidores</Text>
        </Pressable>
        <Pressable style={styles.stat} onPress={() => router.push('/profile/connections?tab=following')}>
          <Text style={styles.statValue}>{user.following}</Text>
          <Text style={typography.caption}>Siguiendo</Text>
        </Pressable>
        <Pressable style={styles.stat} onPress={() => router.push('/profile/connections?tab=friends')}>
          <Text style={styles.statValue}>💜</Text>
          <Text style={typography.caption}>Amigos</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => router.push('/wallet')}>
        <LinearGradient colors={gradients.gold} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.wallet}>
          <View>
            <Text style={styles.walletLabel}>Mi billetera</Text>
            <Text style={styles.walletCoins}>🪙 {wallet.coins}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.walletLabel}>Diamantes</Text>
            <Text style={styles.walletCoins}>💎 {wallet.diamonds}</Text>
          </View>
        </LinearGradient>
      </Pressable>

      <Pressable onPress={() => router.push('/vip')}>
        <LinearGradient colors={gradients.purple} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.vip}>
          <Text style={styles.vipText}>👑 {user.vipTier === 'none' ? 'Hazte VIP / SVIP' : `Eres ${user.vipTier.toUpperCase()}`}</Text>
          <Text style={styles.vipSub}>{vipExpiresAt ? `Vence ${new Date(vipExpiresAt).toLocaleDateString()}` : 'Marcos, entradas y regalos exclusivos'}</Text>
        </LinearGradient>
      </Pressable>

      <GlassView padded>
        {user.teamRole ? (
          <ListRow icon="shield-checkmark" title="Panel del equipo" subtitle="Reportes y denuncias" onPress={() => router.push('/team')} />
        ) : null}
        <ListRow icon="podium" title="Ranking" subtitle="Top de riqueza y carisma" onPress={() => router.push('/ranking')} />
        <ListRow icon="trophy" title="Misiones y arcón diario" onPress={() => router.push('/missions')} />
        <ListRow icon="heart" iconColor={colors.magenta} title="Pareja / CP" value={couple ? couple.partner.displayName : 'Sin pareja'} onPress={() => router.push('/profile/couple')} />
        <ListRow icon="car-sport" title="Entradas y marcos" onPress={() => router.push('/profile/entrance')} />
        <ListRow icon="storefront" title="Tienda" onPress={() => router.push('/store')} />
        <ListRow icon="diamond" title="Privilegios" onPress={() => router.push('/profile/privileges')} />
      </GlassView>

      <GlassView padded>
        <ListRow icon="people" title="Familia" value={familyId ? 'Miembro' : 'Unirse'} onPress={() => router.push('/families')} />
        <ListRow icon="business" title="Agencias" onPress={() => router.push('/agencies')} />
        <ListRow icon="git-network" title="Conexiones" onPress={() => router.push('/profile/connections')} />
      </GlassView>

      <GlassView padded>
        <ListRow icon="key" title="Permisos" onPress={() => router.push('/profile/permissions')} />
        <ListRow icon="pulse" title="Diagnóstico de red y app" onPress={() => router.push('/profile/diagnostics')} />
        <ListRow icon="settings" title="Ajustes" onPress={() => router.push('/profile/settings')} />
      </GlassView>
      <View style={{ alignItems: 'center' }}>
        <CoinAmount amount={`${wallet.totalRecharged} recargadas en total`} size={12} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  supportBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(56,189,248,0.18)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.5)' },
  supportText: { color: '#7DD3FC', fontSize: 11, fontWeight: '800' },
  head: { alignItems: 'center', gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badges: { flexDirection: 'row', gap: 6 },
  bio: { textAlign: 'center', color: colors.textSecondary },
  stats: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '900' },
  wallet: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderRadius: radius.lg },
  walletLabel: { color: '#4A3200', fontWeight: '700', fontSize: 12 },
  walletCoins: { color: '#2A1A00', fontWeight: '900', fontSize: 22 },
  vip: { padding: 14, borderRadius: radius.lg },
  vipText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  vipSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
});
