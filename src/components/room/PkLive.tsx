import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog, showToast } from '@/components/ui';
import { pkMute, pkVoice, respondPk, type PkMatch } from '@/services/pkService';
import { rtcService } from '@/services/rtcService';
import { colors } from '@/theme';

/**
 * Audio del PK:
 * - Con la voz aceptada, cada anfitrión manda su voz a la otra sala (relay de Agora).
 * - Si mi anfitrión silenció al rival, en mi sala nadie lo escucha.
 */
export const usePkAudio = (match: PkMatch | null, side: 'a' | 'b' | null, iAmHost: boolean, opponentHostId: string | null, sendVideo = false) => {
  const relayOn = useRef(false);
  const voiceOn = !!match && match.status === 'active' && match.voice === 'on';
  // Salas multi-cámara: la imagen del anfitrión se manda a la sala rival durante todo el PK (el audio solo con la voz aceptada).
  const relayWanted = voiceOn || (sendVideo && !!match && match.status === 'active');
  const opponentRoom = match && side ? (side === 'a' ? match.roomB : match.roomA) : null;
  const mutedHere = !!match && !!side && (side === 'a' ? match.muteA : match.muteB);

  useEffect(() => {
    if (!iAmHost || !opponentRoom || !opponentHostId) return;
    if (relayWanted && !relayOn.current) {
      relayOn.current = true;
      void rtcService.startPk(opponentRoom, opponentHostId).catch(() => undefined);
    } else if (!relayWanted && relayOn.current) {
      relayOn.current = false;
      void rtcService.stopPk().catch(() => undefined);
    }
  }, [relayWanted, iAmHost, opponentRoom, opponentHostId]);

  useEffect(
    () => () => {
      if (relayOn.current) void rtcService.stopPk().catch(() => undefined);
    },
    [],
  );

  useEffect(() => {
    if (!opponentHostId) return;
    void rtcService.muteRemote(opponentHostId, mutedHere || !voiceOn).catch(() => undefined);
  }, [opponentHostId, mutedHere, voiceOn]);
};

/** Botones del anfitrión durante el PK: pedir/cortar voz con el rival y silenciarlo en mi sala. */
export const PkVoiceControls = ({ match, side, onChanged }: { match: PkMatch; side: 'a' | 'b'; onChanged: () => void }) => {
  const mine = `requested_${side}`;
  const muted = side === 'a' ? match.muteA : match.muteB;
  const run = async (p: Promise<string | null>, ok?: string) => {
    const err = await p;
    if (err) showToast(err, 'error');
    else if (ok) showToast(ok, 'info');
    onChanged();
  };
  const voiceIcon = match.voice === 'on' ? 'call' : match.voice === mine ? 'hourglass' : 'call-outline';
  return (
    <View style={styles.ctrls}>
      <Pressable
        onPress={() =>
          match.voice === 'on' || match.voice === mine
            ? void run(pkVoice(match.id, 'stop'), 'Voz con el rival cortada')
            : void run(pkVoice(match.id, 'request'), '🎙️ Solicitud de voz enviada')
        }
        style={[styles.btn, match.voice === 'on' && styles.on]}
        accessibilityRole="button"
        accessibilityLabel={match.voice === 'on' ? 'Cortar la voz con el rival' : match.voice === mine ? 'Cancelar solicitud de voz' : 'Pedir hablar con el rival'}
      >
        <Ionicons name={voiceIcon} size={16} color="#fff" />
      </Pressable>
      <Pressable
        onPress={() => void run(pkMute(match.id, !muted), muted ? '🔊 Vuelves a oír al rival' : '🔇 Rival silenciado en tu sala')}
        style={[styles.btn, muted && styles.muted]}
        accessibilityRole="button"
        accessibilityLabel={muted ? 'Volver a oír al rival' : 'Silenciar al rival en mi sala'}
      >
        <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={16} color="#fff" />
      </Pressable>
      {match.voice === mine ? <Text style={styles.wait}>Esperando…</Text> : null}
    </View>
  );
};

/** Avisos para el anfitrión: invitación de PK recibida y solicitud de voz del rival (aceptar o rechazar). */
export const PkInviteDialogs = ({
  match,
  side,
  isHost,
  opponentTitle,
  onChanged,
}: {
  match: PkMatch | null;
  side: 'a' | 'b' | null;
  isHost: boolean;
  opponentTitle: string;
  onChanged: () => void;
}) => {
  const [dismissed, setDismissed] = useState<string | null>(null);
  // Cada nueva solicitud de voz vuelve a mostrarse (antes, tras rechazar una, las siguientes no aparecían).
  const voiceNow = match?.voice ?? 'off';
  useEffect(() => {
    if (!voiceNow.startsWith('requested')) setDismissed((d) => (d && d.startsWith('voice-') ? null : d));
  }, [voiceNow]);
  if (!match || !side || !isHost) return null;
  const inviteKey = `inv-${match.id}`;
  const otherReq = `requested_${side === 'a' ? 'b' : 'a'}`;
  const voiceKey = `voice-${match.id}-${match.voice}`;
  const showInvite = match.status === 'pending' && side === 'b' && dismissed !== inviteKey;
  const showVoice = match.status === 'active' && match.voice === otherReq && dismissed !== voiceKey;
  const run = async (p: Promise<string | null>) => {
    const err = await p;
    if (err) showToast(err, 'error');
    onChanged();
  };
  return (
    <>
      <ConfirmDialog
        visible={showInvite}
        onClose={() => setDismissed(inviteKey)}
        icon="flash"
        title="¡Te retan a un PK!"
        message={`${opponentTitle} quiere un PK de ${Math.round(match.durationSec / 60)} min contra tu sala.`}
        actions={[
          { label: 'Aceptar', icon: 'checkmark', tone: 'gold', onPress: () => { setDismissed(inviteKey); void run(respondPk(match.id, true)); } },
          { label: 'Rechazar', icon: 'close', tone: 'danger', onPress: () => { setDismissed(inviteKey); void run(respondPk(match.id, false)); } },
        ]}
      />
      <ConfirmDialog
        visible={showVoice}
        onClose={() => setDismissed(voiceKey)}
        icon="mic"
        title="Solicitud de voz"
        message={`El anfitrión de ${opponentTitle} quiere hablar contigo. Si aceptas, las dos salas se escucharán.`}
        actions={[
          { label: 'Aceptar', icon: 'mic', tone: 'gold', onPress: () => { setDismissed(voiceKey); void run(pkVoice(match.id, 'accept')); } },
          { label: 'Rechazar', icon: 'mic-off', tone: 'danger', onPress: () => { setDismissed(voiceKey); void run(pkVoice(match.id, 'reject')); } },
        ]}
      />
    </>
  );
};

const styles = StyleSheet.create({
  ctrls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  on: { backgroundColor: 'rgba(34,197,94,0.6)' },
  muted: { backgroundColor: 'rgba(239,68,68,0.6)' },
  wait: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
});
