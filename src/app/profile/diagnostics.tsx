import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button, GlassView, Screen, SectionTitle, showToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { useRtcState } from '@/hooks/useRtcState';
import { runDiagnostics } from '@/services/deviceService';
import { rtcService } from '@/services/rtcService';
import { isMockBackend } from '@/services/supabase';
import { updateUser, useApp } from '@/store/appStore';
import { colors, typography } from '@/theme';

const Row = ({ label, value, ok }: { label: string; value: string; ok?: boolean | null }) => (
  <View style={styles.row}>
    <Text style={typography.caption}>{label}</Text>
    <Text style={[styles.value, ok === true && { color: colors.success }, ok === false && { color: colors.danger }]}>{value}</Text>
  </View>
);

export default function DiagnosticsScreen() {
  const report = useAsync(runDiagnostics, []);
  const teamRole = useApp((s) => s.user?.teamRole ?? null);
  const rtc = useRtcState();
  const [testing, setTesting] = useState(false);
  const r = report.data;

  return (
    <Screen back title="Diagnóstico" scroll>
      {report.loading && !r ? <ActivityIndicator color={colors.gold} /> : null}
      {r ? (
        <>
          <SectionTitle title="Red" />
          <GlassView padded>
            <Row label="Conectado" value={r.isConnected ? 'Sí' : 'No'} ok={r.isConnected} />
            <Row label="Internet accesible" value={r.isInternetReachable === null ? 'Desconocido' : r.isInternetReachable ? 'Sí' : 'No'} ok={r.isInternetReachable} />
            <Row label="Tipo" value={r.networkType} />
            <Row label="IP local" value={r.ipAddress} />
          </GlassView>

          <SectionTitle title="Servicios" />
          <GlassView padded>
            <Row label="Backend" value={r.backend === 'supabase' ? 'Supabase' : 'Mock (sin configurar)'} ok={r.backend === 'supabase'} />
            <Row label="Latencia backend" value={r.backendLatencyMs !== null ? `${r.backendLatencyMs} ms` : '—'} ok={r.backendLatencyMs !== null ? r.backendLatencyMs < 300 : null} />
            <Row label="Proveedor RTC" value={r.rtcProvider.toUpperCase()} ok={r.rtcProvider !== 'mock'} />
            {r.rtcFallbackReason ? <Text style={styles.warn}>{r.rtcFallbackReason}</Text> : null}
            <Row label="Estado RTC" value={rtc.connectionState} ok={rtc.connectionState === 'connected' ? true : rtc.connectionState === 'failed' ? false : null} />
            <Row label="RTT RTC" value={rtc.stats ? `${rtc.stats.rttMs} ms` : '—'} />
            <Row label="Calidad RTC" value={rtc.stats?.quality ?? '—'} />
            <Row label="Traducción remota" value={r.translateEndpoint ? 'Configurada' : 'Local (demo)'} ok={r.translateEndpoint} />
          </GlassView>

          <SectionTitle title="Permisos" />
          <GlassView padded>
            {Object.entries(r.permissions).map(([k, v]) => (
              <Row key={k} label={k} value={v} ok={v === 'granted' ? true : v === 'denied' ? false : null} />
            ))}
          </GlassView>

          <SectionTitle title="App y dispositivo" />
          <GlassView padded>
            <Row label="Versión" value={r.appVersion} />
            <Row label="Plataforma" value={`${r.platform} ${r.osVersion}`} />
            <Row label="Modelo" value={r.deviceModel} />
            <Row label="Dispositivo físico" value={r.isDevice ? 'Sí' : 'Simulador'} />
          </GlassView>
        </>
      ) : null}

      <Button title="Volver a analizar" icon="refresh" onPress={() => void report.reload()} loading={report.loading} />
      {rtc.provider === 'mock' ? (
        <Button
          title="Simular reconexión RTC"
          variant="ghost"
          loading={testing}
          onPress={async () => {
            setTesting(true);
            await rtcService.simulateReconnect();
            setTesting(false);
          }}
        />
      ) : null}
      {isMockBackend ? (
        <Button
          title={teamRole ? 'Salir del modo equipo (demo)' : 'Probar como equipo (demo)'}
          variant="ghost"
          icon="shield-checkmark"
          onPress={() => {
            updateUser({ teamRole: teamRole ? null : 'owner', supportBadge: !teamRole });
            showToast(teamRole ? 'Modo equipo desactivado' : 'Ahora eres Dueño (solo en la demo)', 'info');
          }}
        />
      ) : null}
      <Button
        title="Copiar informe"
        variant="purple"
        icon="copy"
        onPress={async () => {
          await Clipboard.setStringAsync(JSON.stringify({ ...r, rtc }, null, 2));
          showToast('Informe copiado al portapapeles', 'success');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: 10 },
  value: { color: colors.text, fontWeight: '700', flexShrink: 1, textAlign: 'right' },
  warn: { color: colors.warning, fontSize: 12, marginVertical: 4 },
});
