/** ID personalizado de la cuenta: de 4 a 10 letras o números. Precio según largo (igual que en el servidor). */
export const DISPLAY_ID_MIN = 4;
export const DISPLAY_ID_MAX = 10;
export const displayIdPrice = (len: number): number => (len <= 4 ? 50000 : len === 5 ? 20000 : 5000);
export const isValidDisplayId = (v: string): boolean => /^[A-Za-z0-9]{4,10}$/.test(v.trim());
/** ID visible de una cuenta: el personalizado si lo compró, si no los últimos 8 caracteres. */
export const shownId = (u: { id: string; displayId?: string | null }): string => (u.displayId ? u.displayId.toUpperCase() : u.id.slice(-8).toUpperCase());
