import type { GameId, RoomGameState } from '@/types';

export interface GameInfo {
  id: GameId;
  name: string;
  emoji: string;
  description: string;
  players: string;
  /** Multiplicador del premio sobre la entrada (el servidor lo aplica, no el juego). */
  multiplier: number;
  /** En tablas se devuelve la entrada. */
  drawRefunds: boolean;
}

// Nota: "UNO" es marca registrada de Mattel. Cambia el nombre antes de publicar en las tiendas.
export const GAMES: GameInfo[] = [
  { id: 'parchis', name: 'Parchís', emoji: '🎲', description: 'Parchís latino con 2 dados. De 2 a 4 jugadores.', players: '2 a 4 jugadores', multiplier: 3.5, drawRefunds: false },
  { id: 'domino', name: 'Dominó', emoji: '🁫', description: 'Una mano: gana quien domine o sume menos en tranque.', players: '2 a 4 jugadores', multiplier: 1.9, drawRefunds: false },
  { id: 'uno', name: 'UNO', emoji: '🃏', description: 'Cartas de colores: el primero en quedarse sin cartas gana.', players: '2 a 4 jugadores', multiplier: 3.5, drawRefunds: false },
  { id: 'ajedrez', name: 'Ajedrez', emoji: '♟️', description: 'Blancas contra negras. En tablas se devuelve la entrada.', players: '2 jugadores', multiplier: 1.9, drawRefunds: true },
];

export const gameInfo = (id: GameId): GameInfo => GAMES.find((g) => g.id === id) ?? GAMES[0];

/** Entradas que el anfitrión puede ofrecer (0 = gratis). */
export const ENTRY_OPTIONS = [0, 50, 100, 500, 1000, 5000] as const;
export const DEFAULT_ENTRIES = [0, 100, 500, 1000];

/** Límite diario de premios de juegos por usuario (antifraude). */
export const DAILY_GAME_PRIZE_CAP = 50_000;

export const NO_GAME: RoomGameState = { gameId: null, entries: DEFAULT_ENTRIES, openedBy: null, openedAt: null };

/**
 * Estilo compacto para mostrar el juego DENTRO de la sala (entre asientos y chat):
 * oculta el saldo (la app ya lo muestra) y ajusta el tablero al alto disponible.
 * `extra` = alto en px que ocupan los controles del juego además del tablero cuadrado.
 */
const COMPACT_BASE =
  'main{min-height:0!important;height:100dvh!important;padding:4px 4px 6px!important;gap:4px!important}.wal{display:none!important}body{background:transparent!important}';

export const GAME_COMPACT: Record<GameId, { css: string; extra: number }> = {
  parchis: {
    extra: 66,
    css:
      COMPACT_BASE +
      '.pl{display:none!important}.board{width:min(100%,calc(100dvh - 66px))!important}.msg{min-height:16px!important;font-size:13px!important}' +
      '.main-btn{min-height:40px!important;font-size:17px!important}.chip{width:38px!important;height:38px!important}.btn.sm{min-height:40px!important;width:40px!important}.dz{min-width:0!important}',
  },
  ajedrez: { extra: 150, css: COMPACT_BASE + '.bd{width:min(100%,calc(100dvh - 150px))!important}' },
  domino: { extra: 222, css: COMPACT_BASE + '.mesa{width:min(100%,calc(100dvh - 222px))!important}' },
  uno: { extra: 234, css: COMPACT_BASE + '.mesa{width:min(100%,calc(100dvh - 234px))!important}' },
};

/** Jugadores posibles por juego: ajedrez solo 2. */
export const PLAYER_OPTIONS: Record<GameId, number[]> = { parchis: [2, 3, 4], domino: [2, 3, 4], uno: [2, 3, 4], ajedrez: [2] };
/** El ganador se lleva el bote menos la comisión de la casa. */
export const HOUSE_FEE = 0.1;
export const potPrize = (entry: number, players: number): number => Math.floor(entry * players * (1 - HOUSE_FEE));
/** Si un jugador no juega en este tiempo, el juego mueve por él. */
export const TURN_SECONDS = 30;

/** Logos de cada juego (fondo transparente) para el panel de abrir mesa. */
export const GAME_LOGOS: Record<GameId, number> = {
  parchis: require('../../assets/games/parchis-logo.webp'),
  domino: require('../../assets/games/domino-logo.webp'),
  uno: require('../../assets/games/uno-logo.webp'),
  ajedrez: require('../../assets/games/ajedrez-logo.webp'),
};
