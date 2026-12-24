import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { IconButton, PressableScale, PulseRing } from '@/components/ui';
import { colors, gradients, radius } from '@/theme/dark';
import type { ChatMessage } from '@/types';

interface RoomControlsProps {
  seated: boolean;
  micOn: boolean;
  cameraOn: boolean;
  showCamera: boolean;
  isMuted: boolean;
  onSend: (text: string) => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onExpressions: () => void;
  onGift: () => void;
  onMore: () => void;
  /** Botón Video (solo anfitrión o moderador en salas multi-audio). */
  onVideo?: () => void;
  videoOn?: boolean;
  /** Botón de foto (solo si el anfitrión permite fotos). */
  onPhoto?: () => void;
  /** Mis stickers (hasta 15). */
  onSticker?: () => void;
  /** Modo chat global: cobra por mensaje y limita los caracteres. */
  globalPrice?: number | null;
  maxChars?: number;
  /** Ya no hay botón: para bajarte toca tu propio asiento. */
  onLeaveSeat?: () => void;
  /** Girar cámara en la barra (solo live vertical; en multi-cámara está en tu recuadro). */
  flipInBar?: boolean;
  unreadBadge?: number;
  /** Mensaje al que se está respondiendo. */
  replyTo?: ChatMessage | null;
  onCancelReply?: () => void;
}

/** Barra inferior: chat, micrófono, cámara, expresiones, regalos y más. */
export const RoomControls = ({
  seated,
  micOn,
  cameraOn,
  showCamera,
  isMuted,
  onSend,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
  onExpressions,
  onGift,
  onMore,
  onVideo,
  videoOn,
  onPhoto,
  onSticker,
  globalPrice,
  maxChars = 300,
  flipInBar,
  unreadBadge,
  replyTo,
  onCancelReply,
}: RoomControlsProps) => {
  const [text, setText] = useState('');
  const { width } = useWindowDimensions();
  // En teléfonos angostos los botones son un poco más chicos para que quepa la caja de texto.
  const btn = width < 420 ? 34 : 40;
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Al elegir "Responder", el cursor va directo a la caja de texto.
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  const submit = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };

  return (
    <View>
      {replyTo ? (
        <View style={styles.replyBar}>
          <Ionicons name="arrow-undo" size={16} color={colors.gold} />
          <View style={styles.replyBody}>
            <Text style={styles.replyName} numberOfLines={1}>
              Respondiendo a {replyTo.user?.displayName ?? 'Sistema'}
            </Text>
            <Text style={styles.replyText} numberOfLines={1}>
              {replyTo.text}
            </Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={10} accessibilityLabel="Cancelar respuesta">
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : null}
    <View style={styles.bar}>
      <View style={styles.inputWrap}>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          placeholder={globalPrice != null ? `Mensaje global · ${globalPrice} monedas` : replyTo ? `Responder a ${replyTo.user?.displayName ?? ''}…` : 'Di algo…'}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={submit}
          maxLength={maxChars}
        />
        {globalPrice != null && text.length > 0 ? <Text style={[styles.counter, text.length >= maxChars && { color: colors.danger }]}>{text.length}/{maxChars}</Text> : null}
        {onSticker && !text && globalPrice == null ? (
          <Pressable onPress={onSticker} hitSlop={8} accessibilityLabel="Mis stickers" style={styles.inPhoto}>
            <Ionicons name="happy-outline" size={19} color={colors.textSecondary} />
          </Pressable>
        ) : null}
        {onPhoto && !text && globalPrice == null ? (
          <Pressable onPress={onPhoto} hitSlop={8} accessibilityLabel="Enviar foto" style={styles.inPhoto}>
            <Ionicons name="image" size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null}
        <Pressable onPress={submit} hitSlop={8} accessibilityLabel="Enviar mensaje">
          <Ionicons name="send" size={18} color={text.trim() ? colors.gold : colors.textMuted} />
        </Pressable>
      </View>
      {seated ? (
        <>
          <IconButton
            size={btn}
            icon={isMuted ? 'mic-off-circle' : micOn ? 'mic' : 'mic-off'}
            active={micOn}
            color={isMuted ? colors.danger : colors.text}
            label="Micrófono"
            onPress={onToggleMic}
          />
          {showCamera ? <IconButton size={btn} icon={cameraOn ? 'videocam' : 'videocam-off'} active={cameraOn} label="Cámara" onPress={onToggleCamera} /> : null}
          {showCamera && cameraOn && flipInBar ? <IconButton size={btn} icon="camera-reverse" label="Cambiar cámara" onPress={onSwitchCamera} /> : null}
        </>
      ) : null}
      {onVideo ? <IconButton size={btn} icon="logo-youtube" label="Video" color={videoOn ? '#FF3B4A' : colors.text} active={videoOn} onPress={onVideo} /> : null}
      <IconButton size={btn} icon="happy" label="Expresiones" onPress={onExpressions} />
      <View style={[styles.giftHolder, { width: btn, height: btn }]}>
        <PulseRing size={btn} color={colors.gold} />
        <PressableScale onPress={onGift} accessibilityRole="button" accessibilityLabel="Regalos" scaleTo={0.86} haptic="medium" style={styles.giftWrap}>
          <LinearGradient colors={gradients.royal} style={[styles.gift, { width: btn, height: btn }]}>
            <Ionicons name="gift" size={20} color="#fff" />
          </LinearGradient>
        </PressableScale>
      </View>
      <IconButton size={btn} icon="ellipsis-horizontal" label="Más opciones" onPress={onMore} badge={unreadBadge} />
    </View>
    </View>
  );
};

const styles = StyleSheet.create({
  counter: { color: colors.textMuted, fontSize: 10, fontWeight: '700', marginRight: 6 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 10,
    marginTop: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: 'rgba(26,16,48,0.9)',
    borderLeftWidth: 3,
    borderLeftColor: colors.gold,
  },
  replyBody: { flex: 1, minWidth: 0 },
  replyName: { color: colors.goldLight, fontSize: 12, fontWeight: '800' },
  replyText: { color: colors.textSecondary, fontSize: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 8 },
  inputWrap: {
    flex: 1,
    minWidth: 110,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    height: 40,
  },
  inPhoto: { marginRight: 10 },
  input: { flex: 1, minWidth: 0, color: colors.text, fontSize: 14, paddingVertical: 0, marginRight: 8 },
  giftHolder: { width: 40, height: 40 },
  giftWrap: { borderRadius: 20, overflow: 'hidden' },
  gift: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
