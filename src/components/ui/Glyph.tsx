import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

type MciName = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * Iconos de la app en lugar de emojis. Cada símbolo que antes era un emoji tiene
 * aquí un icono vectorial con su color, para que se vea igual en todos los teléfonos.
 */
const MAP: Record<string, [MciName, string]> = {
  // Dinero
  '🪙': ['circle-multiple', '#FBBF24'],
  '💰': ['sack', '#FBBF24'],
  '💸': ['cash-fast', '#34D399'],
  '💎': ['diamond-stone', '#38BDF8'],
  // Corona, premios, estrellas
  '👑': ['crown', '#FBBF24'],
  '🏆': ['trophy', '#FBBF24'],
  '⭐': ['star', '#FBBF24'],
  '★': ['star', '#FBBF24'],
  '✨': ['star-four-points', '#F0ABFC'],
  '✦': ['star-four-points', '#F0ABFC'],
  '🌟': ['star-shooting', '#FBBF24'],
  '💯': ['numeric', '#F87171'],
  '🎯': ['bullseye-arrow', '#F87171'],
  '🏁': ['flag-checkered', '#E5E7EB'],
  '😈': ['emoticon-devil', '#A855F7'],
  // Corazones y amor
  '❤': ['heart', '#F43F5E'],
  '💖': ['heart', '#EC4899'],
  '💗': ['heart-pulse', '#EC4899'],
  '💜': ['heart', '#A855F7'],
  '💛': ['heart', '#FACC15'],
  '🤍': ['heart-outline', '#E5E7EB'],
  '💕': ['heart-multiple', '#EC4899'],
  '💞': ['heart-multiple', '#F472B6'],
  '💘': ['heart-flash', '#F43F5E'],
  '💌': ['email-open-heart-outline', '#F472B6'],
  '😍': ['heart-circle', '#F43F5E'],
  '💋': ['lipstick', '#F43F5E'],
  '😘': ['heart-circle', '#F472B6'],
  // Fuego, energía
  '🔥': ['fire', '#F97316'],
  '⚡': ['lightning-bolt', '#FACC15'],
  '💥': ['flash-alert', '#F97316'],
  '🚀': ['rocket-launch', '#60A5FA'],
  '⚔': ['sword-cross', '#F87171'],
  '🛡': ['shield-check', '#60A5FA'],
  // Audio, vídeo, música
  '🎤': ['microphone', '#F0ABFC'],
  '🎙': ['microphone-variant', '#F0ABFC'],
  '🎧': ['headphones', '#A78BFA'],
  '🎶': ['music-note', '#F0ABFC'],
  '🔊': ['volume-high', '#E5E7EB'],
  '🔇': ['volume-off', '#E5E7EB'],
  '🎬': ['movie-open', '#F87171'],
  '📹': ['video', '#F472B6'],
  '📷': ['camera', '#E5E7EB'],
  '📸': ['camera-iris', '#E5E7EB'],
  '🖥': ['monitor', '#93C5FD'],
  '📱': ['cellphone', '#93C5FD'],
  '🔴': ['record-circle', '#EF4444'],
  // Mensajes y avisos
  '📢': ['bullhorn', '#FBBF24'],
  '💬': ['chat', '#93C5FD'],
  '🔔': ['bell', '#FBBF24'],
  '🗣': ['account-voice', '#F0ABFC'],
  '📎': ['paperclip', '#E5E7EB'],
  '🔗': ['link-variant', '#93C5FD'],
  '🚩': ['flag', '#EF4444'],
  '⛔': ['cancel', '#EF4444'],
  '❔': ['help-circle', '#93C5FD'],
  '✅': ['check-decagram', '#22C55E'],
  '🔒': ['lock', '#FBBF24'],
  '🔐': ['lock-check', '#FBBF24'],
  '🔓': ['lock-open-variant', '#34D399'],
  '⏳': ['timer-sand', '#FBBF24'],
  '🏷': ['tag', '#F0ABFC'],
  '↩': ['arrow-u-left-top', '#E5E7EB'],
  '↗': ['share', '#E5E7EB'],
  // Juegos y diversión
  '🎮': ['gamepad-variant', '#A78BFA'],
  '🎲': ['dice-5', '#F0ABFC'],
  '🃏': ['cards-playing', '#F87171'],
  '🁫': ['domino-mask', '#E5E7EB'],
  '♟': ['chess-pawn', '#E5E7EB'],
  '🎡': ['ferris-wheel', '#F0ABFC'],
  '🎰': ['slot-machine', '#FBBF24'],
  '🎉': ['party-popper', '#FBBF24'],
  '🎆': ['firework', '#F472B6'],
  '🎁': ['gift', '#F472B6'],
  '🎄': ['pine-tree', '#22C55E'],
  '🎨': ['palette', '#F0ABFC'],
  '🖼': ['image-frame', '#93C5FD'],
  '🔮': ['crystal-ball', '#A78BFA'],
  '🌀': ['orbit', '#93C5FD'],
  '🟡': ['circle', '#FACC15'],
  '🟣': ['circle', '#A855F7'],
  // Personas y gestos
  '👋': ['hand-wave', '#FBBF24'],
  '🙌': ['hand-clap', '#FBBF24'],
  '👏': ['hand-clap', '#FBBF24'],
  '👍': ['thumb-up', '#FBBF24'],
  '🤜': ['hand-back-right', '#FBBF24'],
  '🤝': ['handshake', '#FBBF24'],
  '🙋': ['hand-front-right', '#FBBF24'],
  '🙏': ['hands-pray', '#FBBF24'],
  '💃': ['human-female-dance', '#F472B6'],
  '🏋': ['weight-lifter', '#93C5FD'],
  '👥': ['account-group', '#93C5FD'],
  '👨': ['account', '#93C5FD'],
  '👩': ['account', '#F472B6'],
  '👧': ['account-child', '#F472B6'],
  '👀': ['eye', '#E5E7EB'],
  '😂': ['emoticon-lol', '#FBBF24'],
  '😄': ['emoticon-happy', '#FBBF24'],
  '😀': ['emoticon-happy', '#FBBF24'],
  '😅': ['emoticon-happy', '#FBBF24'],
  '😉': ['emoticon-wink', '#FBBF24'],
  '😮': ['emoticon-excited', '#FBBF24'],
  '😢': ['emoticon-cry', '#93C5FD'],
  '😤': ['emoticon-angry', '#F87171'],
  '😠': ['emoticon-angry', '#F87171'],
  '🤔': ['head-question', '#FBBF24'],
  '🤨': ['emoticon-confused', '#FBBF24'],
  '😴': ['sleep', '#A78BFA'],
  // Lugares y cosas
  '🏠': ['home-heart', '#F0ABFC'],
  '🏢': ['office-building', '#93C5FD'],
  '🏰': ['castle', '#FBBF24'],
  '🌐': ['earth', '#93C5FD'],
  '🌍': ['earth', '#93C5FD'],
  '🌌': ['weather-night', '#A78BFA'],
  '🌙': ['moon-waning-crescent', '#FBBF24'],
  '☀': ['white-balance-sunny', '#FBBF24'],
  '🌅': ['weather-sunset', '#F97316'],
  '📚': ['bookshelf', '#93C5FD'],
  '🧹': ['broom', '#FBBF24'],
  '🏎': ['car-sports', '#FBBF24'],
  '🧞': ['rug', '#F472B6'],
  // Animales
  '🐉': ['fire-circle', '#FBBF24'],
  '🐲': ['fire-circle', '#A855F7'],
  '🦅': ['bird', '#A855F7'],
  '🦁': ['cat', '#FBBF24'],
  '🦄': ['unicorn-variant', '#F0ABFC'],
  '🐺': ['dog', '#9CA3AF'],
  '🐔': ['bird', '#F87171'],
  '🦌': ['snowflake', '#F87171'],
  // Comida
  '🌹': ['flower-tulip', '#F43F5E'],
  '☕': ['coffee', '#D97706'],
  '🌮': ['taco', '#FBBF24'],
  '🌶': ['chili-hot', '#EF4444'],
  '🍅': ['fruit-cherries', '#EF4444'],
  '🥬': ['leaf', '#22C55E'],
  '🍩': ['cookie', '#F472B6'],
  '🍆': ['food-variant', '#A855F7'],
  '🍳': ['egg-fried', '#FBBF24'],
  '🍕': ['pizza', '#F97316'],
  '🌽': ['corn', '#FACC15'],
  '🍣': ['fish', '#F97316'],
  '🍜': ['noodles', '#FBBF24'],
  '🥩': ['food-steak', '#EF4444'],
  '🪇': ['shaker', '#F97316'],
  '🧉': ['cup', '#22C55E'],
};

