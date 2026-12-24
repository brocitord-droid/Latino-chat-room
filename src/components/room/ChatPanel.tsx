import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { FadeIn, LevelBadge, VipBadge } from '@/components/ui';
import { GIFTS } from '@/constants/catalog';
import { useApp } from '@/store/appStore';
import { colors, radius } from '@/theme/dark';
import type { ChatMessage, PublicUser } from '@/types';

import { GiftIcon } from './GiftIcon';
import { Glyph } from '@/components/ui/Glyph';

interface ChatPanelProps {
  messages: ChatMessage[];
  onUserPress: (user: PublicUser) => void;
  onMessageLongPress: (message: ChatMessage) => void;
  compact?: boolean;
  /** Cristal más ligero (sala Reportes y ayuda). */
  light?: boolean;
  /** Para resaltar las respuestas dirigidas a mí. */
  meId?: string;
}

/** Chat de la sala: texto, avisos de regalos, entradas, PK y moderación; con traducción. */
export const ChatPanel = ({ messages, onUserPress, onMessageLongPress, compact, light, meId }: ChatPanelProps) => {
  const hiddenIds = useApp((s) => s.hiddenIds);
  const blockedIds = useApp((s) => s.blockedIds);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [viewer, setViewer] = useState<string | null>(null);

  const visible = useMemo(
    () => messages.filter((m) => !m.user || (!hiddenIds.includes(m.user.id) && !blockedIds.includes(m.user.id))),
    [messages, hiddenIds, blockedIds],
  );

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [visible.length]);

  return (
    <>
    <FlatList
      ref={listRef}
      data={visible}
      keyExtractor={(m) => m.id}
      style={styles.list}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScrollToIndexFailed={() => undefined}
      renderItem={({ item }) => (
        <FadeIn from={10}>
          <ChatRow
            message={item}
            compact={compact}
            light={light}
            toMe={!!meId && item.replyTo?.userId === meId && item.user?.id !== meId}
            onUserPress={onUserPress}
            onImagePress={setViewer}
            onLongPress={() => onMessageLongPress(item)}
            onQuotePress={() => {
              // Toca la cita para ir al mensaje original (si sigue en el chat).
              const index = visible.findIndex((m) => m.id === item.replyTo?.id);
              if (index >= 0) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.3 });
            }}
          />
        </FadeIn>
      )}
    />
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewer(null)} accessibilityLabel="Cerrar foto">
          {viewer ? <Image source={{ uri: viewer }} style={styles.viewerImg} contentFit="contain" /> : null}
        </Pressable>
      </Modal>
    </>
  );
};

