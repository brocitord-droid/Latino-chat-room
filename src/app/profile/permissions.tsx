import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Screen } from '@/components/ui';
import { PERMISSION_LABELS, getPermissionStatus, requestPermission, type PermissionKey, type PermissionStatusValue } from '@/services/deviceService';
import { colors, typography } from '@/theme';

const KEYS: PermissionKey[] = ['microphone', 'camera', 'notifications', 'photos'];

export default function PermissionsScreen() {
  const [status, setStatus] = useState<Partial<Record<PermissionKey, PermissionStatusValue>>>({});

  const refresh = useCallback(async () => {
    const entries = await Promise.all(KEYS.map(async (k) => [k, await getPermissionStatus(k)] as const));
    setStatus(Object.fromEntries(entries));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return (
    <Screen back title="Permisos" scroll>
      <Text style={typography.caption}>LATINO CHAT ROOM solo usa estos permisos para las funciones indicadas.</Text>
      {KEYS.map((key) => {
        const meta = PERMISSION_LABELS[key];
        const s = status[key] ?? 'undetermined';
        return (
          <GlassView key={key} padded style={styles.card}>
            <Ionicons name={meta.icon as 'mic'} size={26} color={colors.gold} />
            <View style={{ flex: 1 }}>
              <Text style={typography.bodyBold}>{meta.title}</Text>
              <Text style={typography.caption}>{meta.description}</Text>
              <Text style={[styles.status, { color: s === 'granted' ? colors.success : s === 'denied' ? colors.danger : colors.warning }]}>
                {s === 'granted' ? 'Permitido' : s === 'denied' ? 'Denegado' : 'Sin decidir'}
              </Text>
            </View>
            {s === 'granted' ? (
              <Ionicons name="checkmark-circle" size={24} color={colors.success} />
            ) : s === 'denied' ? (
              <Button small variant="ghost" title="Ajustes" onPress={() => void Linking.openSettings()} />
            ) : (
              <Button small title="Permitir" onPress={() => void requestPermission(key).then(refresh)} />
            )}
          </GlassView>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  status: { fontSize: 12, fontWeight: '800', marginTop: 2 },
});
