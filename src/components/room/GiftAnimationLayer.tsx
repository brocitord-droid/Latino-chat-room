import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useApp } from '@/store/appStore';
import { colors } from '@/theme/dark';
import type { GiftAnimation, GiftEvent } from '@/types';

import { GiftIcon } from './GiftIcon';
import { Glyph } from '@/components/ui/Glyph';

interface GiftAnimationLayerProps {
  queue: GiftEvent[];
  onDone: (id: string) => void;
}

/** Duración total de cada tipo de animación (ms). */
const DURATION: Record<GiftAnimation, number> = {
  float: 2200,
  burst: 2400,
  fullscreen: 3200,
  sleigh: 4200,
  rain: 3400,
  spin: 3000,
  bounce: 2800,
  heartbeat: 3400,
};

/**
 * Reproduce los regalos en cola, uno detrás de otro:
 * - Banner lateral con remitente, destinatario y combo ×N (todos los regalos).
 * - Efecto principal según `gift.animation`:
 *   sleigh (trineo cruzando la pantalla), rain (lluvia), spin (giro con destellos),
 *   bounce (cae y rebota), heartbeat (latido con corazones), fullscreen (zoom central).
 * El ajuste "Efectos de regalos" desactiva los efectos grandes y deja solo el banner.
 */
export const GiftAnimationLayer = ({ queue, onDone }: GiftAnimationLayerProps) => {
  const showEffects = useApp((s) => s.settings.showGiftEffects);
  const current = queue[0];
  if (!current) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <GiftShow key={current.id} event={current} effects={showEffects} onDone={() => onDone(current.id)} />
    </View>
  );
};

const GiftShow = ({ event, effects, onDone }: { event: GiftEvent; effects: boolean; onDone: () => void }) => {
  const animation = effects ? event.gift.animation : 'float';
  const duration = DURATION[animation];

  useEffect(() => {
    const timer = setTimeout(onDone, duration);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {animation === 'sleigh' ? <SleighEffect event={event} duration={duration} /> : null}
      {animation === 'rain' ? <RainEffect event={event} duration={duration} /> : null}
      {animation === 'spin' ? <SpinEffect event={event} duration={duration} /> : null}
      {animation === 'bounce' ? <BounceEffect event={event} duration={duration} /> : null}
      {animation === 'heartbeat' ? <HeartbeatEffect event={event} duration={duration} /> : null}
      {animation === 'fullscreen' ? <ZoomEffect event={event} duration={duration} /> : null}
      <Banner event={event} duration={duration} />
    </>
  );
};

// ======================== Banner (todos los regalos) ========================

const Banner = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const slide = useRef(new Animated.Value(0)).current;
  const combo = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.sequence([
        Animated.spring(slide, { toValue: 1, useNativeDriver: true, friction: 7 }),
        Animated.delay(Math.max(600, duration - 900)),
        Animated.timing(slide, { toValue: 2, duration: 300, useNativeDriver: true }),
      ]),
      Animated.sequence([Animated.delay(250), Animated.spring(combo, { toValue: 1, useNativeDriver: true, friction: 3 })]),
    ]).start();
  }, [slide, combo, duration]);

  return (
    <Animated.View
      style={[
        styles.banner,
        {
          top: height * 0.42,
          opacity: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [{ translateX: slide.interpolate({ inputRange: [0, 1, 2], outputRange: [-width, 0, -40] }) }],
        },
      ]}
    >
      <LinearGradient colors={['rgba(139,92,246,0.95)', 'rgba(245,197,66,0.55)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.bannerInner}>
        <Image source={{ uri: event.sender.avatarUrl }} style={styles.avatar} />
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.sender} numberOfLines={1}>
            {event.sender.displayName}
          </Text>
          <Text style={styles.to} numberOfLines={1}>
            envió {event.gift.name} a {event.receiverName}
          </Text>
        </View>
        <GiftIcon gift={event.gift} size={40} />
      </LinearGradient>
      <Animated.Text style={[styles.combo, { transform: [{ scale: combo.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) }] }]}>
        x{event.count}
      </Animated.Text>
    </Animated.View>
  );
};

// ======================== Trineo cruzando la pantalla ========================

const SleighEffect = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.78, 340);
  const t = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 380, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 380, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, bob, duration]);

  // El reno mira a la izquierda: vuela de derecha a izquierda, subiendo en arco.
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [width, -size] });
  const translateY = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [height * 0.34, height * 0.2, height * 0.08] });

  return (
    <>
      <Sparkles count={18} duration={duration} area={{ top: height * 0.1, height: height * 0.4 }} />
      <Animated.View style={[styles.abs, { width: size, height: size, transform: [{ translateX }, { translateY }] }]}>
        <Animated.View style={{ transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }, { rotate: '-6deg' }] }}>
          <GiftIcon gift={event.gift} size={size} />
        </Animated.View>
      </Animated.View>
      <Title event={event} top={height * 0.58} duration={duration} />
    </>
  );
};

