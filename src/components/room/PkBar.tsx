import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Sheet } from '@/components/ui';
import { PK_DURATIONS, PK_PUNISHMENTS } from '@/constants/catalog';
import { useCountdown } from '@/hooks/useCountdown';
import { colors, gradients } from '@/theme/dark';
import type { PkState, PublicUser } from '@/types';
import { formatDuration, formatNumber } from '@/utils';
import { Glyph } from '@/components/ui/Glyph';

interface PkBarProps {
  pk: PkState;
  host: PublicUser;
  /** PK ganados seguidos de cada sala. */
  ourStreak?: number;
  theirStreak?: number;
}

/** Marcador PK con barra proporcional, cuenta regresiva y avatares de ambos anfitriones. */
export const PkBar = ({ pk, host, ourStreak = 0, theirStreak = 0 }: PkBarProps) => {
  const remaining = useCountdown(pk.phase === 'fighting' ? pk.endsAt : null);
  const total = pk.ourScore + pk.theirScore;
  const ratio = total === 0 ? 0.5 : Math.min(0.92, Math.max(0.08, pk.ourScore / total));
  const anim = useRef(new Animated.Value(ratio)).current;

  useEffect(() => {
    Animated.timing(anim, { toValue: ratio, duration: 400, useNativeDriver: false }).start();
  }, [ratio, anim]);

  if (pk.phase === 'idle') return null;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.side2}>
          <Image source={{ uri: host.avatarUrl }} style={styles.avatar} />
          {ourStreak > 0 ? <Text style={styles.streak}><Glyph e="🔥" />{ourStreak}</Text> : null}
        </View>
        <View style={styles.center}>
          <Text style={styles.vs}><Glyph e="⚔" /> PK</Text>
          <Text style={styles.timer}>
            {pk.phase === 'matching' ? 'Buscando rival…' : pk.phase === 'fighting' ? formatDuration(remaining) : pk.phase === 'punishment' ? 'Castigo' : 'Fin'}
          </Text>
        </View>
        <View style={styles.side2}>
          {theirStreak > 0 ? <Text style={styles.streak}><Glyph e="🔥" />{theirStreak}</Text> : null}
          {pk.opponentHost ? <Image source={{ uri: pk.opponentHost.avatarUrl }} style={[styles.avatar, { borderColor: '#F43F5E' }]} /> : <View style={styles.avatar} />}
        </View>
      </View>
      <View style={styles.bar}>
        <Animated.View style={{ width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }}>
          <LinearGradient colors={gradients.pkUs} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.side}>
            <Text style={styles.score}>{formatNumber(pk.ourScore)}</Text>
          </LinearGradient>
        </Animated.View>
        <LinearGradient colors={gradients.pkThem} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, styles.flex, { alignItems: 'flex-end' }]}>
          <Text style={styles.score}>{formatNumber(pk.theirScore)}</Text>
        </LinearGradient>
      </View>
      {pk.phase === 'punishment' || pk.phase === 'ended' ? (
        <Text style={styles.result}>
          {pk.winner === 'us' ? '¡Victoria!' : pk.winner === 'them' ? 'Derrota' : 'Empate'}
          {pk.punishment ? ` · Castigo: ${pk.punishment}` : ''}
        </Text>
      ) : null}
    </View>
  );
};

interface PkControlSheetProps {
  visible: boolean;
  onClose: () => void;
  pk: PkState;
  isHost: boolean;
  onStart: (durationSec: number) => void;
  onSpin: () => Promise<string | null>;
  onEnd: () => void;
  punishments?: string[] | null;
  onCustomize?: () => void;
}

