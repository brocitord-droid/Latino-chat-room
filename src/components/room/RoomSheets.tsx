import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { RankingAvatar } from '@/components/RankingAvatar';
import { Avatar, Button, Chip, CoinAmount, EmptyState, GlassIcon, LevelBadge, ListRow, PressableScale, RoleBadge, Sheet, TextField, VipBadge, type GlassTone, type IconName } from '@/components/ui';
import { REACTIONS, SEAT_STICKERS, meetsVip } from '@/constants/catalog';
import { StickerThumb } from './AnimatedSticker';
import { useApp } from '@/store/appStore';
import { colors, radius } from '@/theme/dark';
import { CAMERA_COUNTS, seatCountLabel } from '@/constants/cameraLayouts';
import type { AudioSeatCount, PresenceMember, PublicUser, Room, RoomMode, RoomRole, Seat, TopDonor } from '@/types';
import { formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

// ======================== Asiento vacío ========================

interface EmptySeatSheetProps {
  visible: boolean;
  onClose: () => void;
  seat: Seat | null;
  canModerate: boolean;
  iAmSeated: boolean;
  onTake: (index: number) => void;
  onLock: (index: number, locked: boolean) => void;
  onInvite: (seatIndex: number) => void;
}

export const EmptySeatSheet = ({ visible, onClose, seat, canModerate, iAmSeated, onTake, onLock, onInvite }: EmptySeatSheetProps) => {
  if (!seat) return null;
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={`Asiento ${seat.index + 1}`}>
      {!seat.isLocked || canModerate ? (
        <ListRow icon="mic" title={iAmSeated ? 'Cambiarme a este asiento' : 'Subir a este asiento'} onPress={run(() => onTake(seat.index))} />
      ) : (
        <Text style={styles.info}>Este asiento está bloqueado por el anfitrión.</Text>
      )}
      {canModerate ? (
        <>
          <ListRow icon="person-add" title="Invitar a alguien" onPress={run(() => onInvite(seat.index))} />
          <ListRow icon={seat.isLocked ? 'lock-open' : 'lock-closed'} title={seat.isLocked ? 'Desbloquear asiento' : 'Bloquear asiento'} onPress={run(() => onLock(seat.index, !seat.isLocked))} />
        </>
      ) : null}
    </Sheet>
  );
};

// ======================== Lista de usuarios ========================

interface MembersSheetProps {
  visible: boolean;
  onClose: () => void;
  members: PresenceMember[];
  roleOf: (userId: string) => RoomRole;
  seatedIds: string[];
  pickMode?: boolean;
  title?: string;
  onSelect: (user: PublicUser) => void;
}

export const MembersSheet = ({ visible, onClose, members, roleOf, seatedIds, pickMode, title, onSelect }: MembersSheetProps) => {
  const hiddenIds = useApp((s) => s.hiddenIds);
  const blockedIds = useApp((s) => s.blockedIds);
  const list = members.filter((m) => !hiddenIds.includes(m.user.id) && !blockedIds.includes(m.user.id) && (!pickMode || !seatedIds.includes(m.user.id)));
  const order: Record<RoomRole, number> = { host: 0, moderator: 1, member: 2 };
  const sorted = [...list].sort((a, b) => order[roleOf(a.user.id)] - order[roleOf(b.user.id)] || b.user.level - a.user.level);

  return (
    <Sheet visible={visible} onClose={onClose} title={title ?? `En la sala (${list.length})`} maxHeight="80%">
      <FlatList
        data={sorted}
        keyExtractor={(m) => m.user.id}
        ListEmptyComponent={<EmptyState icon="people" title="No hay usuarios disponibles" />}
        renderItem={({ item }) => (
          <Pressable
            style={styles.member}
            onPress={() => {
              onSelect(item.user);
              onClose();
            }}
          >
            <Avatar uri={item.user.avatarUrl} size={40} frameId={item.user.frameId} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.memberName}>{item.user.displayName}</Text>
              <View style={styles.row}>
                <LevelBadge level={item.user.level} />
                <VipBadge tier={item.user.vipTier} />
                <RoleBadge role={roleOf(item.user.id)} />
                {seatedIds.includes(item.user.id) ? <Text style={styles.seated}><Glyph e="🎤" /> En asiento</Text> : null}
              </View>
            </View>
            {pickMode ? <Text style={styles.invite}>Invitar</Text> : null}
          </Pressable>
        )}
      />
    </Sheet>
  );
};

// ======================== Top donantes ========================

