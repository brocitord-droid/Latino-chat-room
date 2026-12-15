import { useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { EmptyState, Screen, showToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import {
  fetchMessages,
  fetchPublicUser,
  getOrCreateConversation,
  sendDirectMessage,
  subscribeToConversation,
} from '@/services/socialService';
import { useApp } from '@/store/appStore';
import { colors, radius } from '@/theme';
import type { DirectMessage } from '@/types';

/** Conversación privada. El parámetro `id` es el id del otro usuario. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const peerId = String(id);
  const me = useApp((s) => s.user);
  const isBlocked = useApp((s) => s.blockedIds.includes(peerId) || s.hiddenIds.includes(peerId));
  const peer = useAsync(() => fetchPublicUser(peerId), [peerId]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<DirectMessage>>(null);

  useEffect(() => {
    if (!peer.data || !me) return undefined;
    let unsub: (() => void) | undefined;
    void (async () => {
      const convId = await getOrCreateConversation(peer.data!);
      setConversationId(convId);
      setMessages(await fetchMessages(convId, peerId, me.id));
      unsub = subscribeToConversation(convId, (m) => setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])));
    })().catch((e) => showToast(String(e), 'error'));
    return () => unsub?.();
  }, [peer.data, me, peerId]);

  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }, [messages.length]);

  const send = async () => {
    if (!conversationId || !me || !text.trim()) return;
    const body = text.trim();
    setText('');
    try {
      const msg = await sendDirectMessage(conversationId, me.id, body);
      setMessages((prev) => [...prev, msg]);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo enviar', 'error');
    }
  };

  return (
    <Screen back title={peer.data?.displayName ?? 'Chat'} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {isBlocked ? (
          <EmptyState icon="hand-left" title="Usuario bloqueado u oculto" subtitle="No puedes enviar ni recibir mensajes de este usuario." />
        ) : (
          <>
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(m) => m.id}
              contentContainerStyle={styles.list}
              renderItem={({ item }) => {
                const mine = item.senderId === me?.id;
                return (
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    <Text style={[styles.text, mine && { color: '#2A1A00' }]}>{item.text}</Text>
                  </View>
                );
              }}
            />
            <View style={styles.inputBar}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Escribe un mensaje…"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                onSubmitEditing={() => void send()}
                returnKeyType="send"
              />
              <Pressable onPress={() => void send()} style={styles.send} accessibilityLabel="Enviar">
                <Ionicons name="send" size={18} color="#2A1A00" />
              </Pressable>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 8 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.lg },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.gold, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surfaceRaised, borderBottomLeftRadius: 4 },
  text: { color: colors.text, fontSize: 15 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.glassBorder },
  input: { flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, paddingHorizontal: 16, height: 42, color: colors.text },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
});
