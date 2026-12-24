import { appAlert } from '@/components/ui/AppAlert';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar, Button, GlassView, Screen, showToast } from '@/components/ui';
import { toPublicUser } from '@/services/authService';
import { MOCK_USERS } from '@/services/mockData';
import { isMockBackend } from '@/services/supabase';
import { appStore, useApp } from '@/store/appStore';
import { radius, typography } from '@/theme';
import { Glyph } from '@/components/ui/Glyph';

export default function CoupleScreen() {
  const user = useApp((s) => s.user);
  const couple = useApp((s) => s.couple);
  const pending = useApp((s) => s.pendingCoupleFrom);
  if (!user) return null;
  const me = toPublicUser(user);

  const accept = () => {
    if (!pending) return;
    appStore.setState({ couple: { partner: pending, since: new Date().toISOString(), intimacy: 0, level: 1 }, pendingCoupleFrom: null });
    showToast(`¡Ahora eres CP de ${pending.displayName}!`, 'success');
  };

  const simulateRequest = () => {
    appStore.setState({ pendingCoupleFrom: MOCK_USERS[2] });
  };

  const breakUp = () =>
    appAlert('Terminar CP', '¿Seguro? Se perderá la intimidad acumulada.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Terminar', style: 'destructive', onPress: () => appStore.setState({ couple: null }) },
    ]);

  return (
    <Screen back title="Pareja / CP" scroll>
      <LinearGradient colors={['#D946EF', '#8B5CF6', '#F5C542']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.pair}>
          <Avatar uri={me.avatarUrl} size={72} frameId={me.frameId} />
          <Glyph e="💞" style={styles.heart} />
          {couple ? (
            <Avatar uri={couple.partner.avatarUrl} size={72} frameId={couple.partner.frameId} />
          ) : (
            <View style={styles.emptyPartner}>
              <Glyph e="❔" style={{ fontSize: 30 }} />
            </View>
          )}
        </View>
        <Text style={styles.title}>{couple ? `${me.displayName} & ${couple.partner.displayName}` : 'Aún no tienes CP'}</Text>
        {couple ? (
          <Text style={styles.sub}>
            Nivel {couple.level} · Intimidad {couple.intimacy} · desde {new Date(couple.since).toLocaleDateString()}
          </Text>
        ) : (
          <Text style={styles.sub}>Propón ser CP desde el perfil de otro usuario.</Text>
        )}
      </LinearGradient>

      {pending ? (
        <GlassView padded variant="gold" style={{ gap: 10 }}>
          <Text style={typography.bodyBold}><Glyph e="💌" /> {pending.displayName} quiere ser tu CP</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button small variant="ghost" title="Rechazar" onPress={() => appStore.setState({ pendingCoupleFrom: null })} />
            <Button small title="Aceptar" onPress={accept} />
          </View>
        </GlassView>
      ) : null}

      <GlassView padded style={{ gap: 8 }}>
        <Text style={typography.h3}>Beneficios de CP</Text>
        <Text style={typography.caption}>• Marco de pareja y avatar unido en tu perfil{'\n'}• Insignia CP en el chat de las salas{'\n'}• La intimidad sube con los regalos que se envían entre ustedes</Text>
      </GlassView>

      {couple ? <Button title="Terminar CP" variant="danger" onPress={breakUp} /> : <Button title="Buscar a alguien" icon="search" onPress={() => router.push('/search')} />}
      {isMockBackend && !couple && !pending ? <Button title="Simular solicitud entrante (demo)" variant="ghost" onPress={simulateRequest} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: 20, alignItems: 'center', gap: 8 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heart: { fontSize: 34 },
  emptyPartner: { width: 86, height: 86, borderRadius: 43, borderWidth: 2, borderStyle: 'dashed', borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontWeight: '900', fontSize: 18, textAlign: 'center' },
  sub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, textAlign: 'center' },
});