export const TopDonorsSheet = ({ visible, onClose, donors, onSelect }: { visible: boolean; onClose: () => void; donors: TopDonor[]; onSelect: (u: PublicUser) => void }) => (
  <Sheet visible={visible} onClose={onClose} title="Top donantes" maxHeight="75%">
    <FlatList
      data={donors}
      keyExtractor={(d) => d.user.id}
      ListEmptyComponent={<EmptyState icon="gift" title="Aún no hay regalos" subtitle="¡Sé el primero en apoyar esta sala!" />}
      renderItem={({ item, index }) => (
        <Pressable style={styles.member} onPress={() => { onSelect(item.user); onClose(); }}>
          <Text style={[styles.rank, index < 3 && { color: [colors.gold, '#C0C0C0', '#CD7F32'][index] }]}>{index + 1}</Text>
          {index < 3 ? (
            <RankingAvatar uri={item.user.avatarUrl} rank={index + 1} size={72} style={{ margin: -12 }} />
          ) : (
            <Avatar uri={item.user.avatarUrl} size={38} frameId={item.user.frameId} />
          )}
          <Text style={[styles.memberName, { flex: 1 }]}>{item.user.displayName}</Text>
          <CoinAmount amount={formatNumber(item.totalCoins)} size={13} />
        </Pressable>
      )}
    />
  </Sheet>
);

// ======================== Expresiones (pegatinas + reacciones) ========================

