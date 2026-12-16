import { REPORTS_ROOM_ID } from './reports';

export const POLICY_UPDATED = '15 de diciembre de 2026';

export const POLICY_SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Qué datos guardamos',
    body: [
      'Datos de tu cuenta: correo, número de teléfono o cuenta de Google con la que entras.',
      'Datos de perfil: nombre, foto, fotos de portada, biografía, país y género que tú eliges mostrar.',
      'Actividad en la app: salas que creas, mensajes del chat, regalos, monedas, diamantes, compras, juegos, PK, seguidores y reportes.',
      'Datos técnicos mínimos: modelo del teléfono, sistema y versión de la app, para corregir errores y proteger tu cuenta.',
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
      'El filtro de belleza y la cámara funcionan en tu teléfono; no guardamos tu cara ni datos biométricos.',
      'En una batalla PK la otra sala puede oírte solo si los anfitriones aceptan la solicitud de voz; cada anfitrión puede silenciar a la otra sala.',
      'Las salas privadas tienen contraseña de 6 dígitos; solo la conoce quien la comparte el anfitrión.',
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
      'Las monedas que el equipo entrega, los marcos y las insignias quedan registrados en una auditoría interna.',
      'Si encontramos una falla de seguridad que afecte tus datos, te avisaremos dentro de la app.',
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
      'Puedes bloquear u ocultar a cualquier persona desde su perfil y borrar la caché desde Ajustes → Almacenamiento.',
    ],
  },
  {
    title: '9. Términos de uso',
    body: [
      'Las monedas, diamantes, regalos, marcos, VIP y demás artículos son virtuales: no tienen valor fuera de la app y no se reembolsan, salvo cuando la ley lo exija.',
      'El ID personalizado, los temas de asientos y otros artículos de pago son una licencia de uso dentro de la app; podemos retirarlos si se usan para suplantar o engañar.',
      'Los videos de YouTube que se ponen en las salas los ofrece YouTube y se rigen por sus propias condiciones. El anfitrión es responsable de lo que pone.',
      'Podemos suspender o cerrar cuentas que incumplan estas reglas. Puedes apelar en la sala Reportes y ayuda.',
    ],
  },
  {
    title: '10. Prioridad de seguridad',
    body: [
      'Los reportes de menores de edad, amenazas, acoso grave o estafas se atienden primero.',
      'Si alguien está en peligro, llama a los servicios de emergencia de tu país.',
      'Trabajamos con tolerancia cero frente a cualquier contenido que explote o ponga en riesgo a menores: se elimina la cuenta y se informa a las autoridades.',
    ],
  },
  {
    title: '11. Contacto',
    body: [
      `Escríbenos en la sala oficial "Reportes y ayuda" (ID ${REPORTS_ROOM_ID.slice(-6).toUpperCase()}). Ahí el equipo atiende reportes, pagos y dudas.`,
      'Correo de soporte: latinolivechatvoz@gmail.com (también para pedir que se borre tu cuenta sin la app).',
    ],
  },
];
