/** Un número del 1 al 6 sin sesgo: crypto.getRandomValues y, si no existe, Math.random. */
export const randomDie = (): number => {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) {
    const buf = new Uint8Array(1);
    // Se descartan 252..255 para que los 6 valores tengan la misma probabilidad.
    for (let i = 0; i < 20; i += 1) {
      c.getRandomValues(buf);
      if (buf[0] < 252) return (buf[0] % 6) + 1;
    }
  }
  return Math.floor(Math.random() * 6) + 1;
};

export interface DiceRoll {
  values: [number, number];
  sum: number;
  doubles: boolean;
}

const valid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 6;

/** Tira 2 dados independientes (o usa los valores forzados si son válidos: p. ej. los que llegan por tiempo real). */
export const rollPair = (forced?: readonly number[] | null): DiceRoll => {
  const a = forced && valid(forced[0]) ? forced[0] : randomDie();
  const b = forced && valid(forced[1]) ? forced[1] : randomDie();
  return { values: [a, b], sum: a + b, doubles: a === b };
};

/** Texto del aviso en el chat. */
export const diceChatText = (userName: string, seatIndex: number | null, r: DiceRoll): string =>
  `🎲 ${userName}${seatIndex != null && seatIndex >= 0 ? ` (asiento ${seatIndex + 1})` : ''} tiró los dados: ${r.values[0]} + ${r.values[1]} = ${r.sum}${r.doubles ? ' · ¡DOBLES! 🎉' : ''}`;

/** Un dígito del 0 al 9 sin sesgo (crypto.getRandomValues con respaldo a Math.random). */
export const randomDigit = (): number => {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) {
    const buf = new Uint8Array(1);
    for (let i = 0; i < 20; i += 1) {
      c.getRandomValues(buf);
      if (buf[0] < 250) return buf[0] % 10;
    }
  }
  return Math.floor(Math.random() * 10);
};

/** Texto del aviso de la ruleta en el chat. */
export const rouletteChatText = (userName: string, number: string): string => `🎰 ${userName} tiró la ruleta → [${number}]`;