export const ExpressionSheet = ({
  visible,
  onClose,
  seated,
  onSticker,
  onReaction,
}: {
  visible: boolean;
  onClose: () => void;
  seated: boolean;
  onSticker: (id: string) => void;
  onReaction: (emoji: string) => void;
}) => {
  const vipTier = useApp((s) => s.user?.vipTier ?? 'none');
  return (
    <Sheet visible={visible} onClose={onClose} title="Expresiones" scroll maxHeight="58%" gray>
      {!seated ? <Text style={styles.info}>Las pegatinas y reacciones son exclusivas para usuarios sentados. ¡Súbete a un asiento!</Text> : null}
      <Text style={styles.label}>Pegatinas animadas con sonido <Glyph e="🔊" /></Text>
      <View style={styles.grid}>
        {SEAT_STICKERS.map((s) => {
          const locked = !meetsVip(vipTier, s.vipOnly);
          return (
            <Pressable
              key={s.id}
              disabled={!seated || locked}
              onPress={() => {
                onSticker(s.id);
                onClose();
              }}
              style={[styles.sticker, (!seated || locked) && { opacity: 0.4 }]}
            >
              <StickerThumb sticker={s} size={54} />
              <Text style={styles.stickerLabel}>{locked ? 'VIP' : s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.label}>Reacciones rápidas</Text>
      <View style={styles.reactions}>
        {REACTIONS.map((r) => (
          <Pressable key={r} disabled={!seated} onPress={() => { onReaction(r); onClose(); }} style={[styles.reaction, !seated && { opacity: 0.4 }]}>
            <Glyph e={r} size={28} />
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
};

// ======================== Ajustes de sala (anfitrión) ========================

const AUDIO_COUNTS: AudioSeatCount[] = [5, 10, 15, 20];

export const RoomSettingsSheet = ({
  visible,
  onClose,
  room,
  isHost,
  canClose = true,
  canAnnounce = true,
  onApply,
  onAnnouncement,
  onCloseRoom,
}: {
  visible: boolean;
  onClose: () => void;
  room: Room;
  /** Puede cambiar forma y asientos. */
  isHost: boolean;
  /** false en salas de la casa: no se pueden cerrar desde la app. */
  canClose?: boolean;
  canAnnounce?: boolean;
  onApply: (seatCount: number, mode: RoomMode) => void;
  onAnnouncement: (text: string) => void;
  onCloseRoom: () => void;
}) => {
  const [mode, setMode] = useState<RoomMode>(room.mode);
  const [count, setCount] = useState<number>(room.seatCount);
  const [announcement, setAnnouncement] = useState(room.announcement);
  const counts: number[] = mode === 'multi_audio' ? AUDIO_COUNTS : mode === 'multi_camera' ? CAMERA_COUNTS : [1];
  const validCount = counts.includes(count) ? count : counts[0];

  return (
    <Sheet visible={visible} onClose={onClose} title="Ajustes de la sala" maxHeight="85%" scroll>
      <View style={{ gap: 12 }}>
        {isHost ? (
          <>
            <Text style={styles.label}>Modo de transmisión</Text>
            <View style={styles.row}>
              <Chip label="Multi-audio" active={mode === 'multi_audio'} onPress={() => setMode('multi_audio')} />
              <Chip label="Multi-cámara" active={mode === 'multi_camera'} onPress={() => setMode('multi_camera')} />
              <Chip label="Live vertical" active={mode === 'vertical_live'} onPress={() => setMode('vertical_live')} />
            </View>
            {mode !== 'vertical_live' ? (
              <>
                <Text style={styles.label}>{mode === 'multi_audio' ? 'Asientos' : 'Espacios de cámara'}</Text>
                <View style={styles.row}>
                  {counts.map((c) => (
                    <Chip key={c} label={seatCountLabel(mode, c)} active={validCount === c} onPress={() => setCount(c)} />
                  ))}
                </View>
              </>
            ) : null}
            <Button title="Aplicar cambios" onPress={() => { onApply(mode === 'vertical_live' ? 1 : validCount, mode); onClose(); }} />
          </>
        ) : null}
        {canAnnounce ? (
          <>
            <TextField label="Anuncio de la sala" value={announcement} onChangeText={setAnnouncement} multiline maxLength={200} />
            <Button title="Publicar anuncio" variant="purple" onPress={() => { onAnnouncement(announcement); onClose(); }} />
          </>
        ) : (
          <Text style={styles.label}>Sala de la casa: solo el dueño y la administración oficial cambian asientos, forma, fondo y anuncio. Tú puedes moderar el chat y los asientos.</Text>
        )}
        {!canClose ? <Text style={styles.label}><Glyph e="🏠" /> Esta sala es fija de la casa: siempre está abierta.</Text> : null}
        {isHost && canClose ? <Button title="Cerrar sala para todos" variant="danger" icon="power" onPress={onCloseRoom} /> : null}
      </View>
    </Sheet>
  );
};

// ======================== Más opciones ========================

export type MoreItem = {
  icon: IconName;
  /** Nombre corto que se ve debajo del icono (Juego, Foto, PK, Fondo…). */
  title: string;
  tone?: GlassTone;
  section?: 'fun' | 'room' | 'help';
  /** Etiqueta pequeña (ON/OFF, "Abierta"…). */
  badge?: string;
  badgeOn?: boolean;
  subtitle?: string;
  onPress: () => void;
  hidden?: boolean;
};

const MORE_SECTIONS: { id: NonNullable<MoreItem['section']>; title: string }[] = [
  { id: 'fun', title: 'Diversión' },
  { id: 'room', title: 'Sala' },
  { id: 'help', title: 'Ayuda' },
];

export const MoreSheet = ({ visible, onClose, items }: { visible: boolean; onClose: () => void; items: MoreItem[] }) => {
  const shown = items.filter((i) => !i.hidden);
  return (
    <Sheet visible={visible} onClose={onClose} title="Más" scroll>
      {MORE_SECTIONS.map((sec) => {
        const list = shown.filter((i) => (i.section ?? 'room') === sec.id);
        if (!list.length) return null;
        return (
          <View key={sec.id} style={styles.moreSec}>
            <Text style={styles.moreSecTitle}>{sec.title}</Text>
            <View style={styles.moreGrid}>
              {list.map((i) => (
                <View key={i.title} style={styles.moreCell}>
                  <PressableScale
                    onPress={() => {
                      onClose();
                      i.onPress();
                    }}
                    style={styles.moreBtn}
                    accessibilityRole="button"
                    accessibilityLabel={i.subtitle ? `${i.title}. ${i.subtitle}` : i.title}
                  >
                    <View>
                      <GlassIcon icon={i.icon} tone={i.tone} size={54} />
                      {i.badge ? (
                        <View style={[styles.moreBadge, i.badgeOn ? styles.moreBadgeOn : styles.moreBadgeOff]}>
                          <Text style={styles.moreBadgeText}>{i.badge}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.moreLabel} numberOfLines={1}>
                      {i.title}
                    </Text>
                  </PressableScale>
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  moreSec: { marginBottom: 14 },
  moreSecTitle: { color: colors.textMuted, fontWeight: '800', fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8, marginLeft: 4 },
  moreGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, padding: 10, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: colors.glassBorder },
  moreCell: { width: '25%', alignItems: 'center' },
  moreBtn: { alignItems: 'center', gap: 6, paddingVertical: 4 },
  moreLabel: { color: colors.text, fontWeight: '700', fontSize: 12.5, textAlign: 'center' },
  moreBadge: { position: 'absolute', top: -6, right: -10, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' },
  moreBadgeOn: { backgroundColor: '#22C55E' },
  moreBadgeOff: { backgroundColor: '#6B7280' },
  moreBadgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  info: { color: colors.textSecondary, textAlign: 'center', marginBottom: 10 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  memberName: { color: colors.text, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' },
  seated: { color: colors.goldLight, fontSize: 11 },
  invite: { color: colors.gold, fontWeight: '800' },
  rank: { width: 22, textAlign: 'center', color: colors.textMuted, fontWeight: '900', fontSize: 16 },
  label: { color: colors.gold, fontWeight: '800', marginVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  sticker: { width: '23%', alignItems: 'center', gap: 2, paddingVertical: 6, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  stickerEmoji: { fontSize: 30 },
  stickerLabel: { color: colors.textSecondary, fontSize: 10 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  reaction: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
});
