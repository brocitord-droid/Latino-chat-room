import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, GlassView, Sheet } from '@/components/ui';
import { DEFAULT_ENTRIES, ENTRY_OPTIONS, GAMES, gameInfo } from '@/constants/games';
import { colors, radius, typography } from '@/theme';
import type { GameId, RoomGameState } from '@/types';

// ======================== Banner del juego activo ========================

export const GameBanner = ({ game, onPlay }: { game: RoomGameState; onPlay: () => void }) => {
  if (!game.gameId) return null;
  const info = gameInfo(game.gameId);
  return (
    <Pressable onPress={onPlay} accessibilityRole="button" accessibilityLabel={`Jugar ${info.name}`} style={styles.bannerWrap}>
      <LinearGradient colors={['rgba(139,92,246,0.95)', 'rgba(217,70,239,0.85)', 'rgba(245,197,66,0.9)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.banner}>
        <Text style={styles.bannerEmoji}>{info.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle} numberOfLines={1}>
            {info.name} está activo en la sala
          </Text>
          <Text style={styles.bannerSub} numberOfLines={1}>
            Activado por {game.openedBy?.displayName ?? 'el anfitrión'} · premio ×{info.multiplier}
          </Text>
        </View>
        <View style={styles.play}>
          <Text style={styles.playText}>Jugar</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
};

// ======================== Panel de juegos (anfitrión / moderadores) ========================

interface GamePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  game: RoomGameState;
  canManage: boolean;
  onActivate: (gameId: GameId, entries: number[]) => void;
  onDeactivate: () => void;
  onPlay: () => void;
}

export const GamePickerSheet = ({ visible, onClose, game, canManage, onActivate, onDeactivate, onPlay }: GamePickerSheetProps) => {
  const [selected, setSelected] = useState<GameId>(game.gameId ?? 'parchis');
  const [entries, setEntries] = useState<number[]>(game.gameId ? game.entries : DEFAULT_ENTRIES);

  const toggleEntry = (value: number) =>
    setEntries((prev) => {
      const next = prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value];
      return next.length ? next.sort((a, b) => a - b) : prev;
    });

  if (!canManage) {
    return (
      <Sheet visible={visible} onClose={onClose} title="🎮 Juegos de la sala">
        {game.gameId ? (
          <View style={{ gap: 12 }}>
            <Text style={styles.info}>
              {gameInfo(game.gameId).emoji} {gameInfo(game.gameId).name} está activo.
            </Text>
            <Button title="Jugar ahora" icon="game-controller" onPress={() => { onClose(); onPlay(); }} />
          </View>
        ) : (
          <Text style={styles.info}>Ahora mismo no hay juegos. Solo el anfitrión o un moderador puede activar un juego en esta sala.</Text>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="🎮 Juegos de la sala" maxHeight="88%" scroll>
      <View style={{ gap: 10 }}>
        <Text style={styles.info}>Elige el juego y las entradas. Todos los usuarios de la sala podrán jugar mientras esté activo.</Text>
        <View style={styles.grid}>
          {GAMES.map((g) => (
            <Pressable key={g.id} style={styles.cell} onPress={() => setSelected(g.id)} accessibilityRole="radio" accessibilityState={{ selected: selected === g.id }}>
              <GlassView padded variant={selected === g.id ? 'gold' : 'default'} style={styles.card}>
                <Text style={styles.emoji}>{g.emoji}</Text>
                <Text style={typography.bodyBold}>{g.name}</Text>
                <Text style={typography.tiny}>
                  {g.players} · ×{g.multiplier}
                </Text>
                {game.gameId === g.id ? <Text style={styles.active}>● Activo</Text> : null}
              </GlassView>
            </Pressable>
          ))}
        </View>
        <Text style={styles.desc}>{gameInfo(selected).description}</Text>
        <Text style={styles.label}>Entradas permitidas</Text>
        <View style={styles.row}>
          {ENTRY_OPTIONS.map((v) => (
            <Chip key={v} label={v === 0 ? 'Gratis' : `🪙 ${v}`} active={entries.includes(v)} onPress={() => toggleEntry(v)} />
          ))}
        </View>
        <Button
          title={game.gameId ? `Cambiar a ${gameInfo(selected).name}` : `Activar ${gameInfo(selected).name}`}
          icon="game-controller"
          onPress={() => {
            onActivate(selected, entries);
            onClose();
          }}
        />
        {game.gameId ? (
          <>
            <Button title="Jugar yo también" variant="purple" onPress={() => { onClose(); onPlay(); }} />
            <Button title="Cerrar juego para todos" variant="danger" icon="stop-circle" onPress={() => { onDeactivate(); onClose(); }} />
          </>
        ) : null}
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  bannerWrap: { marginHorizontal: 10, marginTop: 6, borderRadius: radius.pill, overflow: 'hidden' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingLeft: 10, paddingRight: 6 },
  bannerEmoji: { fontSize: 24 },
  bannerTitle: { color: '#fff', fontWeight: '900', fontSize: 13 },
  bannerSub: { color: 'rgba(255,255,255,0.85)', fontSize: 11 },
  play: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  playText: { color: '#2A1A00', fontWeight: '900' },
  info: { color: colors.textSecondary, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%' },
  card: { alignItems: 'center', gap: 2 },
  emoji: { fontSize: 32 },
  active: { color: colors.success, fontWeight: '800', fontSize: 11 },
  desc: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  label: { color: colors.gold, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
