import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Avatar, GlassView, LevelBadge, VipBadge } from '@/components/ui';
import { colors, radius } from '@/theme';
import type { Moment } from '@/types';
import { timeAgo } from '@/utils';

interface MomentCardProps {
  moment: Moment;
  onLike: () => void;
  onComment: (text: string) => void;
  onMore: () => void;
}

export const MomentCard = ({ moment, onLike, onComment, onMore }: MomentCardProps) => {
  const [showComments, setShowComments] = useState(false);
  const [text, setText] = useState('');

  return (
    <GlassView padded style={{ gap: 10 }}>
      <View style={styles.head}>
        <Pressable onPress={() => router.push(`/user/${moment.author.id}`)}>
          <Avatar uri={moment.author.avatarUrl} size={40} frameId={moment.author.frameId} />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.name}>{moment.author.displayName}</Text>
          <View style={styles.row}>
            <LevelBadge level={moment.author.level} />
            <VipBadge tier={moment.author.vipTier} />
            <Text style={styles.time}>{timeAgo(moment.createdAt)}</Text>
          </View>
        </View>
        <Pressable onPress={onMore} hitSlop={10} accessibilityLabel="Más opciones">
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
        </Pressable>
      </View>
      {moment.text ? <Text style={styles.text}>{moment.text}</Text> : null}
      {moment.imageUrl ? <Image source={{ uri: moment.imageUrl }} style={styles.image} contentFit="cover" transition={220} cachePolicy="memory-disk" /> : null}
      <View style={styles.actions}>
        <Pressable onPress={onLike} style={styles.action} accessibilityLabel="Me gusta">
          <Ionicons name={moment.likedByMe ? 'heart' : 'heart-outline'} size={20} color={moment.likedByMe ? colors.magenta : colors.textSecondary} />
          <Text style={styles.actionText}>{moment.likes}</Text>
        </Pressable>
        <Pressable onPress={() => setShowComments((v) => !v)} style={styles.action} accessibilityLabel="Comentarios">
          <Ionicons name="chatbubble-outline" size={19} color={colors.textSecondary} />
          <Text style={styles.actionText}>{moment.comments.length}</Text>
        </Pressable>
      </View>
      {showComments ? (
        <View style={{ gap: 6 }}>
          {moment.comments.map((c) => (
            <Text key={c.id} style={styles.comment}>
              <Text style={styles.commentAuthor}>{c.author.displayName}: </Text>
              {c.text}
            </Text>
          ))}
          <View style={styles.commentInput}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Escribe un comentario…"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              onSubmitEditing={() => {
                if (!text.trim()) return;
                onComment(text.trim());
                setText('');
              }}
              returnKeyType="send"
            />
          </View>
        </View>
      ) : null}
    </GlassView>
  );
};

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: colors.text, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { color: colors.textMuted, fontSize: 11 },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  image: { width: '100%', aspectRatio: 1.4, borderRadius: radius.md, backgroundColor: colors.surface },
  actions: { flexDirection: 'row', gap: 20 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionText: { color: colors.textSecondary, fontWeight: '700' },
  comment: { color: colors.textSecondary, fontSize: 13 },
  commentAuthor: { color: colors.purpleLight, fontWeight: '800' },
  commentInput: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, paddingHorizontal: 12 },
  input: { color: colors.text, height: 38 },
});