const ChatRow = ({
  message,
  compact,
  light,
  toMe,
  onUserPress,
  onLongPress,
  onQuotePress,
  onImagePress,
}: {
  message: ChatMessage;
  compact?: boolean;
  light?: boolean;
  toMe?: boolean;
  onUserPress: (u: PublicUser) => void;
  onLongPress: () => void;
  onQuotePress: () => void;
  onImagePress?: (url: string) => void;
}) => {
  if (message.kind === 'fun') {
    // Resultado de dados o ruleta: tarjeta dorada con el mini-logo de la app.
    return (
      <View style={[styles.bubble, styles.fun]}>
        <Image source={require('../../../assets/logo-256.webp')} style={styles.funLogo} />
        <Text style={styles.funText}>{message.text}</Text>
      </View>
    );
  }

  if (message.kind === 'system' || message.kind === 'moderation' || message.kind === 'pk') {
    return (
      <View style={[styles.bubble, styles.system, message.kind === 'moderation' && styles.moderation, message.kind === 'pk' && styles.pk]}>
        <Text style={styles.systemText}>{message.text}</Text>
      </View>
    );
  }

  if (message.kind === 'join') {
    return (
      <View style={[styles.bubble, styles.join]}>
        <Text style={styles.joinText}>{message.text}</Text>
      </View>
    );
  }

  const user = message.user;
  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityHint="Mantén pulsado para responder, traducir o reportar"
      style={[styles.bubble, message.kind === 'gift' && styles.gift, compact && styles.compact, light && styles.light, message.bubbleColor ? { backgroundColor: `${message.bubbleColor}CC`, borderWidth: 1, borderColor: message.bubbleColor } : null, toMe && styles.toMe, message.roomId === 'global' && styles.globalMsg]}
    >
      {message.replyTo ? (
        <Pressable onPress={onQuotePress} style={styles.quote} accessibilityLabel={`Respuesta a ${message.replyTo.userName}: ${message.replyTo.text}`}>
          <Text style={styles.quoteName} numberOfLines={1}>
            ↩ {message.replyTo.userName}
          </Text>
          <Text style={styles.quoteText} numberOfLines={1}>
            {message.replyTo.text}
          </Text>
        </Pressable>
      ) : null}
      <View style={styles.meta}>
        {user ? (
          <>
            <LevelBadge level={user.level} />
            <VipBadge tier={user.vipTier} />
            <Text style={styles.name} numberOfLines={1} onPress={() => onUserPress(user)}>
              {user.displayName}:
            </Text>
          </>
        ) : null}
      </View>
      {message.kind === 'sticker' && message.imageUrl ? (
        <Image source={{ uri: message.imageUrl }} style={styles.sticker} contentFit="contain" transition={150} cachePolicy="memory-disk" accessibilityLabel="Sticker" />
      ) : message.kind === 'image' && message.imageUrl ? (
        <Pressable onPress={() => onImagePress?.(message.imageUrl!)} accessibilityLabel="Ver foto">
          <Image source={{ uri: message.imageUrl }} style={styles.photo} contentFit="cover" transition={200} cachePolicy="memory-disk" />
        </Pressable>
      ) : message.kind === 'gift' && message.giftId ? (
        <View style={styles.giftRow}>
          <GiftIcon gift={{ id: message.giftId, emoji: GIFTS.find((g) => g.id === message.giftId)?.emoji ?? '🎁' }} size={26} />
          <Text style={[styles.text, styles.giftText, { flexShrink: 1 }]}>{message.text}</Text>
        </View>
      ) : (
        <Text style={[styles.text, message.kind === 'gift' && styles.giftText]}>{message.text}</Text>
      )}
      {message.translatedText ? <Text style={styles.translated}><Glyph e="🌐" /> {message.translatedText}</Text> : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  globalMsg: { borderWidth: 1, borderColor: 'rgba(96,165,250,0.7)', backgroundColor: 'rgba(30,58,138,0.45)' },
  fun: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(20,8,40,0.82)', borderWidth: 1.5, borderColor: '#F5C542', shadowColor: '#F5C542', shadowOpacity: 0.5, shadowRadius: 8, elevation: 3 },
  funLogo: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#F5C542' },
  funText: { flexShrink: 1, color: '#FFE08A', fontWeight: '900', fontSize: 14 },
  sticker: { width: 110, height: 110, marginTop: 2 },
  photo: { width: 170, height: 170, borderRadius: 12, marginTop: 2, backgroundColor: 'rgba(255,255,255,0.08)' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  viewerImg: { width: '100%', height: '80%' },
  quote: {
    borderLeftWidth: 3,
    borderLeftColor: colors.gold,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 7,
    marginBottom: 4,
    maxWidth: 240,
  },
  quoteName: { color: colors.goldLight, fontSize: 11, fontWeight: '800' },
  quoteText: { color: colors.textSecondary, fontSize: 12 },
  toMe: { borderWidth: 1, borderColor: colors.gold },
  list: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: 10, paddingVertical: 6, gap: 5 },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  compact: { backgroundColor: 'rgba(0,0,0,0.28)' },
  light: { backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  // Sin flexWrap: en Android el salto de línea dentro de una burbuja angosta montaba el nombre encima del texto.
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  name: { color: colors.purpleLight, fontWeight: '800', fontSize: 13, flexShrink: 1 },
  text: { color: colors.text, fontSize: 14, marginTop: 2 },
  translated: { color: colors.info, fontSize: 13, marginTop: 3, fontStyle: 'italic' },
  gift: { backgroundColor: 'rgba(245,197,66,0.18)', borderWidth: 1, borderColor: colors.glassGoldBorder },
  giftText: { color: colors.goldLight, fontWeight: '700' },
  giftRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  system: { backgroundColor: 'rgba(139,92,246,0.25)' },
  moderation: { backgroundColor: 'rgba(239,68,68,0.25)' },
  pk: { backgroundColor: 'rgba(244,63,94,0.3)' },
  systemText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  join: { backgroundColor: 'rgba(245,197,66,0.12)' },
  joinText: { color: colors.goldLight, fontSize: 12, fontWeight: '600' },
});
