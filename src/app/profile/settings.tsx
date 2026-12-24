import { appAlert } from '@/components/ui/AppAlert';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { enterRoom } from '@/services/roomNavigation';
import { StyleSheet, Text, View } from 'react-native';

import { THEME_MODE, setThemeMode } from '@/theme';
import { Button, Chip, GlassView, ListRow, Screen, SectionTitle, ToggleRow, showToast } from '@/components/ui';
import { LANGUAGES } from '@/constants/catalog';
import { REPORTS_ROOM_ID, REPORTS_ROOM_TITLE } from '@/constants/reports';
import { signOut } from '@/services/authService';
import { requestPermission } from '@/services/deviceService';
import { unblock } from '@/services/moderationService';
import { MOCK_USERS } from '@/services/mockData';
import { resetAppState, unhideUser, updateSettings, useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';

export default function SettingsScreen() {
  const user = useApp((s) => s.user);
  const settings = useApp((s) => s.settings);
  const blockedIds = useApp((s) => s.blockedIds);
  const hiddenIds = useApp((s) => s.hiddenIds);
  if (!user) return null;

  const nameOf = (id: string) => MOCK_USERS.find((u) => u.id === id)?.displayName ?? `Usuario ${id.slice(-5)}`;

  return (
    <Screen back title="Ajustes" scroll>
      <SectionTitle title="Apariencia" />
      <GlassView style={{ padding: 4 }}>
        <View style={{ flexDirection: 'row', gap: 8, padding: 8 }}>
          {(['dark', 'light'] as const).map((m) => (
            <Chip
              key={m}
              glyph={m === 'dark' ? '🌙' : '☀'}
              label={m === 'dark' ? 'Modo oscuro' : 'Modo claro'}
              active={THEME_MODE === m}
              onPress={() => {
                if (THEME_MODE === m) return;
                appAlert('Cambiar apariencia', 'La app se reiniciará para aplicar el nuevo modo.', [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Cambiar', onPress: () => void setThemeMode(m) },
                ]);
              }}
            />
          ))}
        </View>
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

      <SectionTitle title="Ayuda y seguridad" />
      <GlassView padded>
        <ListRow icon="shield-checkmark" title="Política de privacidad y seguridad" onPress={() => router.push('/profile/privacy')} />
        <ListRow icon="key" title="Permisos de la app" subtitle="Micrófono, cámara, fotos y notificaciones" onPress={() => router.push('/profile/permissions')} />
        <ListRow icon="flag" title="Reportar un problema" subtitle="Usuarios, pagos, fallas de la app" onPress={() => void enterRoom(REPORTS_ROOM_ID)} />
      </GlassView>

      <SectionTitle title="Contáctanos" />
      <GlassView padded style={{ gap: 10 }}>
        <Text style={typography.body}>
          Para hablar con el equipo entra a la sala oficial <Text style={styles.gold}>{REPORTS_ROOM_TITLE}</Text>. Ahí te atienden reportes, pagos y dudas.
        </Text>
        <View style={styles.idBox}>
          <Text style={typography.caption}>ID de la sala</Text>
          <Text style={styles.idText}>{REPORTS_ROOM_ID.slice(-6).toUpperCase()}</Text>
        </View>
        <View style={styles.row}>
          <Button small title="Ir a la sala" icon="chatbubbles" onPress={() => void enterRoom(REPORTS_ROOM_ID)} />
          <Button
            small
            variant="ghost"
            title="Copiar ID"
            icon="copy"
            onPress={() =>
              void Clipboard.setStringAsync(REPORTS_ROOM_ID.slice(-6).toUpperCase()).then(() => showToast('ID copiado', 'success'))
            }
          />
        </View>
        <Text style={typography.tiny}>También la encuentras en Buscar escribiendo el ID.</Text>
      </GlassView>

      <SectionTitle title="Almacenamiento" />
      <GlassView padded>
        <ListRow
          icon="trash-bin"
          title="Eliminar caché"
          subtitle="Borra imágenes y archivos temporales guardados. No borra tu cuenta ni tus datos."
          onPress={() =>
            void (async () => {
              try {
                await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
                showToast('Caché eliminada', 'success');
              } catch {
                showToast('No se pudo eliminar la caché', 'error');
              }
            })()
          }
        />
      </GlassView>

      <SectionTitle title="Cuenta" />
      <GlassView padded>
        <ListRow icon="trash" danger title="Eliminar cuenta" subtitle="Borra tu cuenta y tus datos para siempre" onPress={() => router.push('/profile/delete-account')} />
        <ListRow
          icon="log-out"
          danger
          title="Cerrar sesión y borrar datos locales"
          onPress={() =>
            appAlert('Cerrar sesión', 'Se borrarán tus datos locales de este dispositivo.', [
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
  gold: { color: colors.goldLight, fontWeight: '800' },
  idBox: { alignItems: 'center', paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.glassGoldBorder, backgroundColor: 'rgba(245,197,66,0.08)' },
  idText: { color: colors.goldLight, fontSize: 26, fontWeight: '900', letterSpacing: 4 },
});