/** Controles del PK para el anfitrión: duración, ruleta de castigo y fin. */
export const PkControlSheet = ({ visible, onClose, pk, isHost, onStart, onSpin, onEnd, punishments, onCustomize }: PkControlSheetProps) => {
  const [duration, setDuration] = useState<number>(PK_DURATIONS[1]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Modo PK">
      {!isHost ? (
        <Text style={styles.info}>Solo el anfitrión puede iniciar o terminar un PK. ¡Apoya a tu sala enviando regalos!</Text>
      ) : pk.phase === 'idle' ? (
        <View style={{ gap: 14 }}>
          <Text style={styles.info}>Enfrenta a otra sala: los regalos recibidos suman puntos. Quien pierda gira la ruleta de castigo.</Text>
          <View style={styles.row}>
            {PK_DURATIONS.map((d) => (
              <Chip key={d} label={`${d / 60} min`} active={duration === d} onPress={() => setDuration(d)} />
            ))}
          </View>
          <Button title="Buscar rival e iniciar" icon="flash" onPress={() => { onStart(duration); onClose(); }} />
          {onCustomize ? <Button title="Personalizar ruleta de castigo" icon="create-outline" variant="ghost" onPress={onCustomize} /> : null}
        </View>
      ) : pk.phase === 'punishment' ? (
        <View style={{ gap: 14, alignItems: 'center' }}>
          <PunishmentWheel result={pk.punishment} onSpin={onSpin} items={punishments && punishments.length >= 2 ? punishments : PK_PUNISHMENTS} />
          {onCustomize ? <Button title="Personalizar ruleta" icon="create-outline" variant="ghost" onPress={onCustomize} /> : null}
          <Button title="Terminar PK" variant="ghost" onPress={() => { onEnd(); onClose(); }} />
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <Text style={styles.info}>PK en curso contra {pk.opponentHost?.displayName ?? 'rival'}.</Text>
          <Button title="Terminar PK ahora" variant="danger" onPress={() => { onEnd(); onClose(); }} />
        </View>
      )}
    </Sheet>
  );
};

/** Icono de cada castigo en la ruleta: el último emoji del texto, o su número. */
const wheelIcon = (p: string, i: number) => {
  const m = p.match(/(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu);
  return m && m.length ? m[m.length - 1] : String(i + 1);
};

/** Ruleta de castigo animada. */
export const PunishmentWheel = ({ result, onSpin, items = PK_PUNISHMENTS }: { result: string | null; onSpin: () => Promise<string | null>; items?: string[] }) => {
  const SEGMENT = 360 / Math.max(items.length, 1);
  const rotation = useRef(new Animated.Value(0)).current;
  const [spinning, setSpinning] = useState(false);

  const spin = async () => {
    setSpinning(true);
    const chosen = await onSpin();
    const index = Math.max(0, items.indexOf(chosen ?? items[0]));
    const target = 360 * 5 + (360 - index * SEGMENT - SEGMENT / 2);
    rotation.setValue(0);
    Animated.timing(rotation, { toValue: target, duration: 3200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => setSpinning(false));
  };

  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <Text style={styles.pointer}>▼</Text>
      <Animated.View
        style={[
          styles.wheel,
          { transform: [{ rotate: rotation.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] }) }] },
        ]}
      >
        {items.map((p, i) => {
          const angle = (i * SEGMENT + SEGMENT / 2) * (Math.PI / 180);
          const r = 78;
          return (
            <Text
              key={`${i}-${p}`}
              style={[
                styles.wheelLabel,
                {
                  left: 110 + r * Math.sin(angle) - 16,
                  top: 110 - r * Math.cos(angle) - 14,
                  transform: [{ rotate: `${i * SEGMENT + SEGMENT / 2}deg` }],
                },
              ]}
            >
              {wheelIcon(p, i)}
            </Text>
          );
        })}
        <View style={styles.wheelHub} />
      </Animated.View>
      <Text style={styles.resultText}>{spinning ? 'Girando…' : result ? `Castigo: ${result}` : 'Gira la ruleta'}</Text>
      <Button title="Girar ruleta" icon="sync" onPress={spin} loading={spinning} />
    </View>
  );
};

const styles = StyleSheet.create({
  side2: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 70 },
  streak: { color: '#FFB020', fontWeight: '900', fontSize: 13 },
  container: { marginHorizontal: 10, marginTop: 6, gap: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avatar: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.purple, backgroundColor: colors.surface },
  center: { alignItems: 'center' },
  vs: { color: colors.gold, fontWeight: '900', fontSize: 13 },
  timer: { color: '#fff', fontWeight: '800', fontSize: 12 },
  bar: { flexDirection: 'row', height: 22, borderRadius: 11, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassGoldBorder },
  side: { height: 22, justifyContent: 'center', paddingHorizontal: 8 },
  flex: { flex: 1 },
  score: { color: '#fff', fontWeight: '900', fontSize: 12 },
  result: { color: colors.goldLight, fontWeight: '800', textAlign: 'center', fontSize: 12 },
  info: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  pointer: { color: colors.gold, fontSize: 22, marginBottom: -14, zIndex: 2 },
  wheel: {
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 4,
    borderColor: colors.gold,
    backgroundColor: colors.purpleDark,
  },
  wheelLabel: { position: 'absolute', fontSize: 22, width: 32, textAlign: 'center' },
  wheelHub: { position: 'absolute', left: 95, top: 95, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.gold },
  resultText: { color: colors.text, fontWeight: '800', fontSize: 15, textAlign: 'center' },
});