// ======================== Lluvia ========================

const RainEffect = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const drops = useMemo(() => {
    const n = Math.min(26, 8 + Math.floor(Math.log2(event.count + 1) * 4));
    return Array.from({ length: n }, (_, i) => ({
      key: i,
      x: Math.random() * (width - 60),
      size: 38 + Math.random() * 34,
      delay: Math.random() * (duration * 0.45),
      fall: duration * (0.45 + Math.random() * 0.25),
      spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
    }));
  }, [event.count, width, duration]);

  return (
    <>
      {drops.map((d) => (
        <Drop key={d.key} drop={d} event={event} height={height} />
      ))}
    </>
  );
};

const Drop = ({
  drop,
  event,
  height,
}: {
  drop: { x: number; size: number; delay: number; fall: number; spin: number };
  event: GiftEvent;
  height: number;
}) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(drop.delay),
      Animated.timing(t, { toValue: 1, duration: drop.fall, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [t, drop]);
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: drop.x,
          opacity: t.interpolate({ inputRange: [0, 0.05, 0.85, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-drop.size, height * 0.9] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${drop.spin}deg`] }) },
          ],
        },
      ]}
    >
      <GiftIcon gift={event.gift} size={drop.size} />
    </Animated.View>
  );
};

// ======================== Giro con destellos ========================

const SpinEffect = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.55, 240);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }).start();
  }, [t, duration]);
  return (
    <>
      <Glow size={size * 1.5} top={height * 0.22 - size * 0.25} t={t} />
      <Sparkles count={14} duration={duration} area={{ top: height * 0.16, height: size * 1.4 }} />
      <Animated.View
        style={[
          styles.abs,
          {
            left: (width - size) / 2,
            top: height * 0.22,
            opacity: t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { scale: t.interpolate({ inputRange: [0, 0.15, 0.25, 0.85, 1], outputRange: [0.2, 1.15, 1, 1, 1.4] }) },
              { rotateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '720deg', '1080deg'] }) },
            ],
          },
        ]}
      >
        <GiftIcon gift={event.gift} size={size} />
      </Animated.View>
      <Title event={event} top={height * 0.22 + size + 8} duration={duration} />
    </>
  );
};

// ======================== Cae y rebota ========================

const BounceEffect = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.45, 190);
  const y = useRef(new Animated.Value(0)).current;
  const squash = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const floor = height * 0.3;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(y, { toValue: 1, duration: 1100, easing: Easing.bounce, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(420),
        Animated.timing(squash, { toValue: 0.82, duration: 90, useNativeDriver: true }),
        Animated.spring(squash, { toValue: 1, friction: 3, useNativeDriver: true }),
      ]),
      Animated.sequence([Animated.delay(duration - 450), Animated.timing(fade, { toValue: 0, duration: 400, useNativeDriver: true })]),
    ]).start();
  }, [y, squash, fade, duration]);

  return (
    <>
      <Animated.View
        style={[
          styles.abs,
          {
            left: (width - size) / 2,
            top: 0,
            opacity: fade,
            transform: [
              { translateY: y.interpolate({ inputRange: [0, 1], outputRange: [-size, floor] }) },
              { scaleY: squash },
              { scaleX: squash.interpolate({ inputRange: [0.82, 1], outputRange: [1.14, 1] }) },
            ],
          },
        ]}
      >
        <GiftIcon gift={event.gift} size={size} />
      </Animated.View>
      <Title event={event} top={floor + size + 8} duration={duration} />
    </>
  );
};

// ======================== Latido con corazones ========================

const HeartbeatEffect = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.62, 270);
  const beat = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.delay(duration - 700),
      Animated.timing(fade, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, { toValue: 1, duration: 140, useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0.7, duration: 120, useNativeDriver: true }),
        Animated.timing(beat, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [beat, fade, duration]);

  return (
    <>
      <FloatingHearts duration={duration} />
      <Animated.View
        style={[
          styles.abs,
          {
            left: (width - size) / 2,
            top: height * 0.2,
            opacity: fade,
            transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) }],
          },
        ]}
      >
        <GiftIcon gift={event.gift} size={size} />
      </Animated.View>
      <Title event={event} top={height * 0.2 + size + 8} duration={duration} />
    </>
  );
};

const FloatingHearts = ({ duration }: { duration: number }) => {
  const { width, height } = useWindowDimensions();
  const hearts = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        key: i,
        x: Math.random() * (width - 40),
        size: 18 + Math.random() * 22,
        delay: Math.random() * duration * 0.5,
        rise: 1600 + Math.random() * 1200,
        emoji: ['💖', '💗', '💕', '💘'][i % 4],
      })),
    [width, duration],
  );
  return (
    <>
      {hearts.map(({ key, ...h }) => (
        <RisingEmoji key={key} {...h} from={height * 0.85} to={height * 0.15} />
      ))}
    </>
  );
};

const RisingEmoji = ({ x, size, delay, rise, emoji, from, to }: { x: number; size: number; delay: number; rise: number; emoji: string; from: number; to: number }) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([Animated.delay(delay), Animated.timing(t, { toValue: 1, duration: rise, easing: Easing.out(Easing.quad), useNativeDriver: true })]).start();
  }, [t, delay, rise]);
  return (
    <Animated.Text
      style={[
        styles.abs,
        {
          left: x,
          fontSize: size,
          opacity: t.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) },
            { translateX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 14, -8] }) },
          ],
        },
      ]}
    >
      <Glyph e={emoji} size={size} />
    </Animated.Text>
  );
};

// ======================== Zoom central (regalos de lujo con emoji) ========================

const ZoomEffect = ({ event, duration }: { event: GiftEvent; duration: number }) => {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.6, 260);
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration, useNativeDriver: true }).start();
  }, [t, duration]);
  return (
    <>
      <Sparkles count={14} duration={duration} area={{ top: height * 0.16, height: size * 1.3 }} />
      <Animated.View
        style={[
          styles.abs,
          {
            left: (width - size) / 2,
            top: height * 0.22,
            opacity: t.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { scale: t.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.2, 1, 1.35] }) },
              { rotate: t.interpolate({ inputRange: [0, 0.25, 1], outputRange: ['-20deg', '0deg', '8deg'] }) },
            ],
          },
        ]}
      >
        <GiftIcon gift={event.gift} size={size} />
      </Animated.View>
      <Title event={event} top={height * 0.22 + size + 8} duration={duration} />
    </>
  );
};

// ======================== Piezas comunes ========================

const Title = ({ event, top, duration }: { event: GiftEvent; top: number; duration: number }) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(t, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.delay(Math.max(400, duration - 1300)),
      Animated.timing(t, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [t, duration]);
  return (
    <Animated.View style={[styles.titleWrap, { top, opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
      <Text style={styles.title}>{event.gift.name}</Text>
      <Text style={styles.subtitle}>
        {event.sender.displayName} → {event.receiverName} · x{event.count}
      </Text>
    </Animated.View>
  );
};

const Glow = ({ size, top, t }: { size: number; top: number; t: Animated.Value }) => {
  const { width } = useWindowDimensions();
  return (
    <Animated.View
      style={[
        styles.abs,
        styles.glow,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          left: (width - size) / 2,
          top,
          opacity: t.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 0.55, 0.55, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1.05, 0.9] }) }],
        },
      ]}
    />
  );
};

const Sparkles = ({ count, duration, area }: { count: number; duration: number; area: { top: number; height: number } }) => {
  const { width } = useWindowDimensions();
  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        key: i,
        x: Math.random() * (width - 24),
        y: area.top + Math.random() * area.height,
        delay: Math.random() * duration * 0.7,
        size: 12 + Math.random() * 14,
        char: i % 3 === 0 ? '✨' : i % 3 === 1 ? '⭐' : '✦',
      })),
    [count, width, area.top, area.height, duration],
  );
  return (
    <>
      {items.map(({ key, ...s }) => (
        <Twinkle key={key} {...s} />
      ))}
    </>
  );
};

const Twinkle = ({ x, y, delay, size, char }: { x: number; y: number; delay: number; size: number; char: string }) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(t, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(t, { toValue: 0, duration: 520, useNativeDriver: true }),
    ]).start();
  }, [t, delay]);
  return (
    <Animated.Text
      style={[
        styles.abs,
        { left: x, top: y, fontSize: size, color: colors.goldLight, opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.2] }) }] },
      ]}
    >
      <Glyph e={char} size={size} />
    </Animated.Text>
  );
};

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  glow: { backgroundColor: 'rgba(245,197,66,0.45)', shadowColor: colors.gold, shadowOpacity: 1, shadowRadius: 40 },
  banner: { position: 'absolute', left: 8, flexDirection: 'row', alignItems: 'center' },
  bannerInner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingLeft: 4, paddingRight: 10, borderRadius: 999, maxWidth: 270 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.gold },
  sender: { color: '#fff', fontWeight: '800', fontSize: 13 },
  to: { color: 'rgba(255,255,255,0.85)', fontSize: 11 },
  combo: { color: colors.gold, fontSize: 30, fontWeight: '900', fontStyle: 'italic', marginLeft: 8, textShadowColor: '#000', textShadowRadius: 6 },
  titleWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  title: { color: colors.goldLight, fontSize: 24, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 10 },
  subtitle: { color: '#fff', fontSize: 13, fontWeight: '700', textShadowColor: '#000', textShadowRadius: 6 },
});
