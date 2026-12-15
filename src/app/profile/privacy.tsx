import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Button, GlassView, Screen } from '@/components/ui';
import { REPORTS_ROOM_ID } from '@/constants/reports';
import { colors, typography } from '@/theme';

const UPDATED = '15 de diciembre de 2026';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Qué datos guardamos',
    body: [
      'Datos de tu cuenta: correo, número de teléfono o cuenta de Google con la que entras.',
      'Datos de perfil: nombre, foto, fotos de portada, biografía, país y género que tú eliges mostrar.',
      'Actividad en la app: salas que creas, mensajes del chat, regalos, monedas, diamantes, compras, juegos, seguidores y reportes.',
    ],
  },
  {
    title: '2. Para qué los usamos',
    body: [
      'Para que la app funcione: entrar a tu cuenta, salas de voz y video, chat, regalos, ranking y juegos.',
      'Para la seguridad de la comunidad: revisar reportes, sancionar abusos y prevenir fraudes.',
      'No vendemos tus datos ni los usamos para publicidad de terceros.',
    ],
  },
  {
    title: '3. Voz, video y fotos',
    body: [
      'El audio y el video en vivo se transmiten en tiempo real con Agora y no se graban.',
      'Las fotos que envías al chat de una sala, al perfil o a momentos son visibles para otros usuarios según dónde las publiques.',
    ],
  },
  {
    title: '4. Con quién se comparten',
    body: [
      'Supabase guarda la base de datos y las imágenes; Agora transmite la voz y el video; Google solo si eliges entrar con Google.',
      'El equipo de la app (dueño, administración y moderación) puede ver reportes y datos necesarios para resolverlos. Cada acción queda registrada.',
      'Podemos compartir información si una autoridad competente lo exige por ley.',
    ],
  },
  {
    title: '5. Seguridad',
    body: [
      'Las conexiones van cifradas (HTTPS). Las contraseñas no se guardan en texto: las protege el sistema de autenticación.',
      'Cada acción sensible (monedas, sanciones, compras) se comprueba en el servidor.',
      'Nunca te pediremos tu contraseña por chat. Nadie del equipo la necesita.',
    ],
  },
  {
    title: '6. Reglas de la comunidad',
    body: [
      'Prohibido: contenido sexual o para adultos, acoso o insultos, discursos de odio, spam, estafas, venta de monedas fuera de la app y suplantar al equipo.',
      'Las sanciones pueden ser de 1, 7 o 30 días o permanentes.',
    ],
  },
  {
    title: '7. Edad mínima',
    body: ['Debes tener al menos 18 años para usar LATINO CHAT ROOM.'],
  },
  {
    title: '8. Tus derechos',
    body: [
      'Puedes editar tu perfil cuando quieras desde Ajustes.',
      'Puedes eliminar tu cuenta desde Ajustes → Eliminar cuenta. Se borran tu perfil, billetera, mensajes, seguidores y demás datos asociados. Las monedas y diamantes que tengas se pierden.',
      'Puedes quitar permisos (micrófono, cámara, fotos, notificaciones) en cualquier momento.',
    ],
  },
  {
    title: '9. Contacto',
    body: [
      `Escríbenos en la sala oficial "Reportes y ayuda" (ID ${REPORTS_ROOM_ID.slice(-6).toUpperCase()}). Ahí el equipo atiende reportes, pagos y dudas.`,
    ],
  },
];

export default function PrivacyScreen() {
  return (
    <Screen back title="Privacidad y seguridad" scroll>
      <Text style={typography.caption}>Última actualización: {UPDATED}</Text>
      {SECTIONS.map((s) => (
        <GlassView key={s.title} padded style={{ gap: 6 }}>
          <Text style={styles.h}>{s.title}</Text>
          {s.body.map((b) => (
            <Text key={b} style={styles.p}>
              • {b}
            </Text>
          ))}
        </GlassView>
      ))}
      <Button title="Ir a Reportes y ayuda" onPress={() => router.push(`/room/${REPORTS_ROOM_ID}`)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { color: colors.goldLight, fontWeight: '800', fontSize: 15 },
  p: { color: colors.text, lineHeight: 20 },
});
