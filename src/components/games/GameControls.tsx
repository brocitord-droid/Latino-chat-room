import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Chip, Sheet } from '@/components/ui';
import { ENTRY_OPTIONS, GAMES, GAME_LOGOS, PLAYER_OPTIONS, gameInfo, potPrize } from '@/constants/games';
import { colors, radius, typography } from '@/theme/dark';
import type { GameId, PublicUser, RoomGameState } from '@/types';
import { Glyph } from '@/components/ui/Glyph';

// ======================== Mesa del juego (debajo de los asientos) ========================

interface GameLobbyProps {
  game: RoomGameState;
  meId: string;
  seated: boolean;
  canManage: boolean;
  /** La partida está abierta en pantalla. */
  viewing: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onStart: () => void;
  onClose: () => void;
  onWatch: () => void;
  onNewTable: () => void;
}

export const GameLobby = ({ game, meId, seated, canManage, viewing, onJoin, onLeave, onStart, onClose, onWatch, onNewTable }: GameLobbyProps) => {
  const t = game.table;
  if (!game.gameId || !t || t.status === 'cancelled') return null;
  if (t.status === 'playing' && viewing) return null;
  const info = gameInfo(game.gameId);
  const joined = t.players.some((p) => p.id === meId);
  const full = t.players.length >= t.maxPlayers;
  const slots: (PublicUser | null)[] = Array.from({ length: t.maxPlayers }, (_, i) => t.players[i] ?? null);
  const winner = t.status === 'finished' ? t.players.find((p) => p.id === t.winnerId) : null;

  const subtitle =
    t.status === 'lobby'
      ? `${t.players.length}/${t.maxPlayers} jugadores · ${t.entry ? `entrada ${t.entry.toLocaleString()} monedas · premio ${potPrize(t.entry, t.maxPlayers).toLocaleString()} monedas` : 'gratis'}`
      : t.status === 'playing'
        ? `Partida en curso · ${t.players.map((p) => p.displayName).join(', ')}`
        : winner
          ? `Ganó ${winner.displayName}`
          : 'Terminó en empate';

  return (
    <View style={styles.lobbyWrap}>
      <LinearGradient colors={['rgba(139,92,246,0.92)', 'rgba(217,70,239,0.82)', 'rgba(245,197,66,0.85)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.lobby}>
        <View style={styles.lobbyTop}>
          <Glyph e={info.emoji} style={styles.bannerEmoji} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle} numberOfLines={1}>
              Mesa de {info.name}
            </Text>
            <Text style={styles.bannerSub} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>
        {t.status === 'lobby' ? (
          <View style={styles.slots}>
            {slots.map((p, i) => (
              <View key={i} style={styles.slot} accessibilityLabel={p ? `Jugador ${i + 1}: ${p.displayName}` : `Lugar ${i + 1} libre`}>
                {p ? <Avatar uri={p.avatarUrl} size={30} frameId="none" /> : <View style={styles.emptySlot}><Text style={styles.emptySlotText}>+</Text></View>}
                <Text style={styles.slotName} numberOfLines={1}>
                  {p ? (p.id === meId ? 'Tú' : p.displayName) : 'Libre'}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.lobbyActions}>
          {t.status === 'lobby' ? (
            joined ? (
              <ActionPill label="Salir de la mesa" onPress={onLeave} ghost />
            ) : full ? (
              <Text style={styles.hint}>Mesa llena</Text>
            ) : seated ? (
              <ActionPill label={t.entry ? `Unirse · ${t.entry.toLocaleString()} monedas` : 'Unirse'} onPress={onJoin} />
            ) : (
              <Text style={styles.hint}>Sube a un asiento para unirte</Text>
            )
          ) : t.status === 'playing' ? (
            <ActionPill label={joined ? 'Volver a la partida' : 'Ver partida'} onPress={onWatch} />
          ) : null}
          {canManage && t.status === 'lobby' ? (
            <ActionPill label={`Iniciar (${t.players.length})`} onPress={onStart} disabled={t.players.length < 2} />
          ) : null}
          {canManage && t.status === 'finished' ? <ActionPill label="Nueva mesa" onPress={onNewTable} /> : null}
          {canManage ? <ActionPill label="Cerrar" onPress={onClose} ghost /> : null}
        </View>
      </LinearGradient>
    </View>
  );
};

const ActionPill = ({ label, onPress, ghost, disabled }: { label: string; onPress: () => void; ghost?: boolean; disabled?: boolean }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    style={[styles.pill, ghost && styles.pillGhost, disabled && { opacity: 0.45 }]}
    accessibilityRole="button"
    accessibilityState={{ disabled }}
  >
    <Text style={[styles.pillText, ghost && styles.pillGhostText]}>{label}</Text>
  </Pressable>
);

// ======================== Abrir mesa (anfitrión / administradores) ========================

interface GamePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  game: RoomGameState;
  canManage: boolean;
  onOpenTable: (gameId: GameId, maxPlayers: number, entry: number, showHands: boolean) => void;
  onCloseTable: () => void;
}

export const GamePickerSheet = ({ visible, onClose, game, canManage, onOpenTable, onCloseTable }: GamePickerSheetProps) => {
  const [selected, setSelected] = useState<GameId>(game.gameId ?? 'parchis');
  const [players, setPlayers] = useState<number>(game.table?.maxPlayers ?? 4);
  const [entry, setEntry] = useState<number>(game.table?.entry ?? 0);
  const [showHands, setShowHands] = useState<boolean>(game.table?.showHands ?? false);
  const hasHands = selected === 'uno' || selected === 'domino';
  const options = PLAYER_OPTIONS[selected];
  const count = options.includes(players) ? players : options[options.length - 1];

  if (!canManage) {
    return (
      <Sheet visible={visible} onClose={onClose} title="Juegos de la sala">
        <Text style={typography.body}>
          {game.gameId
            ? `Hay una mesa de ${gameInfo(game.gameId).name}. Sube a un asiento y toca "Unirse" debajo de los asientos.`
            : 'Solo el anfitrión o un administrador puede abrir una mesa de juego.'}
        </Text>
        <Button title="Entendido" variant="ghost" onPress={onClose} />
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Abrir mesa de juego" scroll maxHeight="48%">
      <View style={{ gap: 8 }}>
        <View style={styles.games}>
          {GAMES.map((g) => (
            <Pressable
              key={g.id}
              onPress={() => setSelected(g.id)}
              style={[styles.gameCard, selected === g.id && styles.gameCardOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: selected === g.id }}
            >
              <Image source={GAME_LOGOS[g.id]} style={styles.gameLogo} contentFit="contain" accessibilityIgnoresInvertColors />
              <Text style={styles.gameName} numberOfLines={1}>{g.name}</Text>
            </Pressable>
          ))}
        </View>
        {/* Jugadores y entrada en una sola fila deslizable cada una, para que el panel quede pequeño. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          <Glyph e="👥" style={styles.label} />
          {options.map((n) => (
            <Chip key={n} label={`${n}`} active={count === n} onPress={() => setPlayers(n)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          <Text style={styles.label}>Entrada</Text>
          {ENTRY_OPTIONS.map((v) => (
            <Chip key={v} label={v ? `${v.toLocaleString()} monedas` : 'Gratis'} active={entry === v} onPress={() => setEntry(v)} />
          ))}
        </ScrollView>
        {hasHands ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            <Text style={styles.label}><Glyph e="👀" /> Espectadores ven {selected === 'uno' ? 'las cartas' : 'las fichas'}</Text>
            <Chip label="No" active={!showHands} onPress={() => setShowHands(false)} />
            <Chip label="Sí" active={showHands} onPress={() => setShowHands(true)} />
          </ScrollView>
        ) : null}
        <Text style={styles.note} numberOfLines={2}>
          {entry ? `Premio: ${potPrize(entry, count).toLocaleString()} monedas · ` : ''}Se unen los que están sentados; tú decides cuándo empieza.
        </Text>
        <Button
          title={game.table && game.table.status !== 'cancelled' ? 'Abrir mesa nueva' : 'Abrir mesa'}
          onPress={() => {
            onOpenTable(selected, count, entry, hasHands && showHands);
            onClose();
          }}
        />
        {game.gameId ? <Button title="Cerrar la mesa actual" variant="danger" onPress={() => { onCloseTable(); onClose(); }} /> : null}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  lobbyWrap: { marginHorizontal: 10, marginTop: 6, borderRadius: radius.lg, overflow: 'hidden' },
  lobby: { padding: 10, gap: 8 },
  lobbyTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bannerEmoji: { fontSize: 26 },
  bannerTitle: { color: '#fff', fontWeight: '900', fontSize: 15 },
  bannerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12 },
  slots: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  slot: { alignItems: 'center', width: 62, gap: 2 },
  emptySlot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
  emptySlotText: { color: '#fff', fontWeight: '900' },
  slotName: { color: '#fff', fontSize: 10, fontWeight: '700', maxWidth: 62 },
  lobbyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', alignItems: 'center' },
  pill: { backgroundColor: '#FFE08A', borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  pillGhost: { backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  pillText: { color: '#2A1A00', fontWeight: '900', fontSize: 13 },
  pillGhostText: { color: '#fff' },
  hint: { color: '#fff', fontWeight: '800', fontSize: 12, paddingVertical: 6 },
  label: { color: colors.textSecondary, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  games: { flexDirection: 'row', gap: 6 },
  gameCard: { flex: 1, padding: 4, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: colors.glassBorder, alignItems: 'center', gap: 2 },
  gameCardOn: { borderColor: colors.gold, backgroundColor: 'rgba(245,197,66,0.14)' },
  gameLogo: { width: '100%', aspectRatio: 1 },
  gameName: { color: colors.goldLight, fontWeight: '900', fontSize: 12 },
  gamePlayers: { color: colors.textMuted, fontSize: 11 },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
});
