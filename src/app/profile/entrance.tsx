import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, GlassView, Screen, SectionTitle, showToast } from '@/components/ui';
import { ENTRANCES, FRAMES } from '@/constants/catalog';
import { saveProfile } from '@/services/authService';
import { useApp } from '@/store/appStore';
import { radius, typography } from '@/theme';
import { Glyph } from '@/components/ui/Glyph';

export default function EntranceScreen() {
  const user = useApp((s) => s.user);
  const ownedFrames = useApp((s) => s.ownedFrames);
  const ownedEntrances = useApp((s) => s.ownedEntrances);
  if (!user) return null;

  return (
    <Screen back title="Entradas y marcos" scroll>
      <SectionTitle title="Efecto de entrada" action="Tienda" onAction={() => router.push('/store')} />
      <Text style={typography.caption}>Se muestra a todos cuando entras a una sala.</Text>
      <View style={styles.grid}>
        {ENTRANCES.map((e) => {
          const owned = ownedEntrances.includes(e.id);
          const active = user.entranceEffectId === e.id;
          return (
            <Pressable
              key={e.id}
              style={styles.cell}
              onPress={() => {
                if (!owned) {
                  router.push('/store');
                  return;
                }
                void saveProfile({ entranceEffectId: e.id }).then(() => showToast(`Entrada "${e.name}" equipada`, 'success'));
              }}
            >
              <GlassView padded variant={active ? 'gold' : 'default'} style={[styles.card, !owned && { opacity: 0.5 }]}>
                <Glyph e={e.emoji} style={styles.emoji} />
                <Text style={typography.bodyBold}>{e.name}</Text>
                <Text style={typography.tiny}>{active ? '✓ Equipada' : owned ? 'Toca para equipar' : 'En tienda'}</Text>
              </GlassView>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle title="Marco de avatar" />
      <View style={styles.grid}>
        {FRAMES.map((f) => {
          const owned = ownedFrames.includes(f.id);
          const active = user.frameId === f.id;
          return (
            <Pressable
              key={f.id}
              style={styles.cell}
              onPress={() => {
                if (!owned) {
                  router.push('/store');
                  return;
                }
                void saveProfile({ frameId: f.id }).then(() => showToast(`Marco "${f.name}" equipado`, 'success'));
              }}
            >
              <GlassView padded variant={active ? 'gold' : 'default'} style={[styles.card, !owned && { opacity: 0.5 }]}>
                <Avatar uri={user.avatarUrl} size={52} frameId={f.id} />
                <Text style={typography.bodyBold}>{f.name}</Text>
                <Text style={typography.tiny}>{active ? '✓ Equipado' : owned ? 'Toca para equipar' : 'En tienda'}</Text>
              </GlassView>
            </Pressable>
          );
        })}
      </View>
      <Button title="Ir a la tienda" variant="purple" icon="storefront" onPress={() => router.push('/store')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%' },
  card: { alignItems: 'center', gap: 4, borderRadius: radius.lg },
  emoji: { fontSize: 40 },
});
