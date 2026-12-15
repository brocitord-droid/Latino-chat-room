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
  { id: 'parchis', name: 'Parchís', emoji: '🎲', description: 'Parchís latino con 2 dados contra 3 rivales.', players: '4 jugadores', multiplier: 3.5, drawRefunds: false },
  { id: 'domino', name: 'Dominó', emoji: '🁫', description: 'Dominó en parejas a 200 puntos.', players: '2 parejas', multiplier: 1.9, drawRefunds: false },
  { id: 'uno', name: 'UNO', emoji: '🃏', description: 'Cartas de colores: el primero en quedarse sin cartas gana.', players: '4 jugadores', multiplier: 3.5, drawRefunds: false },
  { id: 'ajedrez', name: 'Ajedrez', emoji: '♟️', description: 'Ajedrez contra la máquina. En tablas se devuelve la entrada.', players: '1 vs máquina', multiplier: 1.9, drawRefunds: true },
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
