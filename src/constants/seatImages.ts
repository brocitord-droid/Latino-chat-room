import type { ImageSourcePropType } from 'react-native';

import type { SeatThemeId, SeatThemeState } from '@/types';

export interface SeatTheme {
  id: SeatThemeId;
  name: string;
  description: string;
  open: ImageSourcePropType;
  locked: ImageSourcePropType;
  /** 0 = incluido gratis. */
  priceCoins: number;
  durationDays: number;
  /** Id en store_items (supabase/seed.sql). */
  storeItemId: string | null;
}

/** Temas de asiento de la sala. El anfitrión los compra (15 días) y los aplica a su sala. */
export const SEAT_THEMES: SeatTheme[] = [
  {
    id: 'normal',
    name: 'Normal',
    description: 'Micrófono y candado dorados sobre morado. Tema por defecto.',
    open: require('../../assets/seats/normal-abierto.webp'),
    locked: require('../../assets/seats/normal-cerrado.webp'),
    priceCoins: 0,
    durationDays: 0,
    storeItemId: null,
  },
  {
    id: 'royal',
    name: 'Real Rojo',
    description: 'Micrófono con alas y candado real sobre rojo.',
    open: require('../../assets/seats/asiento-abierto.webp'),
    locked: require('../../assets/seats/asiento-cerrado.webp'),
    priceCoins: 5000,
    durationDays: 15,
    storeItemId: 's-seat-royal',
  },
  {
    id: 'corazon-real',
    name: 'Corazón Real',
    description: 'Corazón dorado con alas sobre cristal morado.',
    open: require('../../assets/seats/corazon-real-abierto.webp'),
    locked: require('../../assets/seats/corazon-real-cerrado.webp'),
    priceCoins: 8000,
    durationDays: 15,
    storeItemId: 's-seat-corazon-real',
  },
  {
    id: 'corazon-glass',
    name: 'Corazón Cristal',
    description: 'Corazones de cristal morado con borde dorado.',
    open: require('../../assets/seats/corazon-glass-abierto.webp'),
    locked: require('../../assets/seats/corazon-glass-cerrado.webp'),
    priceCoins: 6000,
    durationDays: 15,
    storeItemId: 's-seat-corazon-glass',
  },
  {
    id: 'estrella-glass',
    name: 'Estrella Cristal',
    description: 'Estrellas de cristal morado con borde dorado.',
    open: require('../../assets/seats/estrella-glass-abierto.webp'),
    locked: require('../../assets/seats/estrella-glass-cerrado.webp'),
    priceCoins: 7000,
    durationDays: 15,
    storeItemId: 's-seat-estrella-glass',
  },
  {
    id: 'diablito-glass',
    name: 'Diablito Cristal',
    description: 'Diablitos con cuernos de cristal morado y borde dorado.',
    open: require('../../assets/seats/diablito-glass-abierto.webp'),
    locked: require('../../assets/seats/diablito-glass-cerrado.webp'),
    priceCoins: 9000,
    durationDays: 15,
    storeItemId: 's-seat-diablito-glass',
  },
  {
    id: 'dragon-rojo',
    name: 'Dragón Rojo',
    description: 'La mascota dragón entre llamas y tridentes.',
    open: require('../../assets/seats/dragon-rojo-abierto.webp'),
    locked: require('../../assets/seats/dragon-rojo-cerrado.webp'),
    priceCoins: 12000,
    durationDays: 15,
    storeItemId: 's-seat-dragon-rojo',
  },
  {
    id: 'dragon-imperial',
    name: 'Dragón Imperial',
    description: 'Dragón dorado entre llamas con corona real. El tema más exclusivo.',
    open: require('../../assets/seats/dragon-imperial-abierto.webp'),
    locked: require('../../assets/seats/dragon-imperial-cerrado.webp'),
    priceCoins: 20000,
    durationDays: 15,
    storeItemId: 's-seat-dragon-imperial',
  },
];

/** La sala de la casa "Reportes y ayuda" lleva el Dragón Imperial de forma permanente. */
export const HOUSE_SEAT_THEME: SeatThemeState = { id: 'dragon-imperial', expiresAt: null };

export const DEFAULT_SEAT_THEME: SeatThemeState = { id: 'normal', expiresAt: null };

export const seatThemeInfo = (id: SeatThemeId): SeatTheme => SEAT_THEMES.find((t) => t.id === id) ?? SEAT_THEMES[0];

const isFree = (id: SeatThemeId): boolean => seatThemeInfo(id).priceCoins === 0;

/** Tema vigente: si el de pago del anfitrión caducó, la sala vuelve al tema Normal. */
export const activeSeatTheme = (state: SeatThemeState | null | undefined, now = Date.now()): SeatTheme => {
  if (!state) return SEAT_THEMES[0];
  if (isFree(state.id)) return seatThemeInfo(state.id);
  if (state.expiresAt !== null && state.expiresAt <= now) return SEAT_THEMES[0];
  return seatThemeInfo(state.id);
};

export const isFreeSeatTheme = isFree;

// Compatibilidad con código anterior.
export const SEAT_OPEN_IMAGE = SEAT_THEMES[0].open;
export const SEAT_LOCKED_IMAGE = SEAT_THEMES[0].locked;
