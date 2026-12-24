import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Avatar, CoinAmount, GlassView, ListRow, Screen, showToast, VipBadge, LevelBadge } from '@/components/ui';
import { shownId } from '@/constants/profileId';
import { fetchUserBadges } from '@/services/remoteCatalog';
import { enterRoom } from '@/services/roomNavigation';
import { fetchMoments, fetchProfileStats, type ProfileStats } from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, spacing } from '@/theme';
import { usePalette } from '@/theme/palette';
import type { Moment } from '@/types';
import { formatNumber, timeAgo } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

type Tab = 'moments' | 'achievements' | 'menu';
const XP_PER_LEVEL = 1000;
const NEON = ['#D946EF', '#A21CAF'] as const;

export default function ProfileScreen() {
  const pal = usePalette();
  const user = useApp((s) => s.user);
  const wallet = useApp((s) => s.wallet);
  const couple = useApp((s) => s.couple);
  const familyId = useApp((s) => s.familyId);
  const vipExpiresAt = useApp((s) => s.vipExpiresAt);
  const [badges, setBadges] = useState<{ id: string; name: string; imageUrl: string }[]>([]);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [tab, setTab] = useState<Tab>('moments');

  useEffect(() => {
    if (user?.id) void fetchUserBadges(user.id).then(setBadges);
  }, [user?.id]);

  // Se refresca cada vez que vuelves al perfil (nuevas publicaciones, seguidores, visitas…).
  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      void fetchProfileStats(user.id).then(setStats);
      void fetchMoments(user.id).then(setMoments).catch(() => undefined);
    }, [user?.id]),
  );

  if (!user) return null;

  const isVip = user.vipTier !== 'none';
  const level = stats?.level ?? user.level;
  const xp = stats?.xp ?? 0;
  const maxed = level >= 100;
  const xpInLevel = maxed ? XP_PER_LEVEL : xp % XP_PER_LEVEL;
  const progress = Math.min(1, xpInLevel / XP_PER_LEVEL);
  const cover = user.coverUrls?.[0];
  const id = shownId(user);

  const copyId = async () => {
    await Clipboard.setStringAsync(String(id));
    showToast('ID copiado', 'success');
  };
  const share = () => void Share.share({ message: `¡Sígueme en Latino Chat Room! ${user.displayName} · ID ${id}` });
  const openMyRoom = () => {
    if (stats?.roomId) void enterRoom(stats.roomId);
    else router.push('/live');
  };

  const tiles: { icon: keyof typeof Ionicons.glyphMap; color: string; label: string; onPress: () => void; active?: boolean }[] = [
    { icon: 'home', color: '#F0ABFC', label: 'Mi Sala', onPress: openMyRoom, active: true },
    { icon: 'people', color: '#60A5FA', label: 'Amigos', onPress: () => router.push('/profile/connections?tab=friends') },
    { icon: 'heart', color: '#F472B6', label: 'Pareja CP', onPress: () => router.push('/profile/couple') },
    { icon: 'ribbon', color: '#FACC15', label: 'Familia', onPress: () => router.push('/families') },
    { icon: 'business', color: '#38BDF8', label: 'Agencia', onPress: () => router.push('/agencies') },
    { icon: 'gift', color: '#FBBF24', label: 'Tienda', onPress: () => router.push('/store') },
  ];

  return (
    <Screen scroll edges={[]}>
      {/* Portada con botones de compartir y ajustes. */}
      <View style={styles.cover}>
        {cover ? (
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        ) : (
          <LinearGradient colors={['#4C1D95', '#A21CAF', 'rgba(190,24,93,0)']} locations={[0, 0.55, 1]} start={{ x: 0.2, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        )}
        {cover ? <LinearGradient colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', pal.background]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} /> : null}
        <View style={styles.coverButtons}>
          <RoundGlass icon="share-outline" label="Compartir perfil" onPress={share} />
          <RoundGlass icon="settings-outline" label="Ajustes" onPress={() => router.push('/profile/settings')} />
        </View>
      </View>

      {/* Foto, nombre, ID, estado y biografía. */}
      <View style={styles.headRow}>
        <View style={styles.avatarWrap}>
          <LinearGradient colors={['#FDE68A', '#F59E0B', '#FDE68A']} style={styles.avatarRing}>
            <Avatar uri={user.avatarUrl} size={104} frameId={user.frameId} showCrown={isVip} />
          </LinearGradient>
          {isVip ? (
            <View style={styles.vipTag}>
              <VipBadge tier={user.vipTier} />
            </View>
          ) : null}
        </View>
        <View style={styles.headInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: pal.text }]} numberOfLines={1}>{user.displayName}</Text>
            {isVip ? <Glyph e="👑" style={styles.crown} /> : null}
            {user.officialBadge || user.teamRole ? <Ionicons name="checkmark-circle" size={20} color="#EC4899" /> : null}
          </View>
          <View style={styles.idRow}>
            <Pressable onPress={() => void copyId()} style={styles.idPress} hitSlop={6} accessibilityLabel="Copiar ID">
              <Text style={[styles.idText, { color: pal.textSecondary }]}>ID: {id}</Text>
              <Ionicons name="copy-outline" size={15} color={pal.textSecondary} />
            </Pressable>
            <Pressable onPress={() => router.push('/profile/edit')} style={[styles.editBtn, { borderColor: pal.glassBorder }]} accessibilityLabel="Editar perfil">
              <Ionicons name="pencil" size={14} color={pal.text} />
              <Text style={[styles.editText, { color: pal.text }]}>Editar</Text>
            </Pressable>
          </View>
          <View style={styles.onlineRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineText}>En línea</Text>
          </View>
        </View>
      </View>
      {user.bio ? <Text style={[styles.bio, { color: pal.textSecondary }]}>{user.bio}</Text> : null}
      {badges.length > 0 || user.officialBadge || user.supportBadge ? (
        <View style={styles.badgeRow}>
          <LevelBadge level={level} />
          {user.officialBadge ? (
            <View style={styles.pillBadge}>
              <Text style={styles.pillText}><Glyph e={user.officialBadge === 'oficial' ? '✅' : user.officialBadge === 'agencia' ? '🏢' : '🎧'} size={12} /> {user.officialBadge === 'oficial' ? 'Oficial' : user.officialBadge === 'agencia' ? user.agencyName ?? 'Agencia' : 'CS'}</Text>
            </View>
          ) : null}
          {user.supportBadge ? (
            <View style={styles.pillBadge}>
              <Text style={styles.pillText}><Glyph e="🎧" /> Atención al cliente</Text>
            </View>
          ) : null}
          {badges.map((b) => (
            <Image key={b.id} source={{ uri: b.imageUrl }} style={{ width: 26, height: 26 }} contentFit="contain" accessibilityLabel={b.name} />
          ))}
        </View>
      ) : null}

      {/* Seguidores, siguiendo, me gusta y visitas. */}
      <View style={styles.stats}>
        <Stat value={stats?.followers ?? user.followers} label="Seguidores" onPress={() => router.push('/profile/connections?tab=followers')} />
        <View style={[styles.sep, { backgroundColor: pal.glassBorder }]} />
        <Stat value={stats?.following ?? user.following} label="Siguiendo" onPress={() => router.push('/profile/connections?tab=following')} />
        <View style={[styles.sep, { backgroundColor: pal.glassBorder }]} />
        <Stat value={stats?.likes ?? 0} label="Me gusta" />
        <View style={[styles.sep, { backgroundColor: pal.glassBorder }]} />
        <Stat value={stats?.visits ?? 0} label="Visitas" />
      </View>

      {/* Nivel y experiencia. */}
      <Pressable onPress={() => router.push('/profile/privileges')}>
        <LinearGradient colors={['rgba(217,70,239,0.16)', 'rgba(91,33,182,0.12)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.levelCard}>
          <Glyph e="👑" style={styles.levelCrown} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.levelTop}>
              <Text style={[styles.levelTitle, { color: pal.text }]}>Nivel {level}</Text>
              <Text style={[styles.levelXp, { color: pal.textSecondary }]}>
                {maxed ? 'Nivel máximo' : `${xpInLevel.toLocaleString()} / ${XP_PER_LEVEL.toLocaleString()} EXP`}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <LinearGradient colors={['#F0ABFC', '#D946EF', '#A21CAF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.barFill, { width: `${Math.max(3, progress * 100)}%` }]} />
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={pal.text} />
        </LinearGradient>
      </Pressable>

      {/* Diamantes y monedas. */}
      <View style={[styles.walletCard, { borderColor: 'rgba(96,165,250,0.35)' }]}>
        <Pressable style={styles.walletHalf} onPress={() => router.push('/wallet')} accessibilityLabel="Diamantes">
          <Glyph e="💎" style={styles.walletIcon} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.walletValue, { color: pal.text }]} numberOfLines={1} adjustsFontSizeToFit>{wallet.diamonds.toLocaleString()}</Text>
            <Text style={[styles.walletLabel, { color: pal.textSecondary }]}>Diamantes</Text>
          </View>
          <View style={styles.plus}><Ionicons name="add" size={20} color="#fff" /></View>
        </Pressable>
        <View style={[styles.walletSep, { backgroundColor: pal.glassBorder }]} />
        <Pressable style={styles.walletHalf} onPress={() => router.push('/wallet')} accessibilityLabel="Monedas">
          <Glyph e="🪙" style={styles.walletIcon} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.walletValue, { color: pal.text }]} numberOfLines={1} adjustsFontSizeToFit>{wallet.coins.toLocaleString()}</Text>
            <Text style={[styles.walletLabel, { color: pal.textSecondary }]}>Monedas</Text>
          </View>
          <View style={styles.plus}><Ionicons name="add" size={20} color="#fff" /></View>
        </Pressable>
      </View>

      {/* Accesos rápidos. */}
      <View style={styles.tiles}>
        {tiles.map((t) => (
          <Pressable key={t.label} onPress={t.onPress} style={styles.tilePress} accessibilityLabel={t.label}>
            {t.active ? (
              <LinearGradient colors={['rgba(217,70,239,0.55)', 'rgba(126,34,206,0.55)']} style={[styles.tile, styles.tileActive]}>
                <Ionicons name={t.icon} size={26} color={t.color} />
                <Text style={styles.tileLabelActive} numberOfLines={1}>{t.label}</Text>
              </LinearGradient>
            ) : (
              <View style={[styles.tile, { borderColor: pal.glassBorder }]}>
                <Ionicons name={t.icon} size={26} color={t.color} />
                <Text style={[styles.tileLabel, { color: pal.text }]} numberOfLines={1}>{t.label}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {/* Pestañas. */}
      <View style={[styles.tabs, { borderColor: pal.glassBorder }]}>
        {([['moments', 'Momentos'], ['achievements', 'Logros'], ['menu', 'Más']] as [Tab, string][]).map(([k, label]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={styles.tabPress}>
            {tab === k ? (
              <LinearGradient colors={NEON} style={styles.tabOn}>
                <Text style={styles.tabOnText}>{label}</Text>
              </LinearGradient>
            ) : (
              <Text style={[styles.tabText, { color: pal.text }]}>{label}</Text>
            )}
          </Pressable>
        ))}
      </View>

      {tab === 'moments' ? (
        <>
          <View style={[styles.composer, { borderColor: pal.glassBorder }]}>
            <Avatar uri={user.avatarUrl} size={42} />
            <Pressable style={{ flex: 1 }} onPress={() => router.push('/moments/create')}>
              <Text style={[styles.composerText, { color: pal.textMuted }]}>¿Qué estás pensando?</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/moments/create')} hitSlop={6} accessibilityLabel="Publicar foto">
              <Ionicons name="image-outline" size={22} color={pal.text} />
            </Pressable>
            <Pressable onPress={() => router.push('/moments/create')} accessibilityLabel="Publicar">
              <LinearGradient colors={NEON} style={styles.publish}>
                <Text style={styles.publishText}>Publicar</Text>
              </LinearGradient>
            </Pressable>
          </View>
          {moments.length === 0 ? (
            <Text style={[styles.empty, { color: pal.textMuted }]}>Todavía no has publicado nada. ¡Comparte tu primer momento! <Glyph e="✨" /></Text>
          ) : (
            moments.map((m) => <MomentCard key={m.id} moment={m} />)
          )}
        </>
      ) : null}

      {tab === 'achievements' ? (
        <GlassView padded>
          <Text style={[styles.sectionTitle, { color: pal.text }]}>Insignias</Text>
          {badges.length === 0 ? (
            <Text style={[styles.empty, { color: pal.textMuted }]}>Aún no tienes insignias. Cumple misiones y sube de nivel para ganarlas.</Text>
          ) : (
            <View style={styles.badgeGrid}>
              {badges.map((b) => (
                <View key={b.id} style={styles.badgeCell}>
                  <Image source={{ uri: b.imageUrl }} style={{ width: 48, height: 48 }} contentFit="contain" />
                  <Text style={[styles.badgeName, { color: pal.textSecondary }]} numberOfLines={1}>{b.name}</Text>
                </View>
              ))}
            </View>
          )}
          <ListRow icon="trophy" title="Misiones y arcón diario" onPress={() => router.push('/missions')} />
          <ListRow icon="podium" title="Ranking" subtitle="Top de riqueza y carisma" onPress={() => router.push('/ranking')} />
          <ListRow icon="diamond" title="Privilegios de nivel" onPress={() => router.push('/profile/privileges')} />
        </GlassView>
      ) : null}

      {tab === 'menu' ? (
        <>
          <Pressable onPress={() => router.push('/vip')}>
            <LinearGradient colors={['#7C3AED', '#C026D3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.vip}>
              <Text style={styles.vipText}><Glyph e="👑" /> {isVip ? `Eres ${user.vipTier.toUpperCase()}` : 'Hazte VIP / SVIP'}</Text>
              <Text style={styles.vipSub}>{vipExpiresAt ? `Vence ${new Date(vipExpiresAt).toLocaleDateString()}` : 'Marcos, entradas y regalos exclusivos'}</Text>
            </LinearGradient>
          </Pressable>
          <GlassView padded>
            {user.teamRole ? <ListRow icon="shield-checkmark" title="Panel del equipo" subtitle="Reportes y denuncias" onPress={() => router.push('/team')} /> : null}
            <ListRow icon="heart" iconColor={colors.magenta} title="Pareja / CP" value={couple ? couple.partner.displayName : 'Sin pareja'} onPress={() => router.push('/profile/couple')} />
            <ListRow icon="people" title="Familia" value={familyId ? 'Miembro' : 'Unirse'} onPress={() => router.push('/families')} />
            <ListRow icon="car-sport" title="Entradas y marcos" onPress={() => router.push('/profile/entrance')} />
            <ListRow icon="wallet" title="Billetera" onPress={() => router.push('/wallet')} />
            <ListRow icon="git-network" title="Conexiones" onPress={() => router.push('/profile/connections')} />
          </GlassView>
          <GlassView padded>
            <ListRow icon="key" title="Permisos" onPress={() => router.push('/profile/permissions')} />
            <ListRow icon="settings" title="Ajustes" onPress={() => router.push('/profile/settings')} />
          </GlassView>
          <View style={{ alignItems: 'center' }}>
            <CoinAmount amount={`${wallet.totalRecharged} recargadas en total`} size={12} />
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const RoundGlass = ({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} style={styles.roundGlass} accessibilityLabel={label}>
    <Ionicons name={icon} size={22} color="#fff" />
  </Pressable>
);

const Stat = ({ value, label, onPress }: { value: number; label: string; onPress?: () => void }) => {
  const pal = usePalette();
  return (
    <Pressable style={styles.stat} onPress={onPress} disabled={!onPress}>
      <Text style={[styles.statValue, { color: pal.text }]}>{formatNumber(value)}</Text>
      <Text style={[styles.statLabel, { color: pal.textSecondary }]}>{label}</Text>
    </Pressable>
  );
};

const MomentCard = ({ moment }: { moment: Moment }) => {
  const pal = usePalette();
  return (
    <Pressable onPress={() => router.push('/moments')} style={[styles.post, { borderColor: pal.glassBorder }]}>
      <View style={styles.postHead}>
        <Avatar uri={moment.author.avatarUrl} size={42} frameId={moment.author.frameId} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.postName, { color: pal.text }]} numberOfLines={1}>
            {moment.author.displayName} {moment.author.vipTier !== 'none' ? <Glyph e="👑" size={15} /> : null}
          </Text>
          <Text style={[styles.postTime, { color: pal.textMuted }]}>{timeAgo(moment.createdAt)} · <Glyph e="🌐" /></Text>
        </View>
      </View>
      {moment.text ? <Text style={[styles.postText, { color: pal.text }]}>{moment.text}</Text> : null}
      {moment.imageUrl ? <Image source={{ uri: moment.imageUrl }} style={styles.postImage} contentFit="cover" transition={200} /> : null}
      <View style={styles.postActions}>
        <Text style={[styles.postAction, { color: pal.textSecondary }]}><Glyph e={moment.likedByMe ? '❤' : '🤍'} size={15} /> {moment.likes}</Text>
        <Text style={[styles.postAction, { color: pal.textSecondary }]}><Glyph e="💬" /> {moment.comments.length}</Text>
        <Pressable onPress={() => void Share.share({ message: moment.text || 'Mira mi momento en Latino Chat Room' })} hitSlop={6}>
          <Text style={[styles.postAction, { color: pal.textSecondary }]}>↗ Compartir</Text>
        </Pressable>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  cover: { height: 210, marginHorizontal: -spacing.lg, marginTop: -spacing.lg, overflow: 'hidden' },
  coverButtons: { position: 'absolute', top: 44, right: 14, flexDirection: 'row', gap: 10 },
  roundGlass: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.38)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },

  headRow: { flexDirection: 'row', gap: 12, marginTop: -78, alignItems: 'flex-end' },
  avatarWrap: { alignItems: 'center' },
  avatarRing: { padding: 4, borderRadius: 70, shadowColor: '#F59E0B', shadowOpacity: 0.8, shadowRadius: 14, elevation: 10 },
  vipTag: { position: 'absolute', bottom: -6, right: -2 },
  headInfo: { flex: 1, gap: 5, paddingBottom: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 22, fontWeight: '900', flexShrink: 1, textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 6 },
  crown: { fontSize: 18 },
  idRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  idPress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  idText: { fontSize: 14, fontWeight: '700' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1.2, backgroundColor: 'rgba(255,255,255,0.06)' },
  editText: { fontWeight: '800', fontSize: 13 },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  onlineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#34D399' },
  onlineText: { color: '#34D399', fontWeight: '800', fontSize: 13 },
  bio: { fontSize: 14, lineHeight: 20 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  pillBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(56,189,248,0.18)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.5)' },
  pillText: { color: '#7DD3FC', fontSize: 11, fontWeight: '800' },

  stats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 20, fontWeight: '900' },
  statLabel: { fontSize: 12, fontWeight: '600' },
  sep: { width: 1, height: 32 },

  levelCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, borderWidth: 1.2, borderColor: 'rgba(240,171,252,0.45)' },
  levelCrown: { fontSize: 30 },
  levelTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  levelTitle: { fontSize: 18, fontWeight: '900' },
  levelXp: { fontSize: 12, fontWeight: '700' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(148,163,184,0.25)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },

  walletCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, borderWidth: 1.2, paddingVertical: 12, paddingHorizontal: 10, backgroundColor: 'rgba(30,27,75,0.25)' },
  walletHalf: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletIcon: { fontSize: 28 },
  walletValue: { fontSize: 17, fontWeight: '900' },
  walletLabel: { fontSize: 12, fontWeight: '600' },
  walletSep: { width: 1, height: 36, marginHorizontal: 8 },
  plus: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(139,92,246,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },

  tiles: { flexDirection: 'row', gap: 6 },
  tilePress: { flex: 1 },
  tile: { alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10, borderRadius: 16, borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.04)' },
  tileActive: { borderWidth: 1.5, borderColor: '#E879F9' },
  tileLabel: { fontSize: 10.5, fontWeight: '700' },
  tileLabelActive: { fontSize: 10.5, fontWeight: '800', color: '#fff' },

  tabs: { flexDirection: 'row', padding: 4, borderRadius: 999, borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.04)' },
  tabPress: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36 },
  tabOn: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingVertical: 8 },
  tabOnText: { color: '#fff', fontWeight: '900', fontSize: 14 },
  tabText: { fontWeight: '700', fontSize: 14 },

  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 20, borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.04)' },
  composerText: { fontSize: 14 },
  publish: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
  publishText: { color: '#fff', fontWeight: '900', fontSize: 13 },
  empty: { textAlign: 'center', fontSize: 13, paddingVertical: 14 },

  post: { padding: 12, gap: 10, borderRadius: 20, borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.04)' },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  postName: { fontWeight: '800', fontSize: 15 },
  postTime: { fontSize: 12 },
  postText: { fontSize: 14, lineHeight: 20 },
  postImage: { width: '100%', height: 180, borderRadius: 14 },
  postActions: { flexDirection: 'row', gap: 22 },
  postAction: { fontSize: 13, fontWeight: '700' },

  sectionTitle: { fontWeight: '900', fontSize: 15, marginBottom: 8 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 8 },
  badgeCell: { width: 64, alignItems: 'center', gap: 4 },
  badgeName: { fontSize: 10 },

  vip: { padding: 14, borderRadius: 18 },
  vipText: { color: '#fff', fontWeight: '900', fontSize: 16 },
  vipSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
});
