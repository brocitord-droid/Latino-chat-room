import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, Chip, GlassView, ListRow, Screen, SectionTitle, TextField, ToggleRow, showToast } from '@/components/ui';
import { LANGUAGES } from '@/constants/catalog';
import { saveProfile, signOut } from '@/services/authService';
import { pickImage, requestPermission } from '@/services/deviceService';
import { unblock } from '@/services/moderationService';
import { MOCK_USERS } from '@/services/mockData';
import { resetAppState, unhideUser, updateSettings, useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';
import type { Gender } from '@/types';

export default function SettingsScreen() {
  const user = useApp((s) => s.user);
  const settings = useApp((s) => s.settings);
  const blockedIds = useApp((s) => s.blockedIds);
  const hiddenIds = useApp((s) => s.hiddenIds);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [country, setCountry] = useState(user?.country ?? 'MX');
  const [gender, setGender] = useState<Gender>(user?.gender ?? 'other');
  const [saving, setSaving] = useState(false);
  if (!user) return null;

  const nameOf = (id: string) => MOCK_USERS.find((u) => u.id === id)?.displayName ?? `Usuario ${id.slice(-5)}`;

  const save = async () => {
    if (displayName.trim().length < 2) {
      showToast('El nombre debe tener al menos 2 caracteres', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveProfile({ displayName: displayName.trim(), bio: bio.trim(), country: country.toUpperCase().slice(0, 2), gender });
      showToast('Perfil actualizado', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Error al guardar', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen back title="Ajustes" scroll>
      <SectionTitle title="Editar perfil" />
      <GlassView padded style={{ gap: 12 }}>
        <Pressable
          style={styles.avatarRow}
          onPress={async () => {
            const uri = await pickImage();
            if (uri) await saveProfile({ avatarUrl: uri });
          }}
        >
          <Avatar uri={user.avatarUrl} size={64} frameId={user.frameId} />
          <Text style={styles.change}>Cambiar foto</Text>
        </Pressable>
        <TextField label="Nombre" value={displayName} onChangeText={setDisplayName} maxLength={24} />
        <TextField label="Biografía" value={bio} onChangeText={setBio} maxLength={140} multiline />
        <TextField label="País (código ISO, ej. MX, CO, US)" value={country} onChangeText={setCountry} maxLength={2} autoCapitalize="characters" />
        <View style={styles.row}>
          {(['female', 'male', 'other'] as Gender[]).map((g) => (
            <Chip key={g} label={g === 'female' ? 'Mujer' : g === 'male' ? 'Hombre' : 'Otro'} active={gender === g} onPress={() => setGender(g)} />
          ))}
        </View>
        <Button title="Guardar" onPress={() => void save()} loading={saving} />
      </GlassView>

      <SectionTitle title="Chat y salas" />
      <GlassView padded>
        <ToggleRow icon="language" title="Traducción automática" subtitle="Traduce los mensajes del chat de la sala" value={settings.autoTranslate} onChange={(v) => updateSettings({ autoTranslate: v })} />
        <View style={[styles.row, { paddingVertical: 8 }]}>
          {LANGUAGES.map((l) => (
            <Chip key={l.code} label={l.label} active={settings.translateTarget === l.code} onPress={() => updateSettings({ translateTarget: l.code })} />
          ))}
        </View>
        <ToggleRow icon="sparkles" title="Efectos de regalos" subtitle="Animaciones a pantalla completa" value={settings.showGiftEffects} onChange={(v) => updateSettings({ showGiftEffects: v })} />
        <ToggleRow icon="cellular" title="Ahorro de datos" subtitle="Reduce la calidad de vídeo" value={settings.lowDataMode} onChange={(v) => updateSettings({ lowDataMode: v })} />
      </GlassView>

      <SectionTitle title="Privacidad" />
      <GlassView padded>
        <ToggleRow icon="eye-off" title="Ocultar estado en línea" value={settings.hideOnlineStatus} onChange={(v) => updateSettings({ hideOnlineStatus: v })} />
        <Text style={[typography.caption, { marginTop: 6 }]}>¿Quién puede enviarte mensajes?</Text>
        <View style={[styles.row, { paddingVertical: 8 }]}>
          {(['everyone', 'friends', 'nobody'] as const).map((v) => (
            <Chip key={v} label={v === 'everyone' ? 'Todos' : v === 'friends' ? 'Amigos' : 'Nadie'} active={settings.allowDirectMessages === v} onPress={() => updateSettings({ allowDirectMessages: v })} />
          ))}
        </View>
        <ToggleRow
          icon="notifications"
          title="Notificaciones"
          value={settings.notificationsEnabled}
          onChange={async (v) => {
            if (v) {
              const status = await requestPermission('notifications');
              updateSettings({ notificationsEnabled: status === 'granted' });
              if (status !== 'granted') showToast('Permiso denegado. Actívalo en los ajustes del sistema.', 'error');
            } else updateSettings({ notificationsEnabled: false });
          }}
        />
      </GlassView>

      <SectionTitle title={`Bloqueados (${blockedIds.length})`} />
      <GlassView padded>
        {blockedIds.length === 0 ? <Text style={typography.caption}>No has bloqueado a nadie.</Text> : null}
        {blockedIds.map((id) => (
          <ListRow key={id} icon="hand-left" title={nameOf(id)} right={<Button small variant="ghost" title="Desbloquear" onPress={() => void unblock(id)} />} />
        ))}
      </GlassView>

      <SectionTitle title={`Ocultos por reporte (${hiddenIds.length})`} />
      <GlassView padded>
        {hiddenIds.length === 0 ? <Text style={typography.caption}>No hay usuarios ocultos.</Text> : null}
        {hiddenIds.map((id) => (
          <ListRow key={id} icon="eye-off" title={nameOf(id)} right={<Button small variant="ghost" title="Mostrar" onPress={() => unhideUser(id)} />} />
        ))}
      </GlassView>

      <GlassView padded>
        <ListRow icon="key" title="Permisos de la app" onPress={() => router.push('/profile/permissions')} />
        <ListRow icon="pulse" title="Diagnóstico" onPress={() => router.push('/profile/diagnostics')} />
        <ListRow
          icon="log-out"
          danger
          title="Cerrar sesión y borrar datos locales"
          onPress={() =>
            Alert.alert('Cerrar sesión', 'Se borrarán tus datos locales de este dispositivo.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Cerrar sesión',
                style: 'destructive',
                onPress: async () => {
                  await signOut();
                  await resetAppState();
                  showToast('Sesión cerrada. Reinicia la app para entrar de nuevo.', 'info');
                  router.replace('/');
                },
              },
            ])
          }
        />
      </GlassView>
      <Text style={[typography.tiny, { textAlign: 'center' }]}>LATINO CHAT ROOM v1.0.0</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  change: { color: colors.gold, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