const FALLBACK: [MciName, string] = ['star-four-points', '#F0ABFC'];

/** Expresión para encontrar emojis en un texto (se quitan de los textos de la app). */
export const EMOJI_RE = /(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{231A}-\u{23FF}\u{1F000}-\u{1F2FF}])[\u{FE0F}\u{200D}]*/gu;

/** Quita los emojis de un texto y arregla los espacios que quedan. */
export const stripEmoji = (text: string) => text.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();

export const glyphFor = (emoji: string | undefined): [MciName, string] => {
  if (!emoji) return FALLBACK;
  const key = emoji.replace(/[\u{FE0F}\u{200D}]/gu, '');
  return MAP[key] ?? MAP[[...key][0] ?? ''] ?? FALLBACK;
};

/**
 * Muestra el icono que corresponde a un emoji. Sirve dentro de un <Text> (se alinea con el texto)
 * o solo. El tamaño sale de `size` o, si no, del fontSize del estilo.
 */
/** Estos dos se quedan como emoji (monedas y diamantes de la app). */
const KEEP_EMOJI = new Set(['🪙', '💎']);

export const Glyph = ({ e, size, color, style }: { e?: string; size?: number; color?: string; style?: StyleProp<TextStyle> }) => {
  const flat = StyleSheet.flatten(style) ?? {};
  const s = size ?? (typeof flat.fontSize === 'number' ? flat.fontSize : 16);
  const key = e?.replace(/[\u{FE0F}\u{200D}]/gu, '');
  if (key && KEEP_EMOJI.has(key)) return <Text style={[style, { fontSize: s * 0.92 }]}>{key}</Text>;
  const [name, tint] = glyphFor(e);
  return <MaterialCommunityIcons name={name} size={s} color={color ?? tint} style={style} />;
};
