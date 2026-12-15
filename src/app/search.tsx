import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { RoomCard } from '@/components/RoomCard';
import { Avatar, Chip, EmptyState, LevelBadge, Screen, SectionTitle } from '@/components/ui';
import { searchAll } from '@/services/socialService';
import { addRecentSearch, clearRecentSearches, useApp } from '@/store/appStore';
import { colors, radius, typography } from '@/theme';
import type { PublicUser, RoomSummary } from '@/types';

export default function SearchScreen() {
  const { width } = useWindowDimensions();
  const recent = useApp((s) => s.recentSearches);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ users: PublicUser[]; rooms: RoomSummary[] } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      void searchAll(q)
        .then(setResults)
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const commit = () => {
    if (query.trim().length >= 2) addRecentSearch(query.trim());
  };

  return (
    <Screen back title="Buscar" scroll>
      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          autoFocus
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={commit}
          placeholder="Usuarios, salas o ID…"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          returnKeyType="search"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {!results ? (
        <>
          <SectionTitle title="Búsquedas recientes" action={recent.length ? 'Borrar' : undefined} onAction={clearRecentSearches} />
          <View style={styles.chips}>
            {recent.length ? recent.map((r) => <Chip key={r} label={r} onPress={() => setQuery(r)} />) : <Text style={typography.caption}>Sin búsquedas recientes</Text>}
          </View>
        </>
      ) : (
        <>
          <SectionTitle title={`Usuarios (${results.users.length})`} />
          {results.users.map((u) => (
            <Pressable
              key={u.id}
              style={styles.user}
              onPress={() => {
                commit();
                router.push(`/user/${u.id}`);
              }}
            >
              <Avatar uri={u.avatarUrl} size={40} frameId={u.frameId} />
              <Text style={[typography.bodyBold, { flex: 1 }]}>{u.displayName}</Text>
              <LevelBadge level={u.level} />
            </Pressable>
          ))}
          <SectionTitle title={`Salas (${results.rooms.length})`} />
          <View style={styles.rooms}>
            {results.rooms.map((r) => (
              <RoomCard key={r.id} room={r} width={(Math.min(width, 720) - 32 - 10) / 2} />
            ))}
          </View>
          {!loading && results.users.length === 0 && results.rooms.length === 0 ? <EmptyState icon="search" title="Sin resultados" /> : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  input: { flex: 1, color: colors.text, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  user: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
